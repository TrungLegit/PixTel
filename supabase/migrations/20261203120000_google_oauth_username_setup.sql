-- Allow OAuth (e.g. Google / Gmail) users to sign in without a pre-supplied username
-- and choose their unique PixTel username via POST /api/me/username on first login.

create or replace function public.create_player_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  profile_username text;
  auth_provider text;
begin
  profile_username := coalesce(new.raw_user_meta_data ->> 'username', '');
  auth_provider := coalesce(new.raw_app_meta_data ->> 'provider', 'email');

  if profile_username = '' and auth_provider <> 'email' then
    return new;
  end if;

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
