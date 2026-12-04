-- Phase 3 Items 2-4: Authoritative Player-to-Player Trade Escrow, RLS & Anti-Race RPCs

create table public.trade_sessions (
  id uuid primary key default gen_random_uuid(),
  server_id text not null,
  map_id text not null,
  instance_id text not null,
  initiator_id uuid not null references public.profiles (id) on delete cascade,
  partner_id uuid not null references public.profiles (id) on delete cascade,
  status text not null check (status in (
    'pending_invite',
    'negotiating',
    'locked',
    'completing',
    'completed',
    'cancelled',
    'expired'
  )),
  escrow_status text not null default 'none' check (escrow_status in (
    'none',
    'partial',
    'locked',
    'settling',
    'settled',
    'refunding',
    'refunded'
  )),
  offer_revision integer not null default 1 check (offer_revision > 0),
  initiator_offer jsonb not null default '{"items":[],"gold":0}'::jsonb,
  partner_offer jsonb not null default '{"items":[],"gold":0}'::jsonb,
  initiator_locked boolean not null default false,
  partner_locked boolean not null default false,
  initiator_confirmed boolean not null default false,
  partner_confirmed boolean not null default false,
  initiator_disconnected_at timestamptz null,
  partner_disconnected_at timestamptz null,
  disconnect_deadline_at timestamptz null,
  expires_at timestamptz null,
  cancel_reason text null,
  settlement_id uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trade_sessions_distinct_users check (initiator_id <> partner_id)
);

create index trade_sessions_initiator_status_idx
  on public.trade_sessions (initiator_id, status);
create index trade_sessions_partner_status_idx
  on public.trade_sessions (partner_id, status);
create index trade_sessions_active_idx
  on public.trade_sessions (status, updated_at)
  where status in ('pending_invite', 'negotiating', 'locked', 'completing');

create table public.trade_escrow_holdings (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.trade_sessions (id) on delete cascade,
  owner_user_id uuid not null references public.profiles (id) on delete cascade,
  character_slot smallint not null default 1 check (character_slot between 1 and 3),
  gold bigint not null default 0 check (gold >= 0 and gold <= 1000000000),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  status text not null default 'held' check (status in ('held', 'settled', 'refunded')),
  locked_at timestamptz not null default now(),
  released_at timestamptz null,
  unique (trade_id, owner_user_id)
);

create index trade_escrow_holdings_status_idx
  on public.trade_escrow_holdings (trade_id, status);

create table public.trade_idempotency_keys (
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  operation text not null,
  trade_id uuid null references public.trade_sessions (id) on delete cascade,
  request_hash text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, idempotency_key)
);

create index trade_idempotency_keys_created_at_idx
  on public.trade_idempotency_keys (created_at);

create table public.trade_audit_logs (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.trade_sessions (id) on delete cascade,
  actor_user_id uuid null references public.profiles (id) on delete set null,
  initiator_id uuid not null references public.profiles (id) on delete cascade,
  partner_id uuid not null references public.profiles (id) on delete cascade,
  event_type text not null,
  offer_revision integer not null,
  escrow_status text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index trade_audit_logs_trade_idx
  on public.trade_audit_logs (trade_id, created_at asc);
create index trade_audit_logs_initiator_idx
  on public.trade_audit_logs (initiator_id, created_at desc);
create index trade_audit_logs_partner_idx
  on public.trade_audit_logs (partner_id, created_at desc);

alter table public.trade_sessions enable row level security;
alter table public.trade_escrow_holdings enable row level security;
alter table public.trade_idempotency_keys enable row level security;
alter table public.trade_audit_logs enable row level security;

revoke all on
  public.trade_sessions,
  public.trade_escrow_holdings,
  public.trade_idempotency_keys,
  public.trade_audit_logs
  from anon, authenticated;

create policy "Players can read their own trade audit logs"
  on public.trade_audit_logs for select
  to authenticated
  using (auth.uid() = initiator_id or auth.uid() = partner_id);

grant select on public.trade_audit_logs to authenticated;

grant select, insert, update, delete on
  public.trade_sessions,
  public.trade_escrow_holdings,
  public.trade_idempotency_keys,
  public.trade_audit_logs
  to service_role;

create or replace function public._trade_collect_used_uids(p_save jsonb)
returns text[]
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uids text[] := array[]::text[];
  v_slot text;
  v_uid text;
  v_elem jsonb;
begin
  for v_slot in select unnest(array['helmet', 'armor', 'weapon', 'boots', 'accessory']) loop
    v_uid := p_save -> 'equipment' -> v_slot ->> 'uid';
    if v_uid is not null and v_uid <> '' then
      v_uids := array_append(v_uids, v_uid);
    end if;
  end loop;

  if jsonb_typeof(p_save -> 'bag') = 'array' then
    for v_elem in select * from jsonb_array_elements(p_save -> 'bag') loop
      v_uid := v_elem ->> 'uid';
      if v_uid is not null and v_uid <> '' then
        v_uids := array_append(v_uids, v_uid);
      end if;
    end loop;
  end if;

  if jsonb_typeof(p_save -> 'stash') = 'array' then
    for v_elem in select * from jsonb_array_elements(p_save -> 'stash') loop
      v_uid := v_elem ->> 'uid';
      if v_uid is not null and v_uid <> '' then
        v_uids := array_append(v_uids, v_uid);
      end if;
    end loop;
  end if;

  return v_uids;
end;
$$;

create or replace function public._trade_deduct_save_assets(
  p_save jsonb,
  p_items jsonb,
  p_gold bigint
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_gold bigint;
  v_bag jsonb;
  v_equipped_uids text[] := array[]::text[];
  v_seen_uids text[] := array[]::text[];
  v_slot text;
  v_eq_uid text;
  v_offer jsonb;
  v_uid text;
  v_def_id text;
  v_qty integer;
  v_category text;
  v_idx integer;
  v_bag_len integer;
  v_bag_item jsonb;
  v_bag_qty integer;
  v_found boolean;
  v_now_ms bigint;
  v_result jsonb;
begin
  if p_gold < 0 or p_gold > 1000000000 then
    raise exception 'trade_invalid_gold';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 12 then
    raise exception 'trade_invalid_items';
  end if;

  v_gold := coalesce((p_save -> 'player' ->> 'gold')::bigint, 0);
  if v_gold < p_gold then
    raise exception 'trade_insufficient_gold';
  end if;
  v_gold := v_gold - p_gold;

  for v_slot in select unnest(array['helmet', 'armor', 'weapon', 'boots', 'accessory']) loop
    v_eq_uid := p_save -> 'equipment' -> v_slot ->> 'uid';
    if v_eq_uid is not null and v_eq_uid <> '' then
      v_equipped_uids := array_append(v_equipped_uids, v_eq_uid);
    end if;
  end loop;

  v_bag := coalesce(p_save -> 'bag', '[]'::jsonb);
  if jsonb_typeof(v_bag) <> 'array' then
    raise exception 'trade_invalid_bag';
  end if;

  for v_offer in select * from jsonb_array_elements(p_items) loop
    v_uid := coalesce(v_offer ->> 'uid', '');
    v_def_id := coalesce(v_offer ->> 'defId', '');
    v_qty := coalesce((v_offer ->> 'qty')::integer, 0);
    v_category := coalesce(v_offer ->> 'category', 'equipment');

    if v_uid = '' or v_def_id = '' or v_qty < 1 or v_qty > 9999 then
      raise exception 'trade_invalid_offer_item';
    end if;
    if v_uid = any(v_seen_uids) then
      raise exception 'trade_duplicate_uid';
    end if;
    v_seen_uids := array_append(v_seen_uids, v_uid);

    if v_uid = any(v_equipped_uids) then
      raise exception 'trade_item_equipped';
    end if;

    v_found := false;
    v_bag_len := jsonb_array_length(v_bag);
    for v_idx in 0 .. v_bag_len - 1 loop
      v_bag_item := v_bag -> v_idx;
      if (v_bag_item ->> 'uid') = v_uid then
        if (v_bag_item ->> 'defId') <> v_def_id then
          raise exception 'trade_def_mismatch';
        end if;
        v_bag_qty := coalesce((v_bag_item ->> 'qty')::integer, 0);
        if v_category = 'equipment' and v_qty <> 1 then
          raise exception 'trade_equipment_qty_must_be_1';
        end if;
        if v_bag_qty < v_qty then
          raise exception 'trade_insufficient_qty';
        end if;
        if v_category = 'equipment' or v_bag_qty = v_qty then
          v_bag := v_bag - v_idx;
        else
          v_bag := jsonb_set(v_bag, array[v_idx::text, 'qty'], to_jsonb(v_bag_qty - v_qty), false);
        end if;
        v_found := true;
        exit;
      end if;
    end loop;

    if not v_found then
      raise exception 'trade_item_not_in_bag';
    end if;
  end loop;

  v_now_ms := greatest(
    coalesce((p_save ->> 'savedAt')::bigint, 0),
    floor(extract(epoch from clock_timestamp()) * 1000)::bigint
  );

  v_result := jsonb_set(p_save, '{version}', '3'::jsonb, true);
  v_result := jsonb_set(v_result, '{savedAt}', to_jsonb(v_now_ms), true);
  v_result := jsonb_set(v_result, '{player,gold}', to_jsonb(v_gold), true);
  v_result := jsonb_set(v_result, '{bag}', v_bag, true);

  if octet_length(v_result::text) > 65536 then
    raise exception 'save_too_large';
  end if;

  return v_result;
end;
$$;

create or replace function public._trade_credit_save_assets(
  p_save jsonb,
  p_items jsonb,
  p_gold bigint,
  p_enforce_capacity boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_gold bigint;
  v_tier integer;
  v_cap integer;
  v_bag jsonb;
  v_stash jsonb;
  v_used_uids text[];
  v_offer jsonb;
  v_item jsonb;
  v_def_id text;
  v_qty integer;
  v_category text;
  v_remaining integer;
  v_idx integer;
  v_bag_len integer;
  v_bag_item jsonb;
  v_bag_qty integer;
  v_add integer;
  v_pref_uid text;
  v_new_uid text;
  v_seq integer;
  v_now_ms bigint;
  v_result jsonb;
begin
  if p_gold < 0 or p_gold > 1000000000 then
    raise exception 'trade_invalid_gold';
  end if;
  if jsonb_typeof(p_items) <> 'array' then
    raise exception 'trade_invalid_items';
  end if;

  v_gold := coalesce((p_save -> 'player' ->> 'gold')::bigint, 0) + p_gold;
  if p_enforce_capacity and v_gold > 1000000000 then
    raise exception 'trade_gold_cap_exceeded';
  end if;
  v_gold := least(1000000000::bigint, v_gold);

  v_tier := greatest(0, least(4, coalesce((p_save ->> 'backpackTier')::integer, 0)));
  v_cap := greatest(40, least(80, greatest(40 + v_tier * 10, coalesce((p_save ->> 'bagCapacity')::integer, 40))));

  v_bag := case
    when jsonb_typeof(p_save -> 'bag') = 'array' then p_save -> 'bag'
    else '[]'::jsonb
  end;
  v_stash := case
    when jsonb_typeof(p_save -> 'stash') = 'array' then p_save -> 'stash'
    else '[]'::jsonb
  end;
  v_used_uids := public._trade_collect_used_uids(p_save);

  for v_offer in select * from jsonb_array_elements(p_items) loop
    v_item := coalesce(v_offer -> 'item', v_offer);
    v_def_id := coalesce(v_offer ->> 'defId', v_item ->> 'defId', '');
    v_qty := coalesce((v_offer ->> 'qty')::integer, (v_item ->> 'qty')::integer, 1);
    v_category := coalesce(v_offer ->> 'category', 'equipment');
    v_remaining := v_qty;

    if v_def_id = '' or v_remaining < 1 or v_remaining > 9999 then
      raise exception 'trade_invalid_credit_item';
    end if;

    if v_category <> 'equipment' then
      v_bag_len := jsonb_array_length(v_bag);
      for v_idx in 0 .. v_bag_len - 1 loop
        v_bag_item := v_bag -> v_idx;
        if (v_bag_item ->> 'defId') = v_def_id then
          v_bag_qty := coalesce((v_bag_item ->> 'qty')::integer, 0);
          if v_bag_qty + v_remaining <= 9999 then
            v_bag := jsonb_set(v_bag, array[v_idx::text, 'qty'], to_jsonb(v_bag_qty + v_remaining), false);
            v_remaining := 0;
            exit;
          elsif p_enforce_capacity then
            raise exception 'trade_stack_overflow';
          elsif v_bag_qty < 9999 then
            v_add := 9999 - v_bag_qty;
            v_bag := jsonb_set(v_bag, array[v_idx::text, 'qty'], '9999'::jsonb, false);
            v_remaining := v_remaining - v_add;
          end if;
        end if;
      end loop;
    end if;

    if v_remaining > 0 then
      v_pref_uid := coalesce(v_item ->> 'uid', v_offer ->> 'uid', 'item');
      if v_pref_uid <> '' and char_length(v_pref_uid) <= 100 and not (v_pref_uid = any(v_used_uids)) then
        v_new_uid := v_pref_uid;
      else
        v_seq := 1;
        loop
          v_new_uid := left('tr_' || v_pref_uid, 84) || '_' || v_seq::text;
          exit when not (v_new_uid = any(v_used_uids));
          v_seq := v_seq + 1;
        end loop;
      end if;
      v_used_uids := array_append(v_used_uids, v_new_uid);

      v_item := jsonb_set(v_item, '{uid}', to_jsonb(v_new_uid), true);
      v_item := jsonb_set(v_item, '{defId}', to_jsonb(v_def_id), true);
      v_item := jsonb_set(
        v_item,
        '{qty}',
        to_jsonb(case when v_category = 'equipment' then 1 else v_remaining end),
        true
      );

      if p_enforce_capacity and jsonb_array_length(v_bag) >= v_cap then
        raise exception 'trade_bag_full';
      end if;

      if jsonb_array_length(v_bag) < (case when p_enforce_capacity then v_cap else 80 end) then
        v_bag := v_bag || jsonb_build_array(v_item);
      elsif not p_enforce_capacity and jsonb_array_length(v_stash) < 80 then
        v_stash := v_stash || jsonb_build_array(v_item);
      else
        raise exception 'trade_bag_full';
      end if;
    end if;
  end loop;

  v_now_ms := greatest(
    coalesce((p_save ->> 'savedAt')::bigint, 0),
    floor(extract(epoch from clock_timestamp()) * 1000)::bigint
  );

  v_result := jsonb_set(p_save, '{version}', '3'::jsonb, true);
  v_result := jsonb_set(v_result, '{savedAt}', to_jsonb(v_now_ms), true);
  v_result := jsonb_set(v_result, '{player,gold}', to_jsonb(v_gold), true);
  v_result := jsonb_set(v_result, '{bag}', v_bag, true);
  if p_save ? 'stash' or jsonb_array_length(v_stash) > 0 then
    v_result := jsonb_set(v_result, '{stash}', v_stash, true);
  end if;

  if octet_length(v_result::text) > 65536 then
    raise exception 'save_too_large';
  end if;

  return v_result;
end;
$$;

create or replace function public.lock_trade_escrow_atomic(
  p_trade_id uuid,
  p_actor_user_id uuid,
  p_character_slot smallint,
  p_expected_revision integer,
  p_items jsonb,
  p_gold bigint,
  p_idempotency_key uuid,
  p_request_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prior public.trade_idempotency_keys%rowtype;
  v_session public.trade_sessions%rowtype;
  v_is_initiator boolean;
  v_actor_save public.player_saves%rowtype;
  v_next_save_json jsonb;
  v_next_version integer;
  v_next_escrow_status text;
  v_next_status text;
  v_response jsonb;
begin
  if p_character_slot not between 1 and 3 then
    raise exception 'trade_invalid_slot';
  end if;

  select * into v_prior
    from public.trade_idempotency_keys
    where user_id = p_actor_user_id and idempotency_key = p_idempotency_key;
  if found then
    if v_prior.operation <> 'lock' or v_prior.request_hash <> p_request_hash then
      raise exception 'idempotency_key_reused';
    end if;
    return v_prior.response || '{"idempotentReplay": true}'::jsonb;
  end if;

  select * into v_session
    from public.trade_sessions
    where id = p_trade_id
    for update;
  if not found then
    raise exception 'trade_not_found';
  end if;

  if p_actor_user_id <> v_session.initiator_id and p_actor_user_id <> v_session.partner_id then
    raise exception 'trade_forbidden';
  end if;
  if v_session.status not in ('negotiating', 'locked') then
    raise exception 'trade_invalid_state';
  end if;
  if v_session.offer_revision <> p_expected_revision then
    raise exception 'trade_revision_mismatch';
  end if;

  v_is_initiator := (p_actor_user_id = v_session.initiator_id);
  if (v_is_initiator and v_session.initiator_locked) or ((not v_is_initiator) and v_session.partner_locked) then
    raise exception 'trade_already_locked';
  end if;

  -- Deterministic ascending user lock order across both players prevents deadlocks.
  perform 1
    from public.profiles
    where id in (v_session.initiator_id, v_session.partner_id)
    order by id asc
    for update;

  perform 1
    from public.player_saves
    where user_id in (v_session.initiator_id, v_session.partner_id)
      and character_slot = p_character_slot
    order by user_id asc
    for update;

  select * into v_actor_save
    from public.player_saves
    where user_id = p_actor_user_id and character_slot = p_character_slot;
  if not found then
    raise exception 'trade_save_not_found';
  end if;

  v_next_save_json := public._trade_deduct_save_assets(v_actor_save.save_json, p_items, p_gold);

  update public.player_saves
    set save_json = v_next_save_json,
        version = v_actor_save.version + 1,
        updated_at = now()
    where user_id = p_actor_user_id and character_slot = p_character_slot
    returning version into v_next_version;

  insert into public.trade_escrow_holdings (
    trade_id, owner_user_id, character_slot, gold, items, status, locked_at, released_at
  ) values (
    p_trade_id, p_actor_user_id, p_character_slot, p_gold, p_items, 'held', now(), null
  )
  on conflict (trade_id, owner_user_id) do update
    set character_slot = excluded.character_slot,
        gold = excluded.gold,
        items = excluded.items,
        status = 'held',
        locked_at = now(),
        released_at = null
    where public.trade_escrow_holdings.status = 'refunded';

  if not found then
    raise exception 'trade_escrow_conflict';
  end if;

  if v_is_initiator then
    v_session.initiator_locked := true;
    v_session.initiator_offer := jsonb_build_object('items', p_items, 'gold', p_gold);
  else
    v_session.partner_locked := true;
    v_session.partner_offer := jsonb_build_object('items', p_items, 'gold', p_gold);
  end if;

  if v_session.initiator_locked and v_session.partner_locked then
    v_next_escrow_status := 'locked';
    v_next_status := 'locked';
  else
    v_next_escrow_status := 'partial';
    v_next_status := 'negotiating';
  end if;

  update public.trade_sessions
    set initiator_locked = v_session.initiator_locked,
        partner_locked = v_session.partner_locked,
        initiator_offer = v_session.initiator_offer,
        partner_offer = v_session.partner_offer,
        escrow_status = v_next_escrow_status,
        status = v_next_status,
        updated_at = now()
    where id = p_trade_id
    returning * into v_session;

  insert into public.trade_audit_logs (
    trade_id, actor_user_id, initiator_id, partner_id, event_type, offer_revision, escrow_status, details
  ) values (
    p_trade_id,
    p_actor_user_id,
    v_session.initiator_id,
    v_session.partner_id,
    'escrow_locked',
    v_session.offer_revision,
    v_session.escrow_status,
    jsonb_build_object(
      'gold', p_gold,
      'itemCount', jsonb_array_length(p_items),
      'saveVersion', v_next_version
    )
  );

  v_response := jsonb_build_object(
    'session', row_to_json(v_session)::jsonb,
    'actorSave', v_next_save_json,
    'actorVersion', v_next_version
  );

  insert into public.trade_idempotency_keys (
    user_id, idempotency_key, operation, trade_id, request_hash, response
  ) values (
    p_actor_user_id, p_idempotency_key, 'lock', p_trade_id, p_request_hash, v_response
  );

  return v_response;
end;
$$;

create or replace function public.settle_trade_escrow_atomic(
  p_trade_id uuid,
  p_actor_user_id uuid,
  p_character_slot smallint,
  p_expected_revision integer,
  p_idempotency_key uuid,
  p_request_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prior public.trade_idempotency_keys%rowtype;
  v_session public.trade_sessions%rowtype;
  v_is_initiator boolean;
  v_init_holding public.trade_escrow_holdings%rowtype;
  v_part_holding public.trade_escrow_holdings%rowtype;
  v_init_save public.player_saves%rowtype;
  v_part_save public.player_saves%rowtype;
  v_next_init_json jsonb;
  v_next_part_json jsonb;
  v_next_init_ver integer;
  v_next_part_ver integer;
  v_settlement_id uuid;
  v_response jsonb;
begin
  if p_character_slot not between 1 and 3 then
    raise exception 'trade_invalid_slot';
  end if;

  select * into v_prior
    from public.trade_idempotency_keys
    where user_id = p_actor_user_id and idempotency_key = p_idempotency_key;
  if found then
    if v_prior.operation <> 'settle' or v_prior.request_hash <> p_request_hash then
      raise exception 'idempotency_key_reused';
    end if;
    return v_prior.response || '{"idempotentReplay": true}'::jsonb;
  end if;

  select * into v_session
    from public.trade_sessions
    where id = p_trade_id
    for update;
  if not found then
    raise exception 'trade_not_found';
  end if;

  if p_actor_user_id <> v_session.initiator_id and p_actor_user_id <> v_session.partner_id then
    raise exception 'trade_forbidden';
  end if;
  if v_session.status <> 'locked' or not v_session.initiator_locked or not v_session.partner_locked then
    raise exception 'trade_not_locked';
  end if;
  if v_session.offer_revision <> p_expected_revision then
    raise exception 'trade_revision_mismatch';
  end if;

  v_is_initiator := (p_actor_user_id = v_session.initiator_id);
  if v_is_initiator then
    v_session.initiator_confirmed := true;
  else
    v_session.partner_confirmed := true;
  end if;

  if not (v_session.initiator_confirmed and v_session.partner_confirmed) then
    update public.trade_sessions
      set initiator_confirmed = v_session.initiator_confirmed,
          partner_confirmed = v_session.partner_confirmed,
          updated_at = now()
      where id = p_trade_id
      returning * into v_session;

    insert into public.trade_audit_logs (
      trade_id, actor_user_id, initiator_id, partner_id, event_type, offer_revision, escrow_status, details
    ) values (
      p_trade_id,
      p_actor_user_id,
      v_session.initiator_id,
      v_session.partner_id,
      'trade_confirmed',
      v_session.offer_revision,
      v_session.escrow_status,
      jsonb_build_object('waitingPartner', true)
    );

    v_response := jsonb_build_object(
      'settled', false,
      'session', row_to_json(v_session)::jsonb
    );

    insert into public.trade_idempotency_keys (
      user_id, idempotency_key, operation, trade_id, request_hash, response
    ) values (
      p_actor_user_id, p_idempotency_key, 'settle', p_trade_id, p_request_hash, v_response
    );

    return v_response;
  end if;

  -- Both parties confirmed: lock saves and escrow holdings in deterministic ascending user_id order.
  update public.trade_sessions
    set status = 'completing',
        escrow_status = 'settling',
        initiator_confirmed = true,
        partner_confirmed = true,
        updated_at = now()
    where id = p_trade_id;

  perform 1
    from public.profiles
    where id in (v_session.initiator_id, v_session.partner_id)
    order by id asc
    for update;

  perform 1
    from public.player_saves
    where user_id in (v_session.initiator_id, v_session.partner_id)
      and character_slot = p_character_slot
    order by user_id asc
    for update;

  perform 1
    from public.trade_escrow_holdings
    where trade_id = p_trade_id and status = 'held'
    order by owner_user_id asc
    for update;

  select * into v_init_holding
    from public.trade_escrow_holdings
    where trade_id = p_trade_id and owner_user_id = v_session.initiator_id and status = 'held';
  select * into v_part_holding
    from public.trade_escrow_holdings
    where trade_id = p_trade_id and owner_user_id = v_session.partner_id and status = 'held';
  if not found or v_init_holding.id is null or v_part_holding.id is null then
    raise exception 'trade_escrow_missing';
  end if;

  select * into v_init_save
    from public.player_saves
    where user_id = v_session.initiator_id and character_slot = p_character_slot;
  select * into v_part_save
    from public.player_saves
    where user_id = v_session.partner_id and character_slot = p_character_slot;
  if v_init_save.user_id is null or v_part_save.user_id is null then
    raise exception 'trade_save_not_found';
  end if;

  v_next_init_json := public._trade_credit_save_assets(
    v_init_save.save_json, v_part_holding.items, v_part_holding.gold, true
  );
  v_next_part_json := public._trade_credit_save_assets(
    v_part_save.save_json, v_init_holding.items, v_init_holding.gold, true
  );

  update public.player_saves
    set save_json = v_next_init_json,
        version = v_init_save.version + 1,
        updated_at = now()
    where user_id = v_session.initiator_id and character_slot = p_character_slot
    returning version into v_next_init_ver;

  update public.player_saves
    set save_json = v_next_part_json,
        version = v_part_save.version + 1,
        updated_at = now()
    where user_id = v_session.partner_id and character_slot = p_character_slot
    returning version into v_next_part_ver;

  update public.trade_escrow_holdings
    set status = 'settled',
        released_at = now()
    where trade_id = p_trade_id and status = 'held';

  v_settlement_id := gen_random_uuid();
  update public.trade_sessions
    set status = 'completed',
        escrow_status = 'settled',
        initiator_confirmed = true,
        partner_confirmed = true,
        settlement_id = v_settlement_id,
        updated_at = now()
    where id = p_trade_id
    returning * into v_session;

  insert into public.trade_audit_logs (
    trade_id, actor_user_id, initiator_id, partner_id, event_type, offer_revision, escrow_status, details
  ) values (
    p_trade_id,
    p_actor_user_id,
    v_session.initiator_id,
    v_session.partner_id,
    'trade_settled',
    v_session.offer_revision,
    'settled',
    jsonb_build_object(
      'settlementId', v_settlement_id,
      'initiatorGoldSent', v_init_holding.gold,
      'initiatorItemCount', jsonb_array_length(v_init_holding.items),
      'partnerGoldSent', v_part_holding.gold,
      'partnerItemCount', jsonb_array_length(v_part_holding.items)
    )
  );

  v_response := jsonb_build_object(
    'settled', true,
    'session', row_to_json(v_session)::jsonb,
    'initiatorSave', v_next_init_json,
    'initiatorVersion', v_next_init_ver,
    'partnerSave', v_next_part_json,
    'partnerVersion', v_next_part_ver
  );

  insert into public.trade_idempotency_keys (
    user_id, idempotency_key, operation, trade_id, request_hash, response
  ) values (
    p_actor_user_id, p_idempotency_key, 'settle', p_trade_id, p_request_hash, v_response
  );

  return v_response;
end;
$$;

create or replace function public.refund_trade_escrow_atomic(
  p_trade_id uuid,
  p_actor_user_id uuid,
  p_character_slot smallint,
  p_reason text,
  p_next_status text,
  p_idempotency_key uuid,
  p_request_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prior public.trade_idempotency_keys%rowtype;
  v_session public.trade_sessions%rowtype;
  v_holding public.trade_escrow_holdings%rowtype;
  v_save public.player_saves%rowtype;
  v_next_json jsonb;
  v_next_ver integer;
  v_init_json jsonb := null;
  v_init_ver integer := null;
  v_part_json jsonb := null;
  v_part_ver integer := null;
  v_refunded_count integer := 0;
  v_event_type text;
  v_response jsonb;
begin
  if p_character_slot not between 1 and 3 then
    raise exception 'trade_invalid_slot';
  end if;
  if p_next_status not in ('negotiating', 'cancelled', 'expired') then
    raise exception 'trade_invalid_next_status';
  end if;

  if p_actor_user_id is not null then
    select * into v_prior
      from public.trade_idempotency_keys
      where user_id = p_actor_user_id and idempotency_key = p_idempotency_key;
    if found then
      if v_prior.operation <> 'refund' or v_prior.request_hash <> p_request_hash then
        raise exception 'idempotency_key_reused';
      end if;
      return v_prior.response || '{"idempotentReplay": true}'::jsonb;
    end if;
  end if;

  select * into v_session
    from public.trade_sessions
    where id = p_trade_id
    for update;
  if not found then
    raise exception 'trade_not_found';
  end if;

  if v_session.status = 'completed' then
    raise exception 'trade_already_completed';
  end if;
  if p_next_status = 'negotiating' and v_session.status in ('cancelled', 'expired') then
    raise exception 'trade_already_finalized';
  end if;

  perform 1
    from public.profiles
    where id in (v_session.initiator_id, v_session.partner_id)
    order by id asc
    for update;

  perform 1
    from public.player_saves
    where user_id in (v_session.initiator_id, v_session.partner_id)
      and character_slot = p_character_slot
    order by user_id asc
    for update;

  for v_holding in
    select *
    from public.trade_escrow_holdings
    where trade_id = p_trade_id and status = 'held'
    order by owner_user_id asc
    for update
  loop
    select * into v_save
      from public.player_saves
      where user_id = v_holding.owner_user_id and character_slot = v_holding.character_slot;
    if found then
      v_next_json := public._trade_credit_save_assets(
        v_save.save_json, v_holding.items, v_holding.gold, false
      );
      update public.player_saves
        set save_json = v_next_json,
            version = v_save.version + 1,
            updated_at = now()
        where user_id = v_holding.owner_user_id and character_slot = v_holding.character_slot
        returning version into v_next_ver;

      if v_holding.owner_user_id = v_session.initiator_id then
        v_init_json := v_next_json;
        v_init_ver := v_next_ver;
      else
        v_part_json := v_next_json;
        v_part_ver := v_next_ver;
      end if;
    end if;

    update public.trade_escrow_holdings
      set status = 'refunded',
          released_at = now()
      where id = v_holding.id;

    v_refunded_count := v_refunded_count + 1;
  end loop;

  if p_next_status = 'negotiating' then
    update public.trade_sessions
      set status = 'negotiating',
          escrow_status = 'none',
          initiator_locked = false,
          partner_locked = false,
          initiator_confirmed = false,
          partner_confirmed = false,
          offer_revision = v_session.offer_revision + 1,
          updated_at = now()
      where id = p_trade_id
      returning * into v_session;
    v_event_type := 'escrow_unlocked_for_edit';
  else
    update public.trade_sessions
      set status = p_next_status,
          escrow_status = case
            when v_refunded_count > 0 or v_session.escrow_status in ('partial', 'locked', 'settling', 'refunded')
              then 'refunded'
            else 'none'
          end,
          initiator_locked = false,
          partner_locked = false,
          initiator_confirmed = false,
          partner_confirmed = false,
          cancel_reason = coalesce(nullif(p_reason, ''), v_session.cancel_reason),
          updated_at = now()
      where id = p_trade_id
      returning * into v_session;
    v_event_type := case
      when v_refunded_count > 0 then 'escrow_refunded'
      when p_next_status = 'expired' then 'trade_expired'
      else 'trade_cancelled'
    end;
  end if;

  insert into public.trade_audit_logs (
    trade_id, actor_user_id, initiator_id, partner_id, event_type, offer_revision, escrow_status, details
  ) values (
    p_trade_id,
    p_actor_user_id,
    v_session.initiator_id,
    v_session.partner_id,
    v_event_type,
    v_session.offer_revision,
    v_session.escrow_status,
    jsonb_build_object(
      'reason', coalesce(p_reason, ''),
      'refundedCount', v_refunded_count,
      'nextStatus', p_next_status
    )
  );

  v_response := jsonb_build_object(
    'session', row_to_json(v_session)::jsonb,
    'refundedCount', v_refunded_count,
    'initiatorSave', v_init_json,
    'initiatorVersion', v_init_ver,
    'partnerSave', v_part_json,
    'partnerVersion', v_part_ver
  );

  if p_actor_user_id is not null then
    insert into public.trade_idempotency_keys (
      user_id, idempotency_key, operation, trade_id, request_hash, response
    ) values (
      p_actor_user_id, p_idempotency_key, 'refund', p_trade_id, p_request_hash, v_response
    );
  end if;

  return v_response;
end;
$$;

create or replace function public.set_trade_offer_atomic(
  p_trade_id uuid,
  p_actor_user_id uuid,
  p_character_slot smallint,
  p_items jsonb,
  p_gold bigint,
  p_expected_revision integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_session public.trade_sessions%rowtype;
  v_holding public.trade_escrow_holdings%rowtype;
  v_save public.player_saves%rowtype;
  v_next_json jsonb;
  v_next_ver integer;
  v_init_json jsonb := null;
  v_init_ver integer := null;
  v_part_json jsonb := null;
  v_part_ver integer := null;
  v_refunded_count integer := 0;
  v_is_initiator boolean;
  v_next_offer jsonb;
begin
  if p_character_slot not between 1 and 3 then
    raise exception 'trade_invalid_slot';
  end if;
  if p_gold < 0 or p_gold > 1000000000 then
    raise exception 'trade_invalid_gold';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 12 then
    raise exception 'trade_invalid_items';
  end if;

  select * into v_session
    from public.trade_sessions
    where id = p_trade_id
    for update;
  if not found then
    raise exception 'trade_not_found';
  end if;

  if p_actor_user_id <> v_session.initiator_id and p_actor_user_id <> v_session.partner_id then
    raise exception 'trade_forbidden';
  end if;
  if v_session.status not in ('negotiating', 'locked') then
    raise exception 'trade_invalid_state';
  end if;
  if p_expected_revision is not null and v_session.offer_revision <> p_expected_revision then
    raise exception 'trade_revision_mismatch';
  end if;

  perform 1
    from public.profiles
    where id in (v_session.initiator_id, v_session.partner_id)
    order by id asc
    for update;

  perform 1
    from public.player_saves
    where user_id in (v_session.initiator_id, v_session.partner_id)
      and character_slot = p_character_slot
    order by user_id asc
    for update;

  for v_holding in
    select *
    from public.trade_escrow_holdings
    where trade_id = p_trade_id and status = 'held'
    order by owner_user_id asc
    for update
  loop
    select * into v_save
      from public.player_saves
      where user_id = v_holding.owner_user_id and character_slot = v_holding.character_slot;
    if found then
      v_next_json := public._trade_credit_save_assets(
        v_save.save_json, v_holding.items, v_holding.gold, false
      );
      update public.player_saves
        set save_json = v_next_json,
            version = v_save.version + 1,
            updated_at = now()
        where user_id = v_holding.owner_user_id and character_slot = v_holding.character_slot
        returning version into v_next_ver;

      if v_holding.owner_user_id = v_session.initiator_id then
        v_init_json := v_next_json;
        v_init_ver := v_next_ver;
      else
        v_part_json := v_next_json;
        v_part_ver := v_next_ver;
      end if;
    end if;

    update public.trade_escrow_holdings
      set status = 'refunded',
          released_at = now()
      where id = v_holding.id;

    v_refunded_count := v_refunded_count + 1;
  end loop;

  v_is_initiator := (p_actor_user_id = v_session.initiator_id);
  v_next_offer := jsonb_build_object('items', p_items, 'gold', p_gold);

  update public.trade_sessions
    set status = 'negotiating',
        escrow_status = 'none',
        initiator_locked = false,
        partner_locked = false,
        initiator_confirmed = false,
        partner_confirmed = false,
        offer_revision = v_session.offer_revision + 1,
        initiator_offer = case when v_is_initiator then v_next_offer else v_session.initiator_offer end,
        partner_offer = case when not v_is_initiator then v_next_offer else v_session.partner_offer end,
        updated_at = now()
    where id = p_trade_id
    returning * into v_session;

  insert into public.trade_audit_logs (
    trade_id, actor_user_id, initiator_id, partner_id, event_type, offer_revision, escrow_status, details
  ) values (
    p_trade_id,
    p_actor_user_id,
    v_session.initiator_id,
    v_session.partner_id,
    'offer_updated',
    v_session.offer_revision,
    v_session.escrow_status,
    jsonb_build_object(
      'gold', p_gold,
      'itemCount', jsonb_array_length(p_items),
      'refundedEscrowCount', v_refunded_count
    )
  );

  return jsonb_build_object(
    'session', row_to_json(v_session)::jsonb,
    'refundedCount', v_refunded_count,
    'initiatorSave', v_init_json,
    'initiatorVersion', v_init_ver,
    'partnerSave', v_part_json,
    'partnerVersion', v_part_ver
  );
end;
$$;

create or replace function public.create_trade_session_atomic(
  p_trade_id uuid,
  p_server_id text,
  p_map_id text,
  p_instance_id text,
  p_initiator_id uuid,
  p_partner_id uuid,
  p_expires_at timestamptz,
  p_audit_id uuid default null,
  p_event_type text default 'trade_invited',
  p_audit_details jsonb default '{}'::jsonb
)
returns public.trade_sessions
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_session public.trade_sessions%rowtype;
  v_conflict_count integer;
begin
  if p_initiator_id = p_partner_id then
    raise exception 'trade_self_forbidden';
  end if;

  -- Deterministic ascending user lock order prevents concurrent double-invite races.
  perform 1
    from public.profiles
    where id in (p_initiator_id, p_partner_id)
    order by id asc
    for update;

  select count(*)::integer into v_conflict_count
    from public.trade_sessions
    where status in ('pending_invite', 'negotiating', 'locked', 'completing')
      and (
        initiator_id in (p_initiator_id, p_partner_id)
        or partner_id in (p_initiator_id, p_partner_id)
      );

  if v_conflict_count > 0 then
    raise exception 'trade_already_active';
  end if;

  insert into public.trade_sessions (
    id, server_id, map_id, instance_id, initiator_id, partner_id,
    status, escrow_status, offer_revision, initiator_offer, partner_offer, expires_at
  ) values (
    p_trade_id, p_server_id, p_map_id, p_instance_id, p_initiator_id, p_partner_id,
    'pending_invite', 'none', 1, '{"items":[],"gold":0}'::jsonb, '{"items":[],"gold":0}'::jsonb, p_expires_at
  )
  returning * into v_session;

  insert into public.trade_audit_logs (
    id, trade_id, actor_user_id, initiator_id, partner_id, event_type, offer_revision, escrow_status, details
  ) values (
    coalesce(p_audit_id, gen_random_uuid()),
    p_trade_id,
    p_initiator_id,
    p_initiator_id,
    p_partner_id,
    coalesce(nullif(p_event_type, ''), 'trade_invited'),
    1,
    'none',
    coalesce(p_audit_details, '{}'::jsonb)
  );

  return v_session;
end;
$$;

create or replace function public.cleanup_expired_trade_idempotency_keys()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  removed_count integer;
begin
  delete from public.trade_idempotency_keys
    where created_at < now() - interval '30 days';
  get diagnostics removed_count = row_count;
  return removed_count;
end;
$$;

revoke all on function public._trade_collect_used_uids(jsonb) from public, anon, authenticated;
revoke all on function public._trade_deduct_save_assets(jsonb, jsonb, bigint) from public, anon, authenticated;
revoke all on function public._trade_credit_save_assets(jsonb, jsonb, bigint, boolean) from public, anon, authenticated;
revoke all on function public.create_trade_session_atomic(uuid, text, text, text, uuid, uuid, timestamptz, uuid, text, jsonb)
  from public, anon, authenticated;
revoke all on function public.set_trade_offer_atomic(uuid, uuid, smallint, jsonb, bigint, integer)
  from public, anon, authenticated;
revoke all on function public.lock_trade_escrow_atomic(uuid, uuid, smallint, integer, jsonb, bigint, uuid, text)
  from public, anon, authenticated;
revoke all on function public.settle_trade_escrow_atomic(uuid, uuid, smallint, integer, uuid, text)
  from public, anon, authenticated;
revoke all on function public.refund_trade_escrow_atomic(uuid, uuid, smallint, text, text, uuid, text)
  from public, anon, authenticated;
revoke all on function public.cleanup_expired_trade_idempotency_keys()
  from public, anon, authenticated;

grant execute on function public.create_trade_session_atomic(uuid, text, text, text, uuid, uuid, timestamptz, uuid, text, jsonb)
  to service_role;
grant execute on function public.set_trade_offer_atomic(uuid, uuid, smallint, jsonb, bigint, integer)
  to service_role;
grant execute on function public.lock_trade_escrow_atomic(uuid, uuid, smallint, integer, jsonb, bigint, uuid, text)
  to service_role;
grant execute on function public.settle_trade_escrow_atomic(uuid, uuid, smallint, integer, uuid, text)
  to service_role;
grant execute on function public.refund_trade_escrow_atomic(uuid, uuid, smallint, text, text, uuid, text)
  to service_role;
grant execute on function public.cleanup_expired_trade_idempotency_keys()
  to service_role;
