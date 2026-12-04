-- Phase 7 Item 3: UTC+7 Server-Time 7-Day Beginner Attendance & Catch-up
-- Strictly enforces server-side Asia/Ho_Chi_Minh (UTC+7) calendar dates,
-- unique per-day claims, RLS isolation, and atomic gold deduction + mailbox reward delivery.

create table public.player_attendance_cycles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  cycle_id text not null default 'beginner_7d',
  start_date_utc7 date not null default (now() at time zone 'Asia/Ho_Chi_Minh')::date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, cycle_id),
  constraint player_attendance_cycles_cycle_id_format check (cycle_id ~ '^[a-z0-9_]{3,32}$')
);

create table public.player_attendance_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  cycle_id text not null default 'beginner_7d',
  day_index smallint not null check (day_index between 1 and 7),
  claim_kind text not null check (claim_kind in ('daily', 'catchup')),
  claimed_date_utc7 date not null default (now() at time zone 'Asia/Ho_Chi_Minh')::date,
  gold_spent integer not null default 0 check (gold_spent >= 0),
  rewards jsonb not null,
  mail_id uuid,
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  constraint player_attendance_claims_unique_day unique (user_id, cycle_id, day_index),
  constraint player_attendance_claims_cycle_fk
    foreign key (user_id, cycle_id)
    references public.player_attendance_cycles (user_id, cycle_id)
    on delete cascade,
  constraint player_attendance_claims_rewards_object check (jsonb_typeof(rewards) = 'object')
);

create index player_attendance_claims_user_cycle_idx
  on public.player_attendance_claims (user_id, cycle_id, day_index);

create table public.attendance_idempotency_keys (
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  request_hash text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, idempotency_key)
);

create index attendance_idempotency_keys_created_idx
  on public.attendance_idempotency_keys (created_at);

alter table public.player_attendance_cycles enable row level security;
alter table public.player_attendance_claims enable row level security;
alter table public.attendance_idempotency_keys enable row level security;

revoke all on public.player_attendance_cycles, public.player_attendance_claims, public.attendance_idempotency_keys
  from public, anon, authenticated;

create policy "Players can read own attendance cycles"
  on public.player_attendance_cycles for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Players can read own attendance claims"
  on public.player_attendance_claims for select
  to authenticated
  using (auth.uid() = user_id);

grant select on public.player_attendance_cycles, public.player_attendance_claims to authenticated;
grant select, insert, update, delete
  on public.player_attendance_cycles, public.player_attendance_claims, public.attendance_idempotency_keys
  to service_role;

create or replace function public.get_or_init_attendance_status(
  p_user_id uuid,
  p_cycle_id text default 'beginner_7d'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_today_utc7 date;
  v_cycle public.player_attendance_cycles%rowtype;
  v_raw_day integer;
  v_unlocked_day integer;
  v_claims jsonb;
begin
  if p_cycle_id is null or p_cycle_id !~ '^[a-z0-9_]{3,32}$' then
    raise exception 'attendance_invalid_cycle';
  end if;

  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  v_today_utc7 := (now() at time zone 'Asia/Ho_Chi_Minh')::date;

  insert into public.player_attendance_cycles (user_id, cycle_id, start_date_utc7)
  values (p_user_id, p_cycle_id, v_today_utc7)
  on conflict (user_id, cycle_id) do nothing;

  select * into v_cycle
  from public.player_attendance_cycles
  where user_id = p_user_id and cycle_id = p_cycle_id;

  v_raw_day := (v_today_utc7 - v_cycle.start_date_utc7) + 1;
  v_unlocked_day := least(7, greatest(1, v_raw_day));

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'dayIndex', c.day_index,
        'claimKind', c.claim_kind,
        'claimedDateUtc7', c.claimed_date_utc7::text,
        'goldSpent', c.gold_spent,
        'rewards', c.rewards,
        'mailId', c.mail_id,
        'createdAt', c.created_at
      )
      order by c.day_index asc
    ),
    '[]'::jsonb
  )
  into v_claims
  from public.player_attendance_claims c
  where c.user_id = p_user_id and c.cycle_id = p_cycle_id;

  return jsonb_build_object(
    'cycleId', v_cycle.cycle_id,
    'startDateUtc7', v_cycle.start_date_utc7::text,
    'serverDateUtc7', v_today_utc7::text,
    'unlockedDayIndex', v_unlocked_day,
    'claims', v_claims
  );
end;
$$;

create or replace function public.claim_attendance_day_atomic(
  p_user_id uuid,
  p_cycle_id text,
  p_day_index smallint,
  p_claim_kind text,
  p_catchup_cost_gold integer,
  p_rewards jsonb,
  p_mail_title text,
  p_mail_body text,
  p_mail_expires_at timestamptz,
  p_idempotency_key uuid,
  p_request_hash text,
  p_character_slot smallint default 1,
  p_deliver_to_mailbox boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  prior_req public.attendance_idempotency_keys%rowtype;
  v_today_utc7 date;
  v_cycle public.player_attendance_cycles%rowtype;
  v_raw_day integer;
  v_unlocked_day integer;
  v_save public.player_saves%rowtype;
  v_updated_save public.player_saves%rowtype;
  v_current_gold integer;
  v_next_gold integer;
  v_next_save_json jsonb;
  v_mail_id uuid;
  v_delivered_to_mailbox boolean := false;
  v_source_ref text;
  v_claim public.player_attendance_claims%rowtype;
  v_response jsonb;
begin
  if p_cycle_id is null or p_cycle_id !~ '^[a-z0-9_]{3,32}$' then
    raise exception 'attendance_invalid_cycle';
  end if;
  if p_day_index not between 1 and 7 then
    raise exception 'attendance_invalid_day';
  end if;
  if p_claim_kind not in ('daily', 'catchup') then
    raise exception 'attendance_invalid_kind';
  end if;
  if p_catchup_cost_gold < 0 or p_character_slot not between 1 and 3 then
    raise exception 'attendance_invalid_params';
  end if;
  if (p_claim_kind = 'daily' and p_catchup_cost_gold <> 0)
     or (p_claim_kind = 'catchup' and p_catchup_cost_gold <= 0) then
    raise exception 'attendance_invalid_cost';
  end if;
  if jsonb_typeof(p_rewards) <> 'object' then
    raise exception 'attendance_invalid_rewards';
  end if;

  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into prior_req
  from public.attendance_idempotency_keys
  where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    if prior_req.request_hash <> p_request_hash then
      raise exception 'idempotency_key_reused';
    end if;
    return prior_req.response || jsonb_build_object('idempotentReplay', true);
  end if;

  -- Strictly compute UTC+7 date from DB/server clock (client clocks never accepted).
  v_today_utc7 := (now() at time zone 'Asia/Ho_Chi_Minh')::date;

  insert into public.player_attendance_cycles (user_id, cycle_id, start_date_utc7)
  values (p_user_id, p_cycle_id, v_today_utc7)
  on conflict (user_id, cycle_id) do nothing;

  select * into v_cycle
  from public.player_attendance_cycles
  where user_id = p_user_id and cycle_id = p_cycle_id
  for update;

  v_raw_day := (v_today_utc7 - v_cycle.start_date_utc7) + 1;
  v_unlocked_day := least(7, greatest(1, v_raw_day));

  if p_day_index > v_unlocked_day then
    raise exception 'attendance_day_locked_future';
  end if;
  if p_claim_kind = 'daily' and p_day_index <> v_unlocked_day then
    raise exception 'attendance_requires_catchup';
  end if;
  if p_claim_kind = 'catchup' and p_day_index >= v_unlocked_day then
    raise exception 'attendance_catchup_only_past_days';
  end if;
  if p_claim_kind = 'catchup' and (v_unlocked_day - p_day_index) > 6 then
    raise exception 'attendance_catchup_window_expired';
  end if;

  perform 1
  from public.player_attendance_claims
  where user_id = p_user_id and cycle_id = p_cycle_id and day_index = p_day_index;
  if found then
    raise exception 'attendance_already_claimed';
  end if;

  if p_claim_kind = 'catchup' and p_catchup_cost_gold > 0 then
    select * into v_save
    from public.player_saves
    where user_id = p_user_id and character_slot = p_character_slot
    for update;

    if not found then
      raise exception 'attendance_insufficient_gold';
    end if;

    v_current_gold := coalesce(floor((v_save.save_json -> 'player' ->> 'gold')::numeric)::integer, 0);
    if v_current_gold < p_catchup_cost_gold then
      raise exception 'attendance_insufficient_gold';
    end if;

    v_next_gold := v_current_gold - p_catchup_cost_gold;
    v_next_save_json := jsonb_set(v_save.save_json, '{player,gold}', to_jsonb(v_next_gold), true);
    if octet_length(v_next_save_json::text) > 65536 then
      raise exception 'save_too_large';
    end if;

    update public.player_saves
    set save_json = v_next_save_json,
        version = v_save.version + 1,
        updated_at = now()
    where user_id = p_user_id and character_slot = p_character_slot
    returning * into v_updated_save;
  end if;

  if p_deliver_to_mailbox and to_regclass('public.player_mailbox') is not null then
    v_source_ref := p_cycle_id || ':day:' || p_day_index::text;
    execute $sql$
      insert into public.player_mailbox (
        user_id, source_kind, source_ref, title, body, attachments, expires_at
      ) values ($1, 'attendance', $2, $3, $4, $5, $6)
      returning id
    $sql$
    into v_mail_id
    using p_user_id, v_source_ref, p_mail_title, p_mail_body, p_rewards, p_mail_expires_at;
    v_delivered_to_mailbox := true;
  end if;

  insert into public.player_attendance_claims (
    user_id,
    cycle_id,
    day_index,
    claim_kind,
    claimed_date_utc7,
    gold_spent,
    rewards,
    mail_id,
    idempotency_key
  ) values (
    p_user_id,
    p_cycle_id,
    p_day_index,
    p_claim_kind,
    v_today_utc7,
    p_catchup_cost_gold,
    p_rewards,
    v_mail_id,
    p_idempotency_key
  )
  returning * into v_claim;

  update public.player_attendance_cycles
  set updated_at = now()
  where user_id = p_user_id and cycle_id = p_cycle_id;

  v_response := jsonb_build_object(
    'cycleId', p_cycle_id,
    'startDateUtc7', v_cycle.start_date_utc7::text,
    'serverDateUtc7', v_today_utc7::text,
    'unlockedDayIndex', v_unlocked_day,
    'deliveredToMailbox', v_delivered_to_mailbox,
    'idempotentReplay', false,
    'mailId', v_mail_id,
    'claim', jsonb_build_object(
      'id', v_claim.id,
      'dayIndex', v_claim.day_index,
      'claimKind', v_claim.claim_kind,
      'claimedDateUtc7', v_claim.claimed_date_utc7::text,
      'goldSpent', v_claim.gold_spent,
      'rewards', v_claim.rewards,
      'mailId', v_claim.mail_id,
      'createdAt', v_claim.created_at
    )
  );

  if v_updated_save.user_id is not null then
    v_response := v_response || jsonb_build_object(
      'saveJson', v_updated_save.save_json,
      'saveVersion', v_updated_save.version,
      'saveUpdatedAt', v_updated_save.updated_at
    );
  end if;

  insert into public.attendance_idempotency_keys (
    user_id, idempotency_key, request_hash, response
  ) values (
    p_user_id, p_idempotency_key, p_request_hash, v_response
  );

  return v_response;
end;
$$;

create or replace function public.cleanup_expired_attendance_idempotency_keys()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  removed_count integer;
begin
  delete from public.attendance_idempotency_keys
  where created_at < now() - interval '30 days';
  get diagnostics removed_count = row_count;
  return removed_count;
end;
$$;

revoke all on function public.get_or_init_attendance_status(uuid, text)
  from public, anon, authenticated;
grant execute on function public.get_or_init_attendance_status(uuid, text)
  to service_role;

revoke all on function public.claim_attendance_day_atomic(
  uuid, text, smallint, text, integer, jsonb, text, text, timestamptz, uuid, text, smallint, boolean
) from public, anon, authenticated;
grant execute on function public.claim_attendance_day_atomic(
  uuid, text, smallint, text, integer, jsonb, text, text, timestamptz, uuid, text, smallint, boolean
) to service_role;

revoke all on function public.cleanup_expired_attendance_idempotency_keys()
  from public, anon, authenticated;
grant execute on function public.cleanup_expired_attendance_idempotency_keys()
  to service_role;
