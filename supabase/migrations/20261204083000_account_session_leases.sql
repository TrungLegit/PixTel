-- Cloud Account Session Leases + Explicit service_role RLS Policies on Internal Tables

create table if not exists public.account_session_leases (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  lease_id uuid not null,
  updated_at timestamptz not null default now()
);

alter table public.account_session_leases enable row level security;

revoke all on public.account_session_leases from public, anon, authenticated;
grant all on public.account_session_leases to service_role;

do $$
declare
  tbl text;
  pol text;
begin
  foreach tbl in array array[
    'account_session_leases',
    'chat_mutes',
    'chat_reports',
    'player_relationships',
    'save_idempotency_keys',
    'user_roles',
    'player_bans',
    'item_catalog_overrides',
    'item_audit_logs',
    'admin_audit_logs',
    'system_events',
    'super_admin_identities',
    'admin_sessions'
  ] loop
    pol := 'Service role full access ' || tbl;
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = tbl and policyname = pol
    ) then
      execute format(
        'create policy %I on public.%I for all to service_role using (true) with check (true)',
        pol,
        tbl
      );
    end if;
  end loop;
end
$$;
