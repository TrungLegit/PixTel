create table public.guilds (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tag text not null,
  emblem jsonb not null default '{"icon":"prism","primaryColor":"#38bdf8","secondaryColor":"#fbbf24"}'::jsonb,
  leader_id uuid not null references public.profiles (id) on delete restrict,
  level smallint not null default 1 check (level between 1 and 20),
  xp bigint not null default 0 check (xp >= 0),
  gold_treasury bigint not null default 0 check (gold_treasury between 0 and 1000000000),
  vault_capacity smallint not null default 40 check (vault_capacity between 40 and 80),
  join_mode text not null default 'approval' check (join_mode in ('open', 'approval', 'invite_only')),
  min_level smallint not null default 1 check (min_level between 1 and 100),
  motd text not null default '' check (char_length(motd) <= 200),
  weekly_contribution bigint not null default 0 check (weekly_contribution >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint guilds_name_format check (
    char_length(btrim(name)) between 3 and 24
    and name !~ '[[:cntrl:]<>]'
  ),
  constraint guilds_tag_format check (tag ~ '^[A-Z0-9]{2,5}$'),
  constraint guilds_emblem_object check (jsonb_typeof(emblem) = 'object')
);

create unique index guilds_name_lower_unique on public.guilds (lower(name));
create unique index guilds_tag_lower_unique on public.guilds (lower(tag));
create index guilds_rankings_idx on public.guilds (level desc, xp desc, weekly_contribution desc, created_at asc);

create table public.guild_members (
  guild_id uuid not null references public.guilds (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade unique,
  role text not null default 'member' check (role in ('leader', 'officer', 'veteran', 'member')),
  contribution_xp bigint not null default 0 check (contribution_xp >= 0),
  contribution_gold bigint not null default 0 check (contribution_gold >= 0),
  daily_withdraw_count smallint not null default 0 check (daily_withdraw_count >= 0),
  daily_withdraw_gold bigint not null default 0 check (daily_withdraw_gold >= 0),
  withdraw_reset_date date not null default (now() at time zone 'Asia/Ho_Chi_Minh')::date,
  joined_at timestamptz not null default now(),
  primary key (guild_id, user_id)
);

create index guild_members_guild_role_idx on public.guild_members (guild_id, role, joined_at asc);

create table public.guild_applications (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('invite', 'application')),
  invited_by uuid references public.profiles (id) on delete set null,
  message text not null default '' check (char_length(message) <= 200),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  expires_at timestamptz not null default (now() + interval '7 days'),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index guild_applications_pending_unique
  on public.guild_applications (guild_id, user_id, kind)
  where status = 'pending';

create index guild_applications_user_pending_idx
  on public.guild_applications (user_id, status, expires_at);

create index guild_applications_guild_pending_idx
  on public.guild_applications (guild_id, status, expires_at);

create table public.guild_logs (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  target_user_id uuid references public.profiles (id) on delete set null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index guild_logs_guild_created_idx on public.guild_logs (guild_id, created_at desc);

create table public.guild_idempotency_keys (
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  action text not null,
  request_hash text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, idempotency_key)
);

create index guild_idempotency_keys_created_idx on public.guild_idempotency_keys (created_at);

alter table public.guilds enable row level security;
alter table public.guild_members enable row level security;
alter table public.guild_applications enable row level security;
alter table public.guild_logs enable row level security;
alter table public.guild_idempotency_keys enable row level security;

revoke all on public.guilds, public.guild_members, public.guild_applications, public.guild_logs, public.guild_idempotency_keys
  from public, anon, authenticated;

grant select, insert, update, delete on public.guilds, public.guild_members, public.guild_applications, public.guild_logs, public.guild_idempotency_keys
  to service_role;

create or replace function public.create_guild_atomic(
  p_user_id uuid,
  p_character_slot smallint,
  p_idempotency_key uuid,
  p_request_hash text,
  p_name text,
  p_tag text,
  p_emblem jsonb default '{"icon":"prism","primaryColor":"#38bdf8","secondaryColor":"#fbbf24"}'::jsonb,
  p_join_mode text default 'approval',
  p_min_level smallint default 1,
  p_motd text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text;
  v_tag text;
  v_motd text;
  v_prior public.guild_idempotency_keys%rowtype;
  v_save public.player_saves%rowtype;
  v_saved public.player_saves%rowtype;
  v_player_level integer;
  v_player_gold bigint;
  v_next_save jsonb;
  v_guild public.guilds%rowtype;
  v_member public.guild_members%rowtype;
  v_response jsonb;
begin
  if p_character_slot not between 1 and 3 then
    raise exception 'guild_invalid_slot';
  end if;

  v_name := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  if char_length(v_name) < 3 or char_length(v_name) > 24 or v_name ~ '[[:cntrl:]<>]' then
    raise exception 'guild_name_invalid';
  end if;

  v_tag := upper(btrim(coalesce(p_tag, '')));
  if v_tag !~ '^[A-Z0-9]{2,5}$' then
    raise exception 'guild_tag_invalid';
  end if;

  if p_join_mode not in ('open', 'approval', 'invite_only') then
    raise exception 'guild_join_mode_invalid';
  end if;

  if p_min_level not between 1 and 100 then
    raise exception 'guild_min_level_invalid';
  end if;

  v_motd := btrim(coalesce(p_motd, ''));
  if char_length(v_motd) > 200 then
    raise exception 'guild_motd_invalid';
  end if;

  if p_emblem is null or jsonb_typeof(p_emblem) <> 'object' then
    raise exception 'guild_emblem_invalid';
  end if;

  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into v_prior
    from public.guild_idempotency_keys
    where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    if v_prior.action <> 'create_guild' or v_prior.request_hash <> p_request_hash then
      raise exception 'idempotency_key_reused';
    end if;
    return v_prior.response;
  end if;

  if exists (select 1 from public.guild_members where user_id = p_user_id) then
    raise exception 'already_in_guild';
  end if;

  select * into v_save
    from public.player_saves
    where user_id = p_user_id and character_slot = p_character_slot
    for update;
  if not found then
    raise exception 'player_save_not_found';
  end if;

  v_player_level := coalesce((v_save.save_json -> 'player' ->> 'level')::integer, 1);
  if v_player_level < 5 then
    raise exception 'guild_level_too_low';
  end if;

  v_player_gold := coalesce((v_save.save_json -> 'player' ->> 'gold')::bigint, 0);
  if v_player_gold < 500 then
    raise exception 'insufficient_gold';
  end if;

  if exists (select 1 from public.guilds where lower(name) = lower(v_name)) then
    raise exception 'guild_name_taken';
  end if;

  if exists (select 1 from public.guilds where lower(tag) = lower(v_tag)) then
    raise exception 'guild_tag_taken';
  end if;

  v_next_save := jsonb_set(v_save.save_json, '{player,gold}', to_jsonb(v_player_gold - 500), false);
  if octet_length(v_next_save::text) > 65536 then
    raise exception 'save_too_large';
  end if;

  update public.player_saves
    set save_json = v_next_save,
        version = v_save.version + 1,
        updated_at = now()
    where user_id = p_user_id and character_slot = p_character_slot
    returning * into v_saved;

  begin
    insert into public.guilds (
      name, tag, emblem, leader_id, join_mode, min_level, motd
    ) values (
      v_name, v_tag, p_emblem, p_user_id, p_join_mode, p_min_level, v_motd
    ) returning * into v_guild;
  exception when unique_violation then
    if exists (select 1 from public.guilds where lower(name) = lower(v_name)) then
      raise exception 'guild_name_taken';
    end if;
    if exists (select 1 from public.guilds where lower(tag) = lower(v_tag)) then
      raise exception 'guild_tag_taken';
    end if;
    raise;
  end;

  insert into public.guild_members (guild_id, user_id, role)
    values (v_guild.id, p_user_id, 'leader')
    returning * into v_member;

  update public.guild_applications
    set status = 'cancelled',
        reviewed_by = p_user_id,
        reviewed_at = now()
    where user_id = p_user_id and status = 'pending';

  insert into public.guild_logs (guild_id, actor_id, target_user_id, action, details)
    values (
      v_guild.id,
      p_user_id,
      p_user_id,
      'guild_created',
      jsonb_build_object('name', v_guild.name, 'tag', v_guild.tag, 'costGold', 500)
    );

  v_response := jsonb_build_object(
    'guild', jsonb_build_object(
      'id', v_guild.id,
      'name', v_guild.name,
      'tag', v_guild.tag,
      'emblem', v_guild.emblem,
      'leaderId', v_guild.leader_id,
      'level', v_guild.level,
      'xp', v_guild.xp,
      'goldTreasury', v_guild.gold_treasury,
      'vaultCapacity', v_guild.vault_capacity,
      'joinMode', v_guild.join_mode,
      'minLevel', v_guild.min_level,
      'motd', v_guild.motd,
      'weeklyContribution', v_guild.weekly_contribution,
      'createdAt', v_guild.created_at,
      'updatedAt', v_guild.updated_at
    ),
    'member', jsonb_build_object(
      'guildId', v_member.guild_id,
      'userId', v_member.user_id,
      'role', v_member.role,
      'contributionXp', v_member.contribution_xp,
      'contributionGold', v_member.contribution_gold,
      'joinedAt', v_member.joined_at
    ),
    'saveRecord', jsonb_build_object(
      'save_json', v_saved.save_json,
      'version', v_saved.version,
      'updated_at', v_saved.updated_at
    )
  );

  insert into public.guild_idempotency_keys (
    user_id, idempotency_key, action, request_hash, response
  ) values (
    p_user_id, p_idempotency_key, 'create_guild', p_request_hash, v_response
  );

  return v_response;
end;
$$;

create or replace function public.transfer_guild_leader_atomic(
  p_guild_id uuid,
  p_actor_id uuid,
  p_target_user_id uuid,
  p_idempotency_key uuid,
  p_request_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prior public.guild_idempotency_keys%rowtype;
  v_guild public.guilds%rowtype;
  v_actor public.guild_members%rowtype;
  v_target public.guild_members%rowtype;
  v_response jsonb;
begin
  if p_actor_id = p_target_user_id then
    raise exception 'invalid_target';
  end if;

  perform 1 from public.profiles where id = p_actor_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into v_prior
    from public.guild_idempotency_keys
    where user_id = p_actor_id and idempotency_key = p_idempotency_key;
  if found then
    if v_prior.action <> 'transfer_leader' or v_prior.request_hash <> p_request_hash then
      raise exception 'idempotency_key_reused';
    end if;
    return v_prior.response;
  end if;

  select * into v_guild
    from public.guilds
    where id = p_guild_id
    for update;
  if not found then
    raise exception 'guild_not_found';
  end if;

  perform 1
    from public.guild_members
    where guild_id = p_guild_id and user_id in (p_actor_id, p_target_user_id)
    order by user_id asc
    for update;

  select * into v_actor
    from public.guild_members
    where guild_id = p_guild_id and user_id = p_actor_id;
  if not found or v_actor.role <> 'leader' or v_guild.leader_id <> p_actor_id then
    raise exception 'forbidden';
  end if;

  select * into v_target
    from public.guild_members
    where guild_id = p_guild_id and user_id = p_target_user_id;
  if not found then
    raise exception 'target_not_member';
  end if;

  update public.guild_members
    set role = 'officer'
    where guild_id = p_guild_id and user_id = p_actor_id;

  update public.guild_members
    set role = 'leader'
    where guild_id = p_guild_id and user_id = p_target_user_id;

  update public.guilds
    set leader_id = p_target_user_id,
        updated_at = now()
    where id = p_guild_id
    returning * into v_guild;

  insert into public.guild_logs (guild_id, actor_id, target_user_id, action, details)
    values (
      p_guild_id,
      p_actor_id,
      p_target_user_id,
      'leader_transferred',
      jsonb_build_object('previousLeaderId', p_actor_id, 'newLeaderId', p_target_user_id)
    );

  v_response := jsonb_build_object(
    'guildId', p_guild_id,
    'previousLeaderId', p_actor_id,
    'newLeaderId', p_target_user_id,
    'updatedAt', v_guild.updated_at
  );

  insert into public.guild_idempotency_keys (
    user_id, idempotency_key, action, request_hash, response
  ) values (
    p_actor_id, p_idempotency_key, 'transfer_leader', p_request_hash, v_response
  );

  return v_response;
end;
$$;

create or replace function public.disband_guild_atomic(
  p_guild_id uuid,
  p_actor_id uuid,
  p_idempotency_key uuid,
  p_request_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prior public.guild_idempotency_keys%rowtype;
  v_guild public.guilds%rowtype;
  v_actor public.guild_members%rowtype;
  v_member_ids uuid[];
  v_response jsonb;
begin
  perform 1 from public.profiles where id = p_actor_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into v_prior
    from public.guild_idempotency_keys
    where user_id = p_actor_id and idempotency_key = p_idempotency_key;
  if found then
    if v_prior.action <> 'disband_guild' or v_prior.request_hash <> p_request_hash then
      raise exception 'idempotency_key_reused';
    end if;
    return v_prior.response;
  end if;

  select * into v_guild
    from public.guilds
    where id = p_guild_id
    for update;
  if not found then
    raise exception 'guild_not_found';
  end if;

  select * into v_actor
    from public.guild_members
    where guild_id = p_guild_id and user_id = p_actor_id
    for update;
  if not found or v_actor.role <> 'leader' or v_guild.leader_id <> p_actor_id then
    raise exception 'forbidden';
  end if;

  select coalesce(array_agg(user_id), '{}'::uuid[]) into v_member_ids
    from public.guild_members
    where guild_id = p_guild_id;

  delete from public.guilds where id = p_guild_id;

  v_response := jsonb_build_object(
    'disbanded', true,
    'guildId', p_guild_id,
    'guildName', v_guild.name,
    'guildTag', v_guild.tag,
    'memberUserIds', to_jsonb(v_member_ids)
  );

  insert into public.guild_idempotency_keys (
    user_id, idempotency_key, action, request_hash, response
  ) values (
    p_actor_id, p_idempotency_key, 'disband_guild', p_request_hash, v_response
  );

  return v_response;
end;
$$;

create or replace function public.join_guild_atomic(
  p_guild_id uuid,
  p_user_id uuid,
  p_player_level smallint,
  p_application_id uuid default null,
  p_actor_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_guild public.guilds%rowtype;
  v_app public.guild_applications%rowtype;
  v_member public.guild_members%rowtype;
  v_member_count integer;
  v_max_members integer;
begin
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into v_guild
    from public.guilds
    where id = p_guild_id
    for update;
  if not found then
    raise exception 'guild_not_found';
  end if;

  if exists (select 1 from public.guild_members where user_id = p_user_id) then
    raise exception 'already_in_guild';
  end if;

  if p_player_level < v_guild.min_level then
    raise exception 'player_level_too_low';
  end if;

  select count(*)::integer into v_member_count
    from public.guild_members
    where guild_id = p_guild_id;

  v_max_members := 20 + (v_guild.level - 1) * 2;
  if v_member_count >= v_max_members then
    raise exception 'guild_full';
  end if;

  if p_application_id is not null then
    select * into v_app
      from public.guild_applications
      where id = p_application_id and guild_id = p_guild_id and user_id = p_user_id
      for update;
    if not found then
      raise exception 'application_not_found';
    end if;
    if v_app.status <> 'pending' then
      raise exception 'application_not_pending';
    end if;
    if v_app.expires_at <= now() then
      update public.guild_applications
        set status = 'expired'
        where id = p_application_id;
      raise exception 'application_expired';
    end if;
    update public.guild_applications
      set status = 'accepted',
          reviewed_by = coalesce(p_actor_id, p_user_id),
          reviewed_at = now()
      where id = p_application_id;
  end if;

  insert into public.guild_members (guild_id, user_id, role)
    values (p_guild_id, p_user_id, 'member')
    returning * into v_member;

  update public.guild_applications
    set status = 'cancelled',
        reviewed_by = p_user_id,
        reviewed_at = now()
    where user_id = p_user_id and status = 'pending';

  insert into public.guild_logs (guild_id, actor_id, target_user_id, action, details)
    values (
      p_guild_id,
      coalesce(p_actor_id, p_user_id),
      p_user_id,
      'member_joined',
      jsonb_build_object('viaApplicationId', p_application_id)
    );

  return jsonb_build_object(
    'guildId', v_guild.id,
    'userId', v_member.user_id,
    'role', v_member.role,
    'joinedAt', v_member.joined_at
  );
end;
$$;

create or replace function public.add_guild_contribution_atomic(
  p_guild_id uuid,
  p_user_id uuid default null,
  p_xp_delta bigint default 0,
  p_gold_delta bigint default 0,
  p_reason text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_guild public.guilds%rowtype;
  v_old_level smallint;
  v_new_xp bigint;
  v_new_level smallint;
  v_new_vault_cap smallint;
  v_new_treasury bigint;
  v_req_xp bigint;
  v_lvl integer;
begin
  if p_xp_delta < 0 or p_gold_delta < 0 then
    raise exception 'guild_contribution_invalid';
  end if;

  select * into v_guild
    from public.guilds
    where id = p_guild_id
    for update;
  if not found then
    raise exception 'guild_not_found';
  end if;

  v_old_level := v_guild.level;
  v_new_xp := v_guild.xp + p_xp_delta;
  v_new_level := 1;
  v_req_xp := 0;
  for v_lvl in 1..19 loop
    v_req_xp := v_req_xp + (500 + v_lvl * 500);
    if v_new_xp >= v_req_xp then
      v_new_level := v_lvl + 1;
    else
      exit;
    end if;
  end loop;

  v_new_vault_cap := least(80, 40 + (v_new_level / 5) * 10);
  v_new_treasury := least(1000000000::bigint, v_guild.gold_treasury + p_gold_delta);

  update public.guilds
    set xp = v_new_xp,
        level = v_new_level,
        vault_capacity = v_new_vault_cap,
        gold_treasury = v_new_treasury,
        weekly_contribution = weekly_contribution + p_xp_delta + p_gold_delta,
        updated_at = now()
    where id = p_guild_id
    returning * into v_guild;

  if p_user_id is not null then
    update public.guild_members
      set contribution_xp = contribution_xp + p_xp_delta,
          contribution_gold = contribution_gold + p_gold_delta
      where guild_id = p_guild_id and user_id = p_user_id;
  end if;

  if p_xp_delta > 0 or p_gold_delta > 0 then
    insert into public.guild_logs (guild_id, actor_id, target_user_id, action, details)
      values (
        p_guild_id,
        p_user_id,
        p_user_id,
        'guild_contribution',
        jsonb_build_object(
          'xpDelta', p_xp_delta,
          'goldDelta', p_gold_delta,
          'reason', coalesce(p_reason, ''),
          'previousLevel', v_old_level,
          'newLevel', v_new_level
        )
      );
  end if;

  if v_new_level > v_old_level then
    insert into public.guild_logs (guild_id, actor_id, target_user_id, action, details)
      values (
        p_guild_id,
        p_user_id,
        p_user_id,
        'guild_level_up',
        jsonb_build_object('previousLevel', v_old_level, 'newLevel', v_new_level)
      );
  end if;

  return jsonb_build_object(
    'guild', jsonb_build_object(
      'id', v_guild.id,
      'name', v_guild.name,
      'tag', v_guild.tag,
      'emblem', v_guild.emblem,
      'leaderId', v_guild.leader_id,
      'level', v_guild.level,
      'xp', v_guild.xp,
      'goldTreasury', v_guild.gold_treasury,
      'vaultCapacity', v_guild.vault_capacity,
      'joinMode', v_guild.join_mode,
      'minLevel', v_guild.min_level,
      'motd', v_guild.motd,
      'weeklyContribution', v_guild.weekly_contribution,
      'createdAt', v_guild.created_at,
      'updatedAt', v_guild.updated_at
    ),
    'previousLevel', v_old_level,
    'newLevel', v_new_level,
    'leveledUp', (v_new_level > v_old_level)
  );
end;
$$;

create or replace function public.cleanup_expired_guild_idempotency_keys()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  removed_count integer;
begin
  delete from public.guild_idempotency_keys
    where created_at < now() - interval '30 days';
  get diagnostics removed_count = row_count;
  return removed_count;
end;
$$;

revoke all on function public.create_guild_atomic(uuid, smallint, uuid, text, text, text, jsonb, text, smallint, text)
  from public, anon, authenticated;
grant execute on function public.create_guild_atomic(uuid, smallint, uuid, text, text, text, jsonb, text, smallint, text)
  to service_role;

revoke all on function public.transfer_guild_leader_atomic(uuid, uuid, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.transfer_guild_leader_atomic(uuid, uuid, uuid, uuid, text)
  to service_role;

revoke all on function public.disband_guild_atomic(uuid, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.disband_guild_atomic(uuid, uuid, uuid, text)
  to service_role;

revoke all on function public.join_guild_atomic(uuid, uuid, smallint, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.join_guild_atomic(uuid, uuid, smallint, uuid, uuid)
  to service_role;

revoke all on function public.add_guild_contribution_atomic(uuid, uuid, bigint, bigint, text)
  from public, anon, authenticated;
grant execute on function public.add_guild_contribution_atomic(uuid, uuid, bigint, bigint, text)
  to service_role;

revoke all on function public.cleanup_expired_guild_idempotency_keys()
  from public, anon, authenticated;
grant execute on function public.cleanup_expired_guild_idempotency_keys()
  to service_role;
