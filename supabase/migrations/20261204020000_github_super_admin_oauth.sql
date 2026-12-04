-- Final Super Admin Configuration: GitHub OAuth Immutable Numeric ID Whitelist & Independent Cross-Device Admin Sessions

-- 1. Extend role constraints on user_roles & admin_audit_logs to include super_admin
alter table public.user_roles drop constraint if exists user_roles_role_check;
alter table public.user_roles
  add constraint user_roles_role_check check (role in ('player', 'moderator', 'admin', 'super_admin'));

alter table public.admin_audit_logs drop constraint if exists admin_audit_logs_actor_role_check;
alter table public.admin_audit_logs
  add constraint admin_audit_logs_actor_role_check check (actor_role in ('player', 'moderator', 'admin', 'super_admin', 'system'));

-- 2. Immutable Approved Super Admin Identities (EXACTLY THREE verified numeric GitHub User IDs)
create table public.super_admin_identities (
  github_user_id bigint primary key check (github_user_id > 0),
  display_name text not null check (char_length(display_name) between 1 and 64),
  expected_github_login text not null check (char_length(expected_github_login) between 1 and 64),
  confirmed_github_login text,
  role text not null default 'super_admin' check (role = 'super_admin'),
  confirmed_at timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Seed ONLY the three verified initial Super Administrators (verified via GitHub REST API):
--   Trung  -> TrungLegit   (152249507)
--   Chương -> chu0n6-iot   (353653686)
--   BKhoa  -> lukhachyaros (78089650)
insert into public.super_admin_identities (github_user_id, display_name, expected_github_login, confirmed_github_login, role)
values
  (152249507, 'Trung', 'TrungLegit', 'TrungLegit', 'super_admin'),
  (353653686, 'Chương', 'chu0n6-iot', 'chu0n6-iot', 'super_admin'),
  (78089650, 'BKhoa', 'lukhachyaros', 'lukhachyaros', 'super_admin')
on conflict (github_user_id) do nothing;

-- 3. Independent Cross-Device Admin Sessions (SHA-256 hashed tokens only — never plaintext)
create table public.admin_sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (char_length(token_hash) = 64),
  github_user_id bigint not null references public.super_admin_identities (github_user_id) on delete cascade,
  github_login text not null check (char_length(github_login) between 1 and 64),
  display_name text not null check (char_length(display_name) between 1 and 64),
  role text not null default 'super_admin' check (role = 'super_admin'),
  device_label text not null default 'Unknown Device' check (char_length(device_label) <= 160),
  ip_address text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);

create index admin_sessions_github_user_idx on public.admin_sessions (github_user_id, created_at desc);
create index admin_sessions_active_idx on public.admin_sessions (expires_at) where revoked_at is null;

-- 4. Strict Row-Level Security (Service Role ONLY — never readable or writable by browser clients)
alter table public.super_admin_identities enable row level security;
alter table public.admin_sessions enable row level security;

revoke all on public.super_admin_identities, public.admin_sessions
  from anon, authenticated;
grant all on public.super_admin_identities, public.admin_sessions
  to service_role;

-- 5. Session cleanup helper for scheduled maintenance
create or replace function public.cleanup_expired_admin_sessions()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  removed_count integer;
begin
  delete from public.admin_sessions
    where expires_at < now() - interval '7 days'
       or (revoked_at is not null and revoked_at < now() - interval '7 days');
  get diagnostics removed_count = row_count;
  return removed_count;
end;
$$;

revoke all on function public.cleanup_expired_admin_sessions() from public, anon, authenticated;
grant execute on function public.cleanup_expired_admin_sessions() to service_role;
