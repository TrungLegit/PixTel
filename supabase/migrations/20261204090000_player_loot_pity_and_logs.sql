create table public.player_loot_state (
  user_id uuid not null references public.profiles (id) on delete cascade,
  character_slot smallint not null default 1 check (character_slot between 1 and 3),
  pity_counters jsonb not null default '{}'::jsonb,
  total_rolls bigint not null default 0 check (total_rolls >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, character_slot),
  constraint player_loot_state_pity_object check (jsonb_typeof(pity_counters) = 'object')
);

create table public.loot_roll_idempotency (
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  request_hash text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, idempotency_key)
);

create index loot_roll_idempotency_created_at_idx
  on public.loot_roll_idempotency (created_at);

create table public.loot_roll_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  map_id text not null,
  source_kind text not null check (source_kind in ('enemy', 'boss', 'chest', 'mine')),
  source_id text not null,
  drops jsonb not null,
  luck real not null default 0 check (luck >= 0 and luck <= 1),
  created_at timestamptz not null default now()
);

create index loot_roll_logs_user_created_idx
  on public.loot_roll_logs (user_id, created_at desc);

alter table public.player_loot_state enable row level security;
alter table public.loot_roll_idempotency enable row level security;
alter table public.loot_roll_logs enable row level security;

revoke all on public.player_loot_state, public.loot_roll_idempotency, public.loot_roll_logs
  from anon, authenticated;

create policy "Players can read their own loot pity state"
  on public.player_loot_state for select
  to authenticated
  using (auth.uid() = user_id);

grant select on public.player_loot_state to authenticated;
grant select, insert, update, delete on public.player_loot_state, public.loot_roll_idempotency, public.loot_roll_logs
  to service_role;

create or replace function public.commit_player_loot_roll(
  p_user_id uuid,
  p_character_slot smallint,
  p_idempotency_key uuid,
  p_request_hash text,
  p_map_id text,
  p_source_kind text,
  p_source_id text,
  p_next_pity_counters jsonb,
  p_drops jsonb,
  p_gold_bonus integer,
  p_luck real
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  prior_request public.loot_roll_idempotency%rowtype;
  state_row public.player_loot_state%rowtype;
  roll_uuid uuid;
  response_json jsonb;
begin
  if p_character_slot not between 1 and 3 then
    raise exception 'loot_invalid_slot';
  end if;
  if p_source_kind not in ('enemy', 'boss', 'chest', 'mine') then
    raise exception 'loot_invalid_source_kind';
  end if;
  if p_gold_bonus < 0 or p_luck < 0 or p_luck > 1 then
    raise exception 'loot_invalid_params';
  end if;
  if jsonb_typeof(p_next_pity_counters) <> 'object' or jsonb_typeof(p_drops) <> 'array' then
    raise exception 'loot_invalid_payload';
  end if;

  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into prior_request
    from public.loot_roll_idempotency
    where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    if prior_request.request_hash <> p_request_hash then
      raise exception 'idempotency_key_reused';
    end if;
    return prior_request.response;
  end if;

  insert into public.player_loot_state (user_id, character_slot, pity_counters, total_rolls, updated_at)
    values (p_user_id, p_character_slot, p_next_pity_counters, 1, now())
    on conflict (user_id, character_slot) do update
      set pity_counters = excluded.pity_counters,
          total_rolls = public.player_loot_state.total_rolls + 1,
          updated_at = now()
    returning * into state_row;

  insert into public.loot_roll_logs (user_id, map_id, source_kind, source_id, drops, luck)
    values (p_user_id, p_map_id, p_source_kind, p_source_id, p_drops, p_luck)
    returning id into roll_uuid;

  response_json := jsonb_build_object(
    'rollId', roll_uuid,
    'mapId', p_map_id,
    'sourceKind', p_source_kind,
    'sourceId', p_source_id,
    'drops', p_drops,
    'goldBonus', p_gold_bonus,
    'pityCounters', state_row.pity_counters,
    'totalRolls', state_row.total_rolls,
    'updatedAt', state_row.updated_at,
    'serverAuthoritative', true
  );

  insert into public.loot_roll_idempotency (
    user_id, idempotency_key, request_hash, response
  ) values (p_user_id, p_idempotency_key, p_request_hash, response_json);

  return response_json;
end;
$$;

create or replace function public.cleanup_expired_loot_idempotency_keys()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  removed_count integer;
begin
  delete from public.loot_roll_idempotency
    where created_at < now() - interval '30 days';
  get diagnostics removed_count = row_count;
  return removed_count;
end;
$$;

revoke all on function public.commit_player_loot_roll(uuid, smallint, uuid, text, text, text, text, jsonb, jsonb, integer, real)
  from public, anon, authenticated;
grant execute on function public.commit_player_loot_roll(uuid, smallint, uuid, text, text, text, text, jsonb, jsonb, integer, real)
  to service_role;

revoke all on function public.cleanup_expired_loot_idempotency_keys()
  from public, anon, authenticated;
grant execute on function public.cleanup_expired_loot_idempotency_keys()
  to service_role;
