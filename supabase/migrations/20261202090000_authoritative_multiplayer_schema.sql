-- Normalized Server-Authoritative Multiplayer Schema for PixTel
-- Tables: player_profiles, player_inventories, player_progress, social_relations, player_reports

create table public.player_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  active_class text not null default 'prism_knight'
    check (active_class in ('prism_knight', 'chroma_mage', 'bit_rogue', 'pixel_tinker')),
  level integer not null default 1 check (level between 1 and 100),
  xp double precision not null default 0 check (xp >= 0),
  xp_next double precision not null default 100 check (xp_next > 0),
  gold bigint not null default 0 check (gold >= 0),
  hp integer not null default 120 check (hp >= 0),
  stat_points integer not null default 0 check (stat_points >= 0),
  allocated_stats jsonb not null default '{"str":0,"vit":0,"agi":0,"crt":0}'::jsonb,
  respawn_waypoint_id text not null default 'wp_town',
  last_map_id text not null default 'town',
  last_x double precision not null default 0,
  last_y double precision not null default 0,
  updated_at timestamptz not null default now(),
  constraint player_profiles_username_format check (username ~ '^[A-Za-z0-9_]{3,20}$')
);

create unique index player_profiles_username_lower_unique
  on public.player_profiles (lower(username));

create table public.player_inventories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.player_profiles (user_id) on delete cascade,
  item_uid text not null,
  def_id text not null,
  storage_kind text not null default 'bag'
    check (storage_kind in ('equipped', 'bag', 'stash')),
  equip_slot text
    check (equip_slot is null or equip_slot in ('helmet', 'armor', 'weapon', 'boots', 'accessory')),
  class_lock text not null default 'all'
    check (class_lock in ('prism_knight', 'chroma_mage', 'bit_rogue', 'pixel_tinker', 'all')),
  qty integer not null default 1 check (qty between 1 and 9999),
  enhance_level smallint not null default 0 check (enhance_level between 0 and 10),
  pity_bonus smallint not null default 0 check (pity_bonus between 0 and 100),
  infused_element text
    check (infused_element is null or infused_element in ('fire', 'ice', 'nature', 'volt', 'void', 'chroma', 'wind', 'quake')),
  item_stats jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, item_uid)
);

create index player_inventories_user_storage_idx
  on public.player_inventories (user_id, storage_kind);

create unique index player_inventories_equipped_slot_unique
  on public.player_inventories (user_id, equip_slot)
  where storage_kind = 'equipped' and equip_slot is not null;

create table public.player_progress (
  user_id uuid primary key references public.player_profiles (user_id) on delete cascade,
  unlocked_elements text[] not null default '{}',
  unlocked_waypoints text[] not null default array['wp_town']::text[],
  unlocked_map_waypoints jsonb not null default '{}'::jsonb,
  discovered_map_ids text[] not null default array['town']::text[],
  opened_chests jsonb not null default '{}'::jsonb,
  defeated_boss_ids text[] not null default '{}',
  world_boss_kills jsonb not null default '{"the_eraser":{"kills":0,"lastKilledAt":null,"lastShardId":null}}'::jsonb,
  discovered_lore text[] not null default '{}',
  unlocked_hidden_items text[] not null default '{}',
  unlocked_hidden_recipes text[] not null default '{}',
  quests jsonb not null default '{}'::jsonb,
  stats jsonb not null default '{"kills":0,"mined":0,"chestsOpened":0,"bossesDefeated":0,"reactionsTriggered":0}'::jsonb,
  progression jsonb not null default '{"completedTrials":[],"chronicleEntries":[],"selectedTitle":"wanderer","selectedAura":"none"}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.social_relations (
  user_id uuid not null references public.player_profiles (user_id) on delete cascade,
  target_id uuid not null references public.player_profiles (user_id) on delete cascade,
  relation text not null check (relation in ('friend', 'blocked')),
  created_at timestamptz not null default now(),
  primary key (user_id, target_id, relation),
  constraint social_relations_no_self check (user_id <> target_id)
);

create index social_relations_target_idx
  on public.social_relations (target_id);

create table public.player_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.player_profiles (user_id) on delete cascade,
  target_id uuid not null references public.player_profiles (user_id) on delete cascade,
  reason text not null check (char_length(reason) between 5 and 500),
  shard_id text not null default 'unknown',
  map_id text not null default 'town',
  instance_id text not null default '',
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  created_at timestamptz not null default now(),
  constraint player_reports_no_self check (reporter_id <> target_id)
);

create index player_reports_created_at_idx
  on public.player_reports (created_at);

create index player_reports_target_idx
  on public.player_reports (target_id);

-- Backfill existing Phase 1 / Phase 2 accounts & social relations
insert into public.player_profiles (user_id, username)
select p.id, p.username
from public.profiles p
on conflict (user_id) do nothing;

insert into public.player_progress (user_id)
select p.user_id
from public.player_profiles p
on conflict (user_id) do nothing;

insert into public.social_relations (user_id, target_id, relation, created_at)
select r.user_id, r.target_user_id, r.relation, r.created_at
from public.player_relationships r
join public.player_profiles p1 on p1.user_id = r.user_id
join public.player_profiles p2 on p2.user_id = r.target_user_id
on conflict (user_id, target_id, relation) do nothing;

-- Keep create_player_profile() synced across profiles, player_profiles, and player_progress
create or replace function public.create_player_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  profile_username text;
begin
  profile_username := coalesce(new.raw_user_meta_data ->> 'username', '');
  if profile_username !~ '^[A-Za-z0-9_]{3,20}$' then
    raise exception 'username_invalid';
  end if;
  insert into public.profiles (id, username)
  values (new.id, profile_username)
  on conflict (id) do nothing;

  insert into public.player_profiles (user_id, username)
  values (new.id, profile_username)
  on conflict (user_id) do nothing;

  insert into public.player_progress (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.create_player_profile() from public, anon, authenticated;

-- Strict Row Level Security (RLS)
alter table public.player_profiles enable row level security;
alter table public.player_inventories enable row level security;
alter table public.player_progress enable row level security;
alter table public.social_relations enable row level security;
alter table public.player_reports enable row level security;

create policy "Authenticated users can read public player profiles"
  on public.player_profiles for select
  to authenticated
  using (true);

create policy "Players can read their own inventory"
  on public.player_inventories for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Players can read their own progress"
  on public.player_progress for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Players can read their own social relations"
  on public.social_relations for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Players can read reports they submitted"
  on public.player_reports for select
  to authenticated
  using (auth.uid() = reporter_id);

-- Lock down all mutations so only the Node.js server (service_role) can write authoritative state
revoke all on public.player_profiles, public.player_inventories, public.player_progress, public.social_relations, public.player_reports
  from public, anon, authenticated;

grant select on public.player_profiles, public.player_inventories, public.player_progress, public.social_relations, public.player_reports
  to authenticated;

grant all on public.player_profiles, public.player_inventories, public.player_progress, public.social_relations, public.player_reports
  to service_role;
