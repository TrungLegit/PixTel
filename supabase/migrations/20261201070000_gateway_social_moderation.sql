create table public.player_relationships (
  user_id uuid not null references public.profiles (id) on delete cascade,
  target_user_id uuid not null references public.profiles (id) on delete cascade,
  relation text not null check (relation in ('friend', 'blocked')),
  created_at timestamptz not null default now(),
  primary key (user_id, target_user_id, relation),
  constraint player_relationships_no_self check (user_id <> target_user_id)
);

create index player_relationships_target_idx on public.player_relationships (target_user_id);

create table public.chat_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reported_user_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (char_length(reason) between 5 and 500),
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  created_at timestamptz not null default now(),
  constraint chat_reports_no_self check (reporter_id <> reported_user_id)
);

create index chat_reports_created_at_idx on public.chat_reports (created_at);

create table public.chat_mutes (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  expires_at timestamptz not null,
  reason text not null check (char_length(reason) between 1 and 240),
  updated_at timestamptz not null default now()
);

alter table public.player_relationships enable row level security;
alter table public.chat_reports enable row level security;
alter table public.chat_mutes enable row level security;

revoke all on public.player_relationships, public.chat_reports, public.chat_mutes
  from anon, authenticated;
grant all on public.player_relationships, public.chat_reports, public.chat_mutes
  to service_role;
