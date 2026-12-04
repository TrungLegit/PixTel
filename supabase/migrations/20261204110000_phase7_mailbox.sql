-- Phase 7 Item 2: Persistent Mailbox & Safe Partial/Full-Inventory Claims

create table public.player_mailbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  source_kind text not null check (char_length(btrim(source_kind)) between 1 and 64),
  source_ref text null check (source_ref is null or char_length(btrim(source_ref)) between 1 and 128),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  body text not null default '' check (char_length(body) <= 2000),
  attachments jsonb not null default '{}'::jsonb,
  claimed_attachment_indices int[] not null default '{}',
  gold_claimed boolean not null default false,
  read_at timestamptz null,
  claimed_at timestamptz null,
  expires_at timestamptz null,
  created_at timestamptz not null default now(),
  constraint player_mailbox_attachments_object check (jsonb_typeof(attachments) = 'object')
);

create index player_mailbox_user_created_idx
  on public.player_mailbox (user_id, created_at desc);

create index player_mailbox_user_unclaimed_idx
  on public.player_mailbox (user_id, expires_at)
  where claimed_at is null;

create unique index player_mailbox_user_source_ref_unique
  on public.player_mailbox (user_id, source_kind, source_ref)
  where source_ref is not null;

create table public.mailbox_idempotency_keys (
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  request_hash text not null default '',
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, idempotency_key)
);

create index mailbox_idempotency_keys_created_at_idx
  on public.mailbox_idempotency_keys (created_at);

alter table public.player_mailbox enable row level security;
alter table public.mailbox_idempotency_keys enable row level security;

revoke all on public.player_mailbox, public.mailbox_idempotency_keys
  from public, anon, authenticated;

create policy "players can select own player_mailbox"
  on public.player_mailbox for select
  to authenticated
  using (auth.uid() = user_id);

grant select on public.player_mailbox to authenticated;
grant select, insert, update, delete on public.player_mailbox, public.mailbox_idempotency_keys
  to service_role;

create or replace function public._mailbox_row_to_jsonb(p_mail public.player_mailbox)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'id', p_mail.id,
    'userId', p_mail.user_id,
    'sourceKind', p_mail.source_kind,
    'sourceRef', p_mail.source_ref,
    'title', p_mail.title,
    'body', p_mail.body,
    'attachments', p_mail.attachments,
    'claimedAttachmentIndices', to_jsonb(p_mail.claimed_attachment_indices),
    'goldClaimed', p_mail.gold_claimed,
    'readAt', p_mail.read_at,
    'claimedAt', p_mail.claimed_at,
    'expiresAt', p_mail.expires_at,
    'createdAt', p_mail.created_at
  );
$$;

create or replace function public.send_player_mail(
  p_user_id uuid,
  p_source_kind text,
  p_source_ref text default null,
  p_title text default '',
  p_body text default '',
  p_attachments jsonb default '{}'::jsonb,
  p_expires_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_source_kind text;
  v_source_ref text;
  v_title text;
  v_body text;
  v_gold bigint;
  v_items jsonb;
  v_item jsonb;
  v_idx integer;
  v_existing public.player_mailbox%rowtype;
  v_inserted public.player_mailbox%rowtype;
begin
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  v_source_kind := btrim(coalesce(p_source_kind, ''));
  v_source_ref := nullif(btrim(coalesce(p_source_ref, '')), '');
  v_title := btrim(coalesce(p_title, ''));
  v_body := coalesce(p_body, '');

  if char_length(v_source_kind) < 1 or char_length(v_source_kind) > 64 then
    raise exception 'mail_invalid_source_kind';
  end if;
  if v_source_ref is not null and char_length(v_source_ref) > 128 then
    raise exception 'mail_invalid_source_ref';
  end if;
  if char_length(v_title) < 1 or char_length(v_title) > 200 then
    raise exception 'mail_invalid_title';
  end if;
  if char_length(v_body) > 2000 then
    raise exception 'mail_invalid_body';
  end if;
  if p_attachments is null or jsonb_typeof(p_attachments) <> 'object' then
    raise exception 'mail_invalid_attachments';
  end if;

  if p_attachments ? 'gold' then
    if jsonb_typeof(p_attachments -> 'gold') <> 'number' then
      raise exception 'mail_invalid_gold';
    end if;
    v_gold := (p_attachments ->> 'gold')::bigint;
    if v_gold < 0 or v_gold > 1000000000 then
      raise exception 'mail_invalid_gold';
    end if;
  else
    v_gold := 0;
  end if;

  if p_attachments ? 'items' then
    v_items := p_attachments -> 'items';
    if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) > 50 then
      raise exception 'mail_invalid_items';
    end if;
    if jsonb_array_length(v_items) > 0 then
      for v_idx in 0 .. jsonb_array_length(v_items) - 1 loop
        v_item := v_items -> v_idx;
        if jsonb_typeof(v_item) <> 'object'
          or nullif(btrim(coalesce(v_item ->> 'defId', '')), '') is null
          or jsonb_typeof(v_item -> 'qty') <> 'number'
          or (v_item ->> 'qty')::integer < 1
          or (v_item ->> 'qty')::integer > 9999
        then
          raise exception 'mail_invalid_items';
        end if;
      end loop;
    end if;
  else
    v_items := '[]'::jsonb;
  end if;

  if p_expires_at is not null and p_expires_at <= now() then
    raise exception 'mail_invalid_expiry';
  end if;

  if v_source_ref is not null then
    select * into v_existing
      from public.player_mailbox
      where user_id = p_user_id
        and source_kind = v_source_kind
        and source_ref = v_source_ref;
    if found then
      return jsonb_build_object(
        'mail', public._mailbox_row_to_jsonb(v_existing),
        'deduplicated', true
      );
    end if;
  end if;

  insert into public.player_mailbox (
    user_id,
    source_kind,
    source_ref,
    title,
    body,
    attachments,
    expires_at
  ) values (
    p_user_id,
    v_source_kind,
    v_source_ref,
    v_title,
    v_body,
    jsonb_build_object('gold', v_gold, 'items', v_items),
    p_expires_at
  )
  returning * into v_inserted;

  return jsonb_build_object(
    'mail', public._mailbox_row_to_jsonb(v_inserted),
    'deduplicated', false
  );
end;
$$;

create or replace function public.mark_player_mail_read(
  p_user_id uuid,
  p_mail_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_mail public.player_mailbox%rowtype;
begin
  select * into v_mail
    from public.player_mailbox
    where id = p_mail_id and user_id = p_user_id
    for update;
  if not found then
    raise exception 'mail_not_found';
  end if;

  if v_mail.expires_at is not null and v_mail.expires_at <= now() then
    raise exception 'mail_expired';
  end if;

  if v_mail.read_at is null then
    update public.player_mailbox
      set read_at = now()
      where id = v_mail.id
      returning * into v_mail;
  end if;

  return public._mailbox_row_to_jsonb(v_mail);
end;
$$;

create or replace function public._apply_mail_claim_to_locked_save(
  p_mail public.player_mailbox,
  p_save_row public.player_saves,
  p_stackable_def_ids text[]
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_mail public.player_mailbox%rowtype := p_mail;
  v_save_row public.player_saves%rowtype := p_save_row;
  v_save_json jsonb := p_save_row.save_json;
  v_bag jsonb := coalesce(v_save_json -> 'bag', '[]'::jsonb);
  v_backpack_tier integer;
  v_bag_capacity integer;
  v_current_gold bigint;
  v_mail_gold bigint;
  v_gold_cap bigint := 1000000000;
  v_claimed_gold bigint := 0;
  v_new_gold bigint;
  v_next_gold_claimed boolean := v_mail.gold_claimed;
  v_items jsonb := coalesce(v_mail.attachments -> 'items', '[]'::jsonb);
  v_items_len integer := 0;
  v_claimed_indices integer[] := coalesce(v_mail.claimed_attachment_indices, '{}');
  v_claimed_items jsonb := '[]'::jsonb;
  v_remaining_items jsonb := '[]'::jsonb;
  v_idx integer;
  v_att jsonb;
  v_def_id text;
  v_qty integer;
  v_enhance integer;
  v_is_stackable boolean;
  v_space integer;
  v_s integer;
  v_bag_len integer;
  v_cur_qty integer;
  v_overflow integer;
  v_slots_needed integer;
  v_free_slots integer;
  v_rem integer;
  v_add integer;
  v_chunk integer;
  v_slot_counter integer := 0;
  v_copy_i integer;
  v_new_uid text;
  v_new_inst jsonb;
  v_transferred boolean := false;
  v_fully_claimed boolean := false;
  v_partial_claim boolean := false;
  v_any_claimed boolean := false;
  v_all_items_claimed boolean := true;
  v_gold_done boolean := false;
begin
  if jsonb_typeof(v_items) <> 'array' then
    v_items := '[]'::jsonb;
  end if;
  v_items_len := jsonb_array_length(v_items);

  if jsonb_typeof(v_bag) <> 'array' then
    v_bag := '[]'::jsonb;
  end if;

  v_backpack_tier := least(4, greatest(0, coalesce((v_save_json ->> 'backpackTier')::integer, 0)));
  v_bag_capacity := least(
    80,
    greatest(
      40,
      greatest(
        40 + v_backpack_tier * 10,
        coalesce((v_save_json ->> 'bagCapacity')::integer, 40)
      )
    )
  );

  v_current_gold := greatest(0, coalesce((v_save_json #>> '{player,gold}')::bigint, 0));
  v_new_gold := v_current_gold;
  v_mail_gold := greatest(0, coalesce((v_mail.attachments ->> 'gold')::bigint, 0));

  if not v_mail.gold_claimed and v_mail_gold > 0 then
    if v_current_gold + v_mail_gold <= v_gold_cap then
      v_claimed_gold := v_mail_gold;
      v_new_gold := v_current_gold + v_mail_gold;
      v_next_gold_claimed := true;
    end if;
  end if;

  if v_items_len > 0 then
    for v_idx in 0 .. v_items_len - 1 loop
      v_att := v_items -> v_idx;
      if v_idx = any(v_claimed_indices) then
        continue;
      end if;

      v_def_id := coalesce(v_att ->> 'defId', '');
      v_qty := greatest(1, coalesce((v_att ->> 'qty')::integer, 1));
      v_is_stackable := v_def_id = any(coalesce(p_stackable_def_ids, '{}'));

      if v_is_stackable then
        v_space := 0;
        v_bag_len := jsonb_array_length(v_bag);
        if v_bag_len > 0 then
          for v_s in 0 .. v_bag_len - 1 loop
            if (v_bag -> v_s ->> 'defId') = v_def_id then
              v_cur_qty := greatest(0, coalesce((v_bag -> v_s ->> 'qty')::integer, 0));
              if v_cur_qty < 9999 then
                v_space := v_space + (9999 - v_cur_qty);
              end if;
            end if;
          end loop;
        end if;

        v_overflow := greatest(0, v_qty - v_space);
        v_slots_needed := case when v_overflow > 0 then ((v_overflow + 9998) / 9999) else 0 end;
        v_free_slots := greatest(0, v_bag_capacity - v_bag_len);

        if v_slots_needed <= v_free_slots then
          v_rem := v_qty;
          if v_bag_len > 0 then
            for v_s in 0 .. v_bag_len - 1 loop
              exit when v_rem <= 0;
              if (v_bag -> v_s ->> 'defId') = v_def_id then
                v_cur_qty := greatest(0, coalesce((v_bag -> v_s ->> 'qty')::integer, 0));
                if v_cur_qty < 9999 then
                  v_add := least(v_rem, 9999 - v_cur_qty);
                  v_bag := jsonb_set(v_bag, array[v_s::text, 'qty'], to_jsonb(v_cur_qty + v_add));
                  v_rem := v_rem - v_add;
                end if;
              end if;
            end loop;
          end if;

          while v_rem > 0 loop
            v_chunk := least(v_rem, 9999);
            v_slot_counter := v_slot_counter + 1;
            v_new_uid := 'mail_' || replace(v_mail.id::text, '-', '') || '_' || v_idx || '_' || v_slot_counter;
            v_bag := v_bag || jsonb_build_array(
              jsonb_build_object(
                'uid', v_new_uid,
                'defId', v_def_id,
                'qty', v_chunk,
                'enhanceLevel', 0,
                'pityBonus', 0
              )
            );
            v_rem := v_rem - v_chunk;
          end loop;

          v_claimed_indices := array_append(v_claimed_indices, v_idx);
          v_claimed_items := v_claimed_items || jsonb_build_array(v_att);
        else
          v_remaining_items := v_remaining_items || jsonb_build_array(v_att);
        end if;
      else
        v_bag_len := jsonb_array_length(v_bag);
        v_free_slots := greatest(0, v_bag_capacity - v_bag_len);
        if v_qty <= v_free_slots then
          v_enhance := least(10, greatest(0, coalesce((v_att ->> 'enhanceLevel')::integer, 0)));
          for v_copy_i in 1 .. v_qty loop
            v_new_uid := 'mail_' || replace(v_mail.id::text, '-', '') || '_' || v_idx || '_' || v_copy_i;
            v_new_inst := jsonb_build_object(
              'uid', v_new_uid,
              'defId', v_def_id,
              'qty', 1,
              'enhanceLevel', v_enhance,
              'pityBonus', 0
            );
            if v_att ? 'infusedElement' and nullif(btrim(coalesce(v_att ->> 'infusedElement', '')), '') is not null then
              v_new_inst := v_new_inst || jsonb_build_object('infusedElement', v_att ->> 'infusedElement');
            end if;
            if v_att ? 'bonusStats' and jsonb_typeof(v_att -> 'bonusStats') = 'object' then
              v_new_inst := v_new_inst || jsonb_build_object('bonusStats', v_att -> 'bonusStats');
            end if;
            v_bag := v_bag || jsonb_build_array(v_new_inst);
          end loop;

          v_claimed_indices := array_append(v_claimed_indices, v_idx);
          v_claimed_items := v_claimed_items || jsonb_build_array(v_att);
        else
          v_remaining_items := v_remaining_items || jsonb_build_array(v_att);
        end if;
      end if;
    end loop;
  end if;

  v_transferred := (v_claimed_gold > 0) or (jsonb_array_length(v_claimed_items) > 0);
  v_all_items_claimed := jsonb_array_length(v_remaining_items) = 0;
  v_gold_done := v_next_gold_claimed or (v_mail_gold = 0);
  v_fully_claimed := v_gold_done and v_all_items_claimed;
  v_any_claimed := v_next_gold_claimed or coalesce(array_length(v_claimed_indices, 1), 0) > 0;
  v_partial_claim := (not v_fully_claimed) and v_any_claimed;

  if v_transferred then
    v_save_json := jsonb_set(v_save_json, '{player,gold}', to_jsonb(v_new_gold), true);
    v_save_json := jsonb_set(v_save_json, '{bag}', v_bag, true);
    if octet_length(v_save_json::text) > 65536 then
      raise exception 'save_too_large';
    end if;

    update public.player_saves
      set save_json = v_save_json,
          version = v_save_row.version + 1,
          updated_at = now()
      where user_id = v_save_row.user_id and character_slot = v_save_row.character_slot
      returning * into v_save_row;

    update public.player_mailbox
      set gold_claimed = v_next_gold_claimed,
          claimed_attachment_indices = v_claimed_indices,
          read_at = coalesce(read_at, now()),
          claimed_at = case when v_fully_claimed then now() else null end
      where id = v_mail.id
      returning * into v_mail;
  end if;

  return jsonb_build_object(
    'claimedGold', v_claimed_gold,
    'claimedItems', v_claimed_items,
    'remainingItems', v_remaining_items,
    'partialClaim', v_partial_claim,
    'fullyClaimed', v_fully_claimed,
    'transferred', v_transferred,
    'mail', public._mailbox_row_to_jsonb(v_mail),
    'save', v_save_row.save_json,
    'version', v_save_row.version
  );
end;
$$;

create or replace function public.claim_player_mail_atomic(
  p_user_id uuid,
  p_mail_id uuid,
  p_character_slot smallint,
  p_idempotency_key uuid,
  p_request_hash text default '',
  p_stackable_def_ids text[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prior public.mailbox_idempotency_keys%rowtype;
  v_mail public.player_mailbox%rowtype;
  v_save_row public.player_saves%rowtype;
  v_items jsonb;
  v_items_len integer;
  v_mail_gold bigint;
  v_has_unclaimed_gold boolean;
  v_has_unclaimed_items boolean := false;
  v_idx integer;
  v_response jsonb;
begin
  if p_character_slot not between 1 and 3 then
    raise exception 'mail_invalid_slot';
  end if;

  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into v_prior
    from public.mailbox_idempotency_keys
    where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    if coalesce(p_request_hash, '') <> '' and v_prior.request_hash <> '' and v_prior.request_hash <> p_request_hash then
      raise exception 'idempotency_key_reused';
    end if;
    return v_prior.response;
  end if;

  select * into v_mail
    from public.player_mailbox
    where id = p_mail_id and user_id = p_user_id
    for update;
  if not found then
    raise exception 'mail_not_found';
  end if;

  if v_mail.expires_at is not null and v_mail.expires_at <= now() then
    raise exception 'mail_expired';
  end if;

  v_mail_gold := greatest(0, coalesce((v_mail.attachments ->> 'gold')::bigint, 0));
  v_has_unclaimed_gold := (not v_mail.gold_claimed) and v_mail_gold > 0;
  v_items := coalesce(v_mail.attachments -> 'items', '[]'::jsonb);
  v_items_len := case when jsonb_typeof(v_items) = 'array' then jsonb_array_length(v_items) else 0 end;
  if v_items_len > 0 then
    for v_idx in 0 .. v_items_len - 1 loop
      if not (v_idx = any(v_mail.claimed_attachment_indices)) then
        v_has_unclaimed_items := true;
        exit;
      end if;
    end loop;
  end if;

  if v_mail.claimed_at is not null or (not v_has_unclaimed_gold and not v_has_unclaimed_items) then
    raise exception 'mail_already_claimed';
  end if;

  select * into v_save_row
    from public.player_saves
    where user_id = p_user_id and character_slot = p_character_slot
    for update;
  if not found then
    raise exception 'save_not_found';
  end if;

  v_response := public._apply_mail_claim_to_locked_save(
    v_mail,
    v_save_row,
    coalesce(p_stackable_def_ids, '{}')
  );

  insert into public.mailbox_idempotency_keys (
    user_id, idempotency_key, request_hash, response
  ) values (
    p_user_id, p_idempotency_key, coalesce(p_request_hash, ''), v_response
  );

  return v_response;
end;
$$;

create or replace function public.claim_all_player_mail_atomic(
  p_user_id uuid,
  p_character_slot smallint,
  p_idempotency_key uuid,
  p_request_hash text default '',
  p_stackable_def_ids text[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prior public.mailbox_idempotency_keys%rowtype;
  v_save_row public.player_saves%rowtype;
  v_mail public.player_mailbox%rowtype;
  v_single jsonb;
  v_results jsonb := '[]'::jsonb;
  v_total_gold bigint := 0;
  v_total_items jsonb := '[]'::jsonb;
  v_claimed_mail_count integer := 0;
  v_partial_mail_count integer := 0;
  v_fully_claimed_count integer := 0;
  v_remaining_items_count integer := 0;
  v_response jsonb;
begin
  if p_character_slot not between 1 and 3 then
    raise exception 'mail_invalid_slot';
  end if;

  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into v_prior
    from public.mailbox_idempotency_keys
    where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    if coalesce(p_request_hash, '') <> '' and v_prior.request_hash <> '' and v_prior.request_hash <> p_request_hash then
      raise exception 'idempotency_key_reused';
    end if;
    return v_prior.response;
  end if;

  select * into v_save_row
    from public.player_saves
    where user_id = p_user_id and character_slot = p_character_slot
    for update;
  if not found then
    raise exception 'save_not_found';
  end if;

  for v_mail in
    select *
      from public.player_mailbox
      where user_id = p_user_id
        and claimed_at is null
        and (expires_at is null or expires_at > now())
      order by created_at asc, id asc
      for update
  loop
    if (v_mail.gold_claimed or greatest(0, coalesce((v_mail.attachments ->> 'gold')::bigint, 0)) = 0)
      and (
        coalesce(jsonb_typeof(v_mail.attachments -> 'items'), 'null') <> 'array'
        or coalesce(array_length(v_mail.claimed_attachment_indices, 1), 0) >= jsonb_array_length(v_mail.attachments -> 'items')
      )
    then
      continue;
    end if;

    v_single := public._apply_mail_claim_to_locked_save(
      v_mail,
      v_save_row,
      coalesce(p_stackable_def_ids, '{}')
    );

    if (v_single ->> 'transferred')::boolean then
      select * into v_save_row
        from public.player_saves
        where user_id = p_user_id and character_slot = p_character_slot;
      v_claimed_mail_count := v_claimed_mail_count + 1;
    end if;

    if (v_single ->> 'fullyClaimed')::boolean then
      v_fully_claimed_count := v_fully_claimed_count + 1;
    elsif (v_single ->> 'partialClaim')::boolean then
      v_partial_mail_count := v_partial_mail_count + 1;
    end if;

    v_total_gold := v_total_gold + coalesce((v_single ->> 'claimedGold')::bigint, 0);
    v_total_items := v_total_items || coalesce(v_single -> 'claimedItems', '[]'::jsonb);
    v_remaining_items_count := v_remaining_items_count + jsonb_array_length(coalesce(v_single -> 'remainingItems', '[]'::jsonb));
    v_results := v_results || jsonb_build_array(v_single);
  end loop;

  v_response := jsonb_build_object(
    'results', v_results,
    'claimedMailCount', v_claimed_mail_count,
    'partialMailCount', v_partial_mail_count,
    'fullyClaimedMailCount', v_fully_claimed_count,
    'totalClaimedGold', v_total_gold,
    'totalClaimedItems', v_total_items,
    'remainingItemsCount', v_remaining_items_count,
    'save', v_save_row.save_json,
    'version', v_save_row.version
  );

  insert into public.mailbox_idempotency_keys (
    user_id, idempotency_key, request_hash, response
  ) values (
    p_user_id, p_idempotency_key, coalesce(p_request_hash, ''), v_response
  );

  return v_response;
end;
$$;

create or replace function public.cleanup_expired_mailbox_idempotency_keys()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  removed_count integer;
begin
  delete from public.mailbox_idempotency_keys
    where created_at < now() - interval '30 days';
  get diagnostics removed_count = row_count;
  return removed_count;
end;
$$;

revoke all on function public._mailbox_row_to_jsonb(public.player_mailbox)
  from public, anon, authenticated, service_role;
revoke all on function public._apply_mail_claim_to_locked_save(public.player_mailbox, public.player_saves, text[])
  from public, anon, authenticated, service_role;

revoke all on function public.send_player_mail(uuid, text, text, text, text, jsonb, timestamptz)
  from public, anon, authenticated;
grant execute on function public.send_player_mail(uuid, text, text, text, text, jsonb, timestamptz)
  to service_role;

revoke all on function public.mark_player_mail_read(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.mark_player_mail_read(uuid, uuid)
  to service_role;

revoke all on function public.claim_player_mail_atomic(uuid, uuid, smallint, uuid, text, text[])
  from public, anon, authenticated;
grant execute on function public.claim_player_mail_atomic(uuid, uuid, smallint, uuid, text, text[])
  to service_role;

revoke all on function public.claim_all_player_mail_atomic(uuid, smallint, uuid, text, text[])
  from public, anon, authenticated;
grant execute on function public.claim_all_player_mail_atomic(uuid, smallint, uuid, text, text[])
  to service_role;

revoke all on function public.cleanup_expired_mailbox_idempotency_keys()
  from public, anon, authenticated;
grant execute on function public.cleanup_expired_mailbox_idempotency_keys()
  to service_role;
