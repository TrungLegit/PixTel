-- Direct Supabase RPC fallbacks for Username -> Email login resolution and authenticated Cloud Save writes
-- Used automatically by AccountClient / HttpCloudSaveProvider when Edge Function or Dedicated API is unreachable.

create or replace function public.resolve_login_email_by_username(p_username text)
returns text
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  clean_name text;
  resolved_email text;
begin
  clean_name := trim(coalesce(p_username, ''));
  if clean_name !~ '^[A-Za-z0-9_]{3,20}$' then
    return null;
  end if;

  select u.email
    into resolved_email
    from public.profiles p
    join auth.users u on u.id = p.id
    where lower(p.username) = lower(clean_name)
    limit 1;

  return resolved_email;
end;
$$;

revoke all on function public.resolve_login_email_by_username(text) from public;
grant execute on function public.resolve_login_email_by_username(text) to anon, authenticated, service_role;

create or replace function public.save_own_player_save(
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
  caller_id uuid;
begin
  caller_id := auth.uid();
  if caller_id is null then
    raise exception 'unauthenticated';
  end if;
  return public.save_player_save(
    caller_id,
    p_character_slot,
    p_save_json,
    p_expected_version,
    p_idempotency_key
  );
end;
$$;

revoke all on function public.save_own_player_save(smallint, jsonb, integer, uuid) from public, anon;
grant execute on function public.save_own_player_save(smallint, jsonb, integer, uuid) to authenticated, service_role;
