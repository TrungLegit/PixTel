-- Phase 3 Items 7 & 8: Guild Vault, Guild Vault Logs, Guild Missions & Atomic RPCs

alter table public.guilds
  add column if not exists gold_treasury bigint not null default 0 check (gold_treasury between 0 and 1000000000);

alter table public.guilds
  add column if not exists vault_capacity smallint not null default 40 check (vault_capacity between 40 and 80);

alter table public.guilds
  add column if not exists weekly_contribution bigint not null default 0 check (weekly_contribution >= 0);

alter table public.guild_members
  add column if not exists contribution_xp bigint not null default 0 check (contribution_xp >= 0);

alter table public.guild_members
  add column if not exists contribution_gold bigint not null default 0 check (contribution_gold >= 0);

alter table public.guild_members
  add column if not exists daily_withdraw_count integer not null default 0 check (daily_withdraw_count >= 0);

alter table public.guild_members
  add column if not exists daily_withdraw_gold bigint not null default 0 check (daily_withdraw_gold >= 0);

alter table public.guild_members
  add column if not exists withdraw_reset_date date not null default ((now() at time zone 'Asia/Ho_Chi_Minh')::date);

create table public.guild_vault_items (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  item_uid text not null check (char_length(item_uid) between 1 and 100),
  def_id text not null check (char_length(def_id) between 1 and 96),
  qty integer not null default 1 check (qty between 1 and 9999),
  enhance_level smallint not null default 0 check (enhance_level between 0 and 10),
  item_json jsonb not null,
  deposited_by uuid references public.profiles (id) on delete set null,
  deposited_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (guild_id, item_uid),
  constraint guild_vault_items_json_object check (jsonb_typeof(item_json) = 'object')
);

create index guild_vault_items_guild_idx
  on public.guild_vault_items (guild_id, deposited_at asc);

create index guild_vault_items_guild_def_idx
  on public.guild_vault_items (guild_id, def_id);

create table public.guild_vault_logs (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_name text not null default '',
  action text not null check (action in ('deposit_item', 'withdraw_item', 'deposit_gold', 'withdraw_gold')),
  item_uid text,
  item_def_id text,
  qty integer check (qty is null or qty between 1 and 9999),
  gold_amount bigint check (gold_amount is null or gold_amount between 1 and 1000000000),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index guild_vault_logs_guild_created_idx
  on public.guild_vault_logs (guild_id, created_at desc);

create table public.guild_missions (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  period_type text not null check (period_type in ('daily', 'weekly')),
  period_key text not null check (char_length(period_key) between 7 and 16),
  mission_def_id text not null check (char_length(mission_def_id) between 1 and 64),
  mission_kind text not null check (mission_kind in ('kill_enemies', 'defeat_boss', 'mine_resources', 'guild_contribute')),
  progress integer not null default 0 check (progress >= 0),
  target integer not null check (target > 0),
  reward_guild_xp integer not null default 0 check (reward_guild_xp >= 0),
  reward_guild_gold bigint not null default 0 check (reward_guild_gold >= 0),
  completed_at timestamptz,
  claimed_at timestamptz,
  claimed_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (guild_id, period_type, period_key, mission_def_id)
);

create index guild_missions_lookup_idx
  on public.guild_missions (guild_id, period_type, period_key);

create table public.guild_vault_idempotency (
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  operation text not null,
  request_hash text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, idempotency_key)
);

create index guild_vault_idempotency_created_idx
  on public.guild_vault_idempotency (created_at);

alter table public.guild_vault_items enable row level security;
alter table public.guild_vault_logs enable row level security;
alter table public.guild_missions enable row level security;
alter table public.guild_vault_idempotency enable row level security;

revoke all on public.guild_vault_items, public.guild_vault_logs, public.guild_missions, public.guild_vault_idempotency
  from public, anon, authenticated;

grant select, insert, update, delete on public.guild_vault_items, public.guild_vault_logs, public.guild_missions, public.guild_vault_idempotency
  to service_role;

create or replace function public.is_guild_vault_def_tradable(p_def_id text)
returns boolean
language sql
immutable
as $$
  select
    p_def_id is not null
    and char_length(p_def_id) > 0
    and p_def_id not like 'hid\_%' escape '\'
    and p_def_id not like 'exo\_%' escape '\'
    and p_def_id not like 'key\_season\_%' escape '\'
    and p_def_id not like 'sea\_%' escape '\'
    and p_def_id not in (
      'b1_wpn_chrono_disruptor',
      'b1_arm_crimson_ward',
      'wp_starfall_blade',
      'hm_eclipse_crown',
      'ar_aegis_mantle'
    );
$$;

create or replace function public.guild_vault_transfer_atomic(
  p_guild_id uuid,
  p_user_id uuid,
  p_character_slot smallint,
  p_action text,
  p_idempotency_key uuid,
  p_request_hash text,
  p_item_uid text default null,
  p_item_def_id text default null,
  p_qty integer default 1,
  p_is_stackable boolean default false,
  p_is_tradable boolean default true,
  p_gold_amount bigint default 0,
  p_actor_name text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prior public.guild_vault_idempotency%rowtype;
  v_guild public.guilds%rowtype;
  v_member public.guild_members%rowtype;
  v_save public.player_saves%rowtype;
  v_today date;
  v_max_items integer;
  v_max_gold bigint;
  v_vault_cap integer;
  v_bag jsonb;
  v_bag_cap integer;
  v_next_bag jsonb := '[]'::jsonb;
  v_next_save jsonb;
  v_save_version integer;
  v_save_updated_at timestamptz;
  v_player_gold bigint;
  v_next_treasury bigint;
  v_vault_count integer;
  v_vault_row public.guild_vault_items%rowtype;
  v_merge_row public.guild_vault_items%rowtype;
  v_found_idx integer := -1;
  v_merge_idx integer := -1;
  v_elem jsonb;
  v_elem_qty integer;
  v_def_id text;
  v_target_uid text;
  v_idx integer;
  v_len integer;
  v_uid_taken boolean;
  v_log_id uuid;
  v_actor_name text;
  v_response jsonb;
begin
  if p_character_slot not between 1 and 3 then
    raise exception 'vault_invalid_slot';
  end if;
  if p_action not in ('deposit_item', 'withdraw_item', 'deposit_gold', 'withdraw_gold') then
    raise exception 'vault_invalid_action';
  end if;

  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into v_prior
    from public.guild_vault_idempotency
    where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    if v_prior.operation <> p_action or v_prior.request_hash <> p_request_hash then
      raise exception 'idempotency_key_reused';
    end if;
    return v_prior.response || '{"replayed": true}'::jsonb;
  end if;

  select * into v_guild
    from public.guilds
    where id = p_guild_id
    for update;
  if not found then
    raise exception 'guild_not_found';
  end if;

  select * into v_member
    from public.guild_members
    where guild_id = p_guild_id and user_id = p_user_id
    for update;
  if not found then
    raise exception 'not_guild_member';
  end if;

  select * into v_save
    from public.player_saves
    where user_id = p_user_id and character_slot = p_character_slot
    for update;
  if not found then
    raise exception 'save_not_found';
  end if;

  v_member.daily_withdraw_count := coalesce(v_member.daily_withdraw_count, 0);
  v_member.daily_withdraw_gold := coalesce(v_member.daily_withdraw_gold, 0);

  v_today := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  if v_member.withdraw_reset_date is null or v_member.withdraw_reset_date < v_today then
    v_member.daily_withdraw_count := 0;
    v_member.daily_withdraw_gold := 0;
    v_member.withdraw_reset_date := v_today;
    update public.guild_members
      set daily_withdraw_count = 0,
          daily_withdraw_gold = 0,
          withdraw_reset_date = v_today
      where guild_id = p_guild_id and user_id = p_user_id;
  end if;

  case v_member.role
    when 'leader' then v_max_items := 50; v_max_gold := 100000000;
    when 'officer' then v_max_items := 10; v_max_gold := 50000;
    when 'veteran' then v_max_items := 3; v_max_gold := 10000;
    else v_max_items := 0; v_max_gold := 0;
  end case;

  v_actor_name := coalesce(nullif(trim(p_actor_name), ''), '');
  if v_actor_name = '' then
    select coalesce(username, '') into v_actor_name from public.profiles where id = p_user_id;
  end if;

  v_next_save := v_save.save_json;
  v_next_treasury := coalesce(v_guild.gold_treasury, 0);
  v_vault_cap := least(80, greatest(40, coalesce(v_guild.vault_capacity, 40)));
  v_bag_cap := least(80, greatest(40, coalesce((v_save.save_json ->> 'bagCapacity')::integer, 40)));
  v_bag := case
    when jsonb_typeof(v_save.save_json -> 'bag') = 'array' then v_save.save_json -> 'bag'
    else '[]'::jsonb
  end;

  if p_action in ('deposit_item', 'withdraw_item') then
    if p_item_uid is null or char_length(p_item_uid) = 0 then
      raise exception 'vault_invalid_item_uid';
    end if;
    if p_qty is null or p_qty < 1 or p_qty > 9999 then
      raise exception 'vault_invalid_qty';
    end if;
    if not p_is_stackable and p_qty <> 1 then
      raise exception 'vault_invalid_equipment_qty';
    end if;
    if not p_is_tradable then
      raise exception 'item_not_tradable';
    end if;
  else
    if p_gold_amount is null or p_gold_amount < 1 or p_gold_amount > 1000000000 then
      raise exception 'vault_invalid_gold';
    end if;
  end if;

  if p_action = 'deposit_gold' then
    v_player_gold := coalesce((v_save.save_json -> 'player' ->> 'gold')::bigint, 0);
    if v_player_gold < p_gold_amount then
      raise exception 'insufficient_player_gold';
    end if;
    if v_next_treasury + p_gold_amount > 1000000000 then
      raise exception 'guild_treasury_full';
    end if;

    v_next_treasury := v_next_treasury + p_gold_amount;
    v_next_save := jsonb_set(v_next_save, '{player,gold}', to_jsonb(v_player_gold - p_gold_amount), true);

    update public.guilds
      set gold_treasury = v_next_treasury,
          weekly_contribution = coalesce(weekly_contribution, 0) + p_gold_amount,
          updated_at = now()
      where id = p_guild_id;

    update public.guild_members
      set contribution_gold = coalesce(contribution_gold, 0) + p_gold_amount
      where guild_id = p_guild_id and user_id = p_user_id;

  elsif p_action = 'withdraw_gold' then
    if v_max_gold <= 0 or v_member.daily_withdraw_gold + p_gold_amount > v_max_gold then
      raise exception 'daily_gold_limit_exceeded';
    end if;
    if v_next_treasury < p_gold_amount then
      raise exception 'insufficient_guild_gold';
    end if;
    v_player_gold := coalesce((v_save.save_json -> 'player' ->> 'gold')::bigint, 0);
    if v_player_gold + p_gold_amount > 1000000000 then
      raise exception 'player_gold_limit_exceeded';
    end if;

    v_next_treasury := v_next_treasury - p_gold_amount;
    v_next_save := jsonb_set(v_next_save, '{player,gold}', to_jsonb(v_player_gold + p_gold_amount), true);
    v_member.daily_withdraw_gold := v_member.daily_withdraw_gold + p_gold_amount;

    update public.guilds
      set gold_treasury = v_next_treasury,
          updated_at = now()
      where id = p_guild_id;

    update public.guild_members
      set daily_withdraw_gold = v_member.daily_withdraw_gold,
          withdraw_reset_date = v_today
      where guild_id = p_guild_id and user_id = p_user_id;

  elsif p_action = 'deposit_item' then
    v_len := jsonb_array_length(v_bag);
    for v_idx in 0 .. (v_len - 1) loop
      v_elem := v_bag -> v_idx;
      if v_elem ->> 'uid' = p_item_uid then
        v_found_idx := v_idx;
        exit;
      end if;
    end loop;

    if v_found_idx < 0 then
      raise exception 'bag_item_not_found';
    end if;

    v_elem := v_bag -> v_found_idx;
    v_def_id := v_elem ->> 'defId';
    if p_item_def_id is not null and p_item_def_id <> '' and v_def_id <> p_item_def_id then
      raise exception 'bag_item_mismatch';
    end if;
    if not public.is_guild_vault_def_tradable(v_def_id) then
      raise exception 'item_not_tradable';
    end if;

    v_elem_qty := coalesce((v_elem ->> 'qty')::integer, 1);
    if v_elem_qty < p_qty then
      raise exception 'insufficient_item_quantity';
    end if;

    for v_idx in 0 .. (v_len - 1) loop
      if v_idx = v_found_idx then
        if v_elem_qty > p_qty then
          v_next_bag := v_next_bag || jsonb_build_array(jsonb_set(v_elem, '{qty}', to_jsonb(v_elem_qty - p_qty), true));
        end if;
      else
        v_next_bag := v_next_bag || jsonb_build_array(v_bag -> v_idx);
      end if;
    end loop;
    v_next_save := jsonb_set(v_next_save, '{bag}', v_next_bag, true);

    perform 1 from public.guild_vault_items where guild_id = p_guild_id for update;

    if p_is_stackable then
      select * into v_merge_row
        from public.guild_vault_items
        where guild_id = p_guild_id and def_id = v_def_id and qty + p_qty <= 9999
        order by deposited_at asc
        limit 1
        for update;
    end if;

    if p_is_stackable and v_merge_row.id is not null then
      update public.guild_vault_items
        set qty = v_merge_row.qty + p_qty,
            item_json = jsonb_set(v_merge_row.item_json, '{qty}', to_jsonb(v_merge_row.qty + p_qty), true),
            updated_at = now()
        where id = v_merge_row.id;
      v_target_uid := v_merge_row.item_uid;
    else
      select count(*) into v_vault_count
        from public.guild_vault_items
        where guild_id = p_guild_id;
      if v_vault_count >= v_vault_cap then
        raise exception 'vault_full';
      end if;

      v_target_uid := p_item_uid;
      if exists (select 1 from public.guild_vault_items where guild_id = p_guild_id and item_uid = v_target_uid) then
        v_target_uid := 'gv_' || replace(gen_random_uuid()::text, '-', '');
      end if;

      insert into public.guild_vault_items (
        guild_id, item_uid, def_id, qty, enhance_level, item_json, deposited_by
      ) values (
        p_guild_id,
        v_target_uid,
        v_def_id,
        p_qty,
        least(10, greatest(0, coalesce((v_elem ->> 'enhanceLevel')::integer, 0))),
        jsonb_set(jsonb_set(v_elem, '{uid}', to_jsonb(v_target_uid), true), '{qty}', to_jsonb(p_qty), true),
        p_user_id
      );
    end if;

  elsif p_action = 'withdraw_item' then
    if v_max_items <= 0 or v_member.daily_withdraw_count + 1 > v_max_items then
      raise exception 'daily_item_limit_exceeded';
    end if;

    select * into v_vault_row
      from public.guild_vault_items
      where guild_id = p_guild_id and item_uid = p_item_uid
      for update;
    if not found then
      raise exception 'vault_item_not_found';
    end if;

    v_def_id := v_vault_row.def_id;
    if not public.is_guild_vault_def_tradable(v_def_id) then
      raise exception 'item_not_tradable';
    end if;
    if v_vault_row.qty < p_qty then
      raise exception 'insufficient_vault_item_quantity';
    end if;

    v_len := jsonb_array_length(v_bag);
    if p_is_stackable then
      for v_idx in 0 .. (v_len - 1) loop
        v_elem := v_bag -> v_idx;
        if v_elem ->> 'defId' = v_def_id and coalesce((v_elem ->> 'qty')::integer, 1) + p_qty <= 9999 then
          v_merge_idx := v_idx;
          exit;
        end if;
      end loop;
    end if;

    if v_merge_idx >= 0 then
      for v_idx in 0 .. (v_len - 1) loop
        v_elem := v_bag -> v_idx;
        if v_idx = v_merge_idx then
          v_elem_qty := coalesce((v_elem ->> 'qty')::integer, 1);
          v_next_bag := v_next_bag || jsonb_build_array(jsonb_set(v_elem, '{qty}', to_jsonb(v_elem_qty + p_qty), true));
        else
          v_next_bag := v_next_bag || jsonb_build_array(v_elem);
        end if;
      end loop;
      v_target_uid := (v_bag -> v_merge_idx) ->> 'uid';
    else
      if v_len >= v_bag_cap then
        raise exception 'bag_full';
      end if;

      v_target_uid := v_vault_row.item_uid;
      select exists (
        select 1 from jsonb_array_elements(v_bag) as e where e ->> 'uid' = v_target_uid
      ) or exists (
        select 1 from jsonb_array_elements(coalesce(v_save.save_json -> 'stash', '[]'::jsonb)) as s where s ->> 'uid' = v_target_uid
      ) or exists (
        select 1 from jsonb_each(coalesce(v_save.save_json -> 'equipment', '{}'::jsonb)) as eq where eq.value ->> 'uid' = v_target_uid
      ) into v_uid_taken;

      if v_uid_taken then
        v_target_uid := 'gv_' || replace(gen_random_uuid()::text, '-', '');
      end if;

      v_next_bag := v_bag || jsonb_build_array(
        jsonb_set(jsonb_set(v_vault_row.item_json, '{uid}', to_jsonb(v_target_uid), true), '{qty}', to_jsonb(p_qty), true)
      );
    end if;

    v_next_save := jsonb_set(v_next_save, '{bag}', v_next_bag, true);

    if v_vault_row.qty = p_qty then
      delete from public.guild_vault_items where id = v_vault_row.id;
    else
      update public.guild_vault_items
        set qty = v_vault_row.qty - p_qty,
            item_json = jsonb_set(v_vault_row.item_json, '{qty}', to_jsonb(v_vault_row.qty - p_qty), true),
            updated_at = now()
        where id = v_vault_row.id;
    end if;

    v_member.daily_withdraw_count := v_member.daily_withdraw_count + 1;
    update public.guild_members
      set daily_withdraw_count = v_member.daily_withdraw_count,
          withdraw_reset_date = v_today
      where guild_id = p_guild_id and user_id = p_user_id;
  end if;

  if octet_length(v_next_save::text) > 65536 then
    raise exception 'save_too_large';
  end if;

  update public.player_saves
    set save_json = v_next_save,
        version = v_save.version + 1,
        updated_at = now()
    where user_id = p_user_id and character_slot = p_character_slot
    returning version, updated_at into v_save_version, v_save_updated_at;

  insert into public.guild_vault_logs (
    guild_id, actor_id, actor_name, action, item_uid, item_def_id, qty, gold_amount
  ) values (
    p_guild_id,
    p_user_id,
    v_actor_name,
    p_action,
    case when p_action in ('deposit_item', 'withdraw_item') then v_target_uid else null end,
    case when p_action in ('deposit_item', 'withdraw_item') then v_def_id else null end,
    case when p_action in ('deposit_item', 'withdraw_item') then p_qty else null end,
    case when p_action in ('deposit_gold', 'withdraw_gold') then p_gold_amount else null end
  )
  returning id into v_log_id;

  v_response := jsonb_build_object(
    'action', p_action,
    'guildId', p_guild_id,
    'version', v_save_version,
    'updatedAt', v_save_updated_at,
    'save_json', v_next_save,
    'goldTreasury', v_next_treasury,
    'dailyWithdrawCount', v_member.daily_withdraw_count,
    'dailyWithdrawGold', v_member.daily_withdraw_gold,
    'withdrawResetDate', v_today,
    'logId', v_log_id,
    'itemUid', case when p_action in ('deposit_item', 'withdraw_item') then v_target_uid else null end,
    'itemDefId', case when p_action in ('deposit_item', 'withdraw_item') then v_def_id else null end,
    'qty', case when p_action in ('deposit_item', 'withdraw_item') then p_qty else null end,
    'goldAmount', case when p_action in ('deposit_gold', 'withdraw_gold') then p_gold_amount else null end,
    'replayed', false
  );

  insert into public.guild_vault_idempotency (
    user_id, idempotency_key, operation, request_hash, response
  ) values (
    p_user_id, p_idempotency_key, p_action, p_request_hash, v_response
  );

  return v_response;
end;
$$;

create or replace function public.claim_guild_mission_atomic(
  p_guild_id uuid,
  p_user_id uuid,
  p_period_type text,
  p_period_key text,
  p_mission_def_id text,
  p_idempotency_key uuid,
  p_request_hash text,
  p_reward_member_contribution integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prior public.guild_vault_idempotency%rowtype;
  v_guild public.guilds%rowtype;
  v_member public.guild_members%rowtype;
  v_mission public.guild_missions%rowtype;
  v_next_xp bigint;
  v_next_gold bigint;
  v_claimed_at timestamptz := now();
  v_response jsonb;
begin
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into v_prior
    from public.guild_vault_idempotency
    where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    if v_prior.operation <> 'claim_mission' or v_prior.request_hash <> p_request_hash then
      raise exception 'idempotency_key_reused';
    end if;
    return v_prior.response || '{"replayed": true}'::jsonb;
  end if;

  select * into v_guild from public.guilds where id = p_guild_id for update;
  if not found then
    raise exception 'guild_not_found';
  end if;

  select * into v_member
    from public.guild_members
    where guild_id = p_guild_id and user_id = p_user_id
    for update;
  if not found then
    raise exception 'not_guild_member';
  end if;

  select * into v_mission
    from public.guild_missions
    where guild_id = p_guild_id
      and period_type = p_period_type
      and period_key = p_period_key
      and mission_def_id = p_mission_def_id
    for update;
  if not found then
    raise exception 'mission_not_found';
  end if;

  if v_mission.progress < v_mission.target then
    raise exception 'mission_not_completed';
  end if;
  if v_mission.claimed_at is not null then
    raise exception 'mission_already_claimed';
  end if;

  update public.guild_missions
    set claimed_at = v_claimed_at,
        claimed_by = p_user_id,
        updated_at = v_claimed_at
    where id = v_mission.id;

  v_next_xp := coalesce(v_guild.xp, 0) + v_mission.reward_guild_xp;
  v_next_gold := least(1000000000, coalesce(v_guild.gold_treasury, 0) + v_mission.reward_guild_gold);

  update public.guilds
    set xp = v_next_xp,
        gold_treasury = v_next_gold,
        weekly_contribution = coalesce(weekly_contribution, 0) + greatest(0, p_reward_member_contribution),
        updated_at = v_claimed_at
    where id = p_guild_id;

  update public.guild_members
    set contribution_xp = coalesce(contribution_xp, 0) + greatest(0, p_reward_member_contribution)
    where guild_id = p_guild_id and user_id = p_user_id;

  v_response := jsonb_build_object(
    'guildId', p_guild_id,
    'missionDefId', p_mission_def_id,
    'periodType', p_period_type,
    'periodKey', p_period_key,
    'rewardGuildXp', v_mission.reward_guild_xp,
    'rewardGuildGold', v_mission.reward_guild_gold,
    'rewardMemberContribution', greatest(0, p_reward_member_contribution),
    'guildXp', v_next_xp,
    'guildGoldTreasury', v_next_gold,
    'claimedAt', v_claimed_at,
    'claimedBy', p_user_id,
    'replayed', false
  );

  insert into public.guild_vault_idempotency (
    user_id, idempotency_key, operation, request_hash, response
  ) values (
    p_user_id, p_idempotency_key, 'claim_mission', p_request_hash, v_response
  );

  return v_response;
end;
$$;

create or replace function public.cleanup_expired_guild_vault_idempotency()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  removed_count integer;
begin
  delete from public.guild_vault_idempotency
    where created_at < now() - interval '30 days';
  get diagnostics removed_count = row_count;
  return removed_count;
end;
$$;

revoke all on function public.is_guild_vault_def_tradable(text) from public, anon, authenticated;
grant execute on function public.is_guild_vault_def_tradable(text) to service_role;

revoke all on function public.guild_vault_transfer_atomic(uuid, uuid, smallint, text, uuid, text, text, text, integer, boolean, boolean, bigint, text)
  from public, anon, authenticated;
grant execute on function public.guild_vault_transfer_atomic(uuid, uuid, smallint, text, uuid, text, text, text, integer, boolean, boolean, bigint, text)
  to service_role;

revoke all on function public.claim_guild_mission_atomic(uuid, uuid, text, text, text, uuid, text, integer)
  from public, anon, authenticated;
grant execute on function public.claim_guild_mission_atomic(uuid, uuid, text, text, text, uuid, text, integer)
  to service_role;

revoke all on function public.cleanup_expired_guild_vault_idempotency()
  from public, anon, authenticated;
grant execute on function public.cleanup_expired_guild_vault_idempotency()
  to service_role;
