create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  created_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[A-Za-z0-9_]{3,20}$')
);

create unique index profiles_username_lower_unique on public.profiles (lower(username));

create table public.player_saves (
  user_id uuid not null references public.profiles (id) on delete cascade,
  character_slot smallint not null default 1 check (character_slot between 1 and 3),
  save_json jsonb not null,
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, character_slot),
  constraint player_saves_size_limit check (octet_length(save_json::text) <= 65536)
);

create table public.save_idempotency_keys (
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  character_slot smallint not null check (character_slot between 1 and 3),
  request_save jsonb not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, idempotency_key)
);

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.player_saves enable row level security;
alter table public.save_idempotency_keys enable row level security;
alter table public.app_settings enable row level security;

create policy "Players can read their own profile"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

create policy "Players can read their own saves"
  on public.player_saves for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Public can read non-sensitive app settings"
  on public.app_settings for select
  to anon, authenticated
  using (true);

grant select on public.app_settings to anon, authenticated;
grant select on public.profiles, public.player_saves to authenticated;
revoke insert, update, delete on public.player_saves from anon, authenticated;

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
  values (new.id, profile_username);
  return new;
end;
$$;

create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.create_player_profile();

create or replace function public.save_player_save(
  p_user_id uuid,
  p_character_slot smallint,
  p_save_json jsonb,
  p_expected_version integer,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  prior_request public.save_idempotency_keys%rowtype;
  current_save public.player_saves%rowtype;
  saved public.player_saves%rowtype;
  response_json jsonb;
begin
  if p_character_slot not between 1 and 3 or p_expected_version < 0 then
    raise exception 'save_invalid';
  end if;
  if octet_length(p_save_json::text) > 65536 then
    raise exception 'save_too_large';
  end if;

  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into prior_request
    from public.save_idempotency_keys
    where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    if prior_request.character_slot <> p_character_slot or prior_request.request_save <> p_save_json then
      raise exception 'idempotency_key_reused';
    end if;
    return prior_request.response;
  end if;

  select * into current_save
    from public.player_saves
    where user_id = p_user_id and character_slot = p_character_slot
    for update;
  if found then
    if current_save.version <> p_expected_version then
      raise exception 'save_conflict';
    end if;
    update public.player_saves
      set save_json = p_save_json, version = current_save.version + 1, updated_at = now()
      where user_id = p_user_id and character_slot = p_character_slot
      returning * into saved;
  else
    if p_expected_version <> 0 then
      raise exception 'save_conflict';
    end if;
    insert into public.player_saves (user_id, character_slot, save_json, version)
      values (p_user_id, p_character_slot, p_save_json, 1)
      returning * into saved;
  end if;

  response_json := jsonb_build_object(
    'save_json', saved.save_json,
    'version', saved.version,
    'updated_at', saved.updated_at
  );
  insert into public.save_idempotency_keys (
    user_id, idempotency_key, character_slot, request_save, response
  ) values (p_user_id, p_idempotency_key, p_character_slot, p_save_json, response_json);
  return response_json;
end;
$$;

create or replace function public.cleanup_expired_save_idempotency_keys()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  removed_count integer;
begin
  delete from public.save_idempotency_keys
    where created_at < now() - interval '30 days';
  get diagnostics removed_count = row_count;
  return removed_count;
end;
$$;

revoke all on function public.create_player_profile() from public, anon, authenticated;
revoke all on function public.save_player_save(uuid, smallint, jsonb, integer, uuid) from public, anon, authenticated;
grant execute on function public.save_player_save(uuid, smallint, jsonb, integer, uuid) to service_role;
revoke all on function public.cleanup_expired_save_idempotency_keys() from public, anon, authenticated;
grant execute on function public.cleanup_expired_save_idempotency_keys() to service_role;
