-- Phase A & B: Mailbox, Transactional Reward Delivery, Admin RBAC, Bans, Item Management, Audit & System Monitoring

-- 1. Staff Roles (Server-authoritative RBAC — never client-writable)
create table public.user_roles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  role text not null default 'player' check (role in ('player', 'moderator', 'admin')),
  granted_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

create index user_roles_role_idx on public.user_roles (role);

-- 2. Player Bans (checked on Auth/API/Gateway)
create table public.player_bans (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  banned_by uuid references public.profiles (id) on delete set null,
  reason text not null check (char_length(reason) between 3 and 500),
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index player_bans_active_idx on public.player_bans (active, expires_at);

-- 3. Mailbox Messages
create table public.mailbox_messages (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references public.profiles (id) on delete cascade,
  sender_user_id uuid references public.profiles (id) on delete set null,
  sender_name text not null check (char_length(sender_name) between 1 and 64),
  mail_type text not null default 'system'
    check (mail_type in ('system', 'admin', 'reward', 'event', 'gift_code', 'trade_recovery', 'checkin')),
  subject text not null check (char_length(subject) between 1 and 120),
  body text not null check (char_length(body) between 1 and 2000),
  attachments jsonb not null default '[]'::jsonb,
  source_type text not null default 'system' check (char_length(source_type) between 1 and 48),
  source_ref text,
  is_read boolean not null default false,
  read_at timestamptz,
  claimed_at timestamptz,
  deleted_at timestamptz,
  expires_at timestamptz not null default (now() + interval '14 days'),
  created_at timestamptz not null default now(),
  constraint mailbox_attachments_is_array check (jsonb_typeof(attachments) = 'array')
);

create index mailbox_messages_recipient_active_idx
  on public.mailbox_messages (recipient_user_id, created_at desc)
  where deleted_at is null;

create index mailbox_messages_expires_at_idx
  on public.mailbox_messages (expires_at);

create unique index mailbox_messages_source_idempotency_uidx
  on public.mailbox_messages (recipient_user_id, source_type, source_ref)
  where source_ref is not null;

-- 4. Mailbox Claim Logs (DB-enforced idempotency + reward history)
create table public.mailbox_claim_logs (
  id uuid primary key default gen_random_uuid(),
  mail_id uuid not null references public.mailbox_messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  claimed_attachments jsonb not null default '[]'::jsonb,
  remaining_attachments jsonb not null default '[]'::jsonb,
  status text not null check (status in ('claimed', 'partial_inventory_full')),
  response_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint mailbox_claim_logs_idempotency_unique unique (user_id, idempotency_key)
);

create index mailbox_claim_logs_user_created_idx
  on public.mailbox_claim_logs (user_id, created_at desc);

-- 5. Item Catalog Overrides & Item Audit Logs
create table public.item_catalog_overrides (
  item_id text primary key check (char_length(item_id) between 1 and 96),
  enabled boolean not null default true,
  buy_price integer check (buy_price is null or buy_price >= 0),
  sell_price integer check (sell_price is null or sell_price >= 0),
  tradable boolean not null default true,
  notes text not null default '' check (char_length(notes) <= 500),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.item_audit_logs (
  id uuid primary key default gen_random_uuid(),
  target_user_id uuid not null references public.profiles (id) on delete cascade,
  actor_user_id uuid references public.profiles (id) on delete set null,
  action text not null check (char_length(action) between 1 and 64),
  item_id text,
  qty_delta integer not null default 0,
  gold_delta integer not null default 0,
  source text not null default 'system' check (char_length(source) between 1 and 64),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index item_audit_logs_target_idx on public.item_audit_logs (target_user_id, created_at desc);
create index item_audit_logs_item_idx on public.item_audit_logs (item_id, created_at desc);

-- 6. Admin Audit Logs (immutable operational trail)
create table public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.profiles (id) on delete set null,
  actor_username text not null check (char_length(actor_username) between 1 and 64),
  actor_role text not null check (actor_role in ('player', 'moderator', 'admin', 'system')),
  action text not null check (char_length(action) between 1 and 80),
  target_type text not null check (char_length(target_type) between 1 and 48),
  target_id text,
  details jsonb not null default '{}'::jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);

create index admin_audit_logs_created_idx on public.admin_audit_logs (created_at desc);
create index admin_audit_logs_action_idx on public.admin_audit_logs (action, created_at desc);

-- 7. System Events (Errors & Suspicious Activity Monitoring)
create table public.system_events (
  id uuid primary key default gen_random_uuid(),
  severity text not null check (severity in ('info', 'warn', 'error', 'critical')),
  category text not null check (category in ('system_error', 'suspicious_activity', 'auth', 'mailbox', 'admin')),
  message text not null check (char_length(message) between 1 and 500),
  user_id uuid references public.profiles (id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index system_events_category_created_idx on public.system_events (category, created_at desc);
create index system_events_created_idx on public.system_events (created_at desc);

-- ============================================================================
-- Row-Level Security (Strict Server-Authoritative Isolation)
-- ============================================================================

alter table public.user_roles enable row level security;
alter table public.player_bans enable row level security;
alter table public.mailbox_messages enable row level security;
alter table public.mailbox_claim_logs enable row level security;
alter table public.item_catalog_overrides enable row level security;
alter table public.item_audit_logs enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.system_events enable row level security;

-- Players may read ONLY their own active, non-expired mailbox messages and claim logs.
-- All mutations MUST go through server REST APIs using service_role + RPCs.
create policy "Players can read their own mailbox messages"
  on public.mailbox_messages for select
  to authenticated
  using (auth.uid() = recipient_user_id and deleted_at is null and expires_at > now());

create policy "Players can read their own mailbox claim logs"
  on public.mailbox_claim_logs for select
  to authenticated
  using (auth.uid() = user_id);

revoke all on public.user_roles, public.player_bans, public.mailbox_messages, public.mailbox_claim_logs,
  public.item_catalog_overrides, public.item_audit_logs, public.admin_audit_logs, public.system_events
  from anon, authenticated;

grant select on public.mailbox_messages, public.mailbox_claim_logs to authenticated;

grant all on public.user_roles, public.player_bans, public.mailbox_messages, public.mailbox_claim_logs,
  public.item_catalog_overrides, public.item_audit_logs, public.admin_audit_logs, public.system_events
  to service_role;

-- ============================================================================
-- Transactional RPCs for Mailbox Claiming & Retention Cleanup
-- ============================================================================

create or replace function public.claim_mailbox_reward_tx(
  p_user_id uuid,
  p_mail_id uuid,
  p_idempotency_key uuid,
  p_new_save_json jsonb,
  p_expected_save_version integer,
  p_updated_attachments jsonb,
  p_claimed_attachments jsonb,
  p_remaining_attachments jsonb,
  p_status text,
  p_mark_fully_claimed boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  prior_claim public.mailbox_claim_logs%rowtype;
  mail_row public.mailbox_messages%rowtype;
  current_save public.player_saves%rowtype;
  saved public.player_saves%rowtype;
  updated_mail public.mailbox_messages%rowtype;
  result_json jsonb;
begin
  if p_status not in ('claimed', 'partial_inventory_full') then
    raise exception 'invalid_claim_status';
  end if;
  if octet_length(p_new_save_json::text) > 65536 then
    raise exception 'save_too_large';
  end if;

  -- Lock user profile to serialize concurrent claim / save mutations
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  -- Idempotency check
  select * into prior_claim
    from public.mailbox_claim_logs
    where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    if prior_claim.mail_id <> p_mail_id then
      raise exception 'idempotency_key_reused';
    end if;
    return prior_claim.response_json || jsonb_build_object('replayed', true);
  end if;

  -- Lock mail and verify ownership, expiry, and deletion status
  select * into mail_row
    from public.mailbox_messages
    where id = p_mail_id and recipient_user_id = p_user_id
    for update;
  if not found or mail_row.deleted_at is not null then
    raise exception 'mail_not_found';
  end if;
  if mail_row.expires_at <= now() then
    raise exception 'mail_expired';
  end if;
  if mail_row.claimed_at is not null then
    raise exception 'mail_already_claimed';
  end if;

  -- Lock and update player_saves atomically in the same transaction
  select * into current_save
    from public.player_saves
    where user_id = p_user_id and character_slot = 1
    for update;

  if found then
    if current_save.version <> p_expected_save_version then
      raise exception 'save_conflict';
    end if;
    update public.player_saves
      set save_json = p_new_save_json,
          version = current_save.version + 1,
          updated_at = now()
      where user_id = p_user_id and character_slot = 1
      returning * into saved;
  else
    if p_expected_save_version <> 0 then
      raise exception 'save_conflict';
    end if;
    insert into public.player_saves (user_id, character_slot, save_json, version)
      values (p_user_id, 1, p_new_save_json, 1)
      returning * into saved;
  end if;

  -- Update mailbox message state atomically
  update public.mailbox_messages
    set attachments = p_updated_attachments,
        is_read = true,
        read_at = coalesce(read_at, now()),
        claimed_at = case when p_mark_fully_claimed then now() else null end
    where id = p_mail_id
    returning * into updated_mail;

  result_json := jsonb_build_object(
    'mail', to_jsonb(updated_mail),
    'status', p_status,
    'claimed_attachments', p_claimed_attachments,
    'remaining_attachments', p_remaining_attachments,
    'save_json', saved.save_json,
    'version', saved.version,
    'updated_at', saved.updated_at
  );

  insert into public.mailbox_claim_logs (
    mail_id, user_id, idempotency_key,
    claimed_attachments, remaining_attachments,
    status, response_json
  ) values (
    p_mail_id, p_user_id, p_idempotency_key,
    p_claimed_attachments, p_remaining_attachments,
    p_status, result_json
  );

  return result_json;
end;
$$;

create or replace function public.cleanup_expired_mailbox_messages()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  removed_count integer;
begin
  delete from public.mailbox_messages
    where expires_at < now() - interval '7 days'
       or (deleted_at is not null and deleted_at < now() - interval '30 days');
  get diagnostics removed_count = row_count;
  return removed_count;
end;
$$;

revoke all on function public.claim_mailbox_reward_tx(uuid, uuid, uuid, jsonb, integer, jsonb, jsonb, jsonb, text, boolean)
  from public, anon, authenticated;
grant execute on function public.claim_mailbox_reward_tx(uuid, uuid, uuid, jsonb, integer, jsonb, jsonb, jsonb, text, boolean)
  to service_role;

revoke all on function public.cleanup_expired_mailbox_messages()
  from public, anon, authenticated;
grant execute on function public.cleanup_expired_mailbox_messages()
  to service_role;
