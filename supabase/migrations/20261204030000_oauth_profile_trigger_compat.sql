-- Allow Supabase OAuth providers (e.g. GitHub OAuth `chu0n6-iot`) to auto-create valid `public.profiles` rows
-- while preserving strict `username_invalid` validation when `username` is explicitly supplied during email sign-up.

create or replace function public.create_player_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  explicit_username text;
  oauth_raw text;
  sanitized text;
  suffix text;
begin
  if new.raw_user_meta_data ? 'username' then
    explicit_username := coalesce(new.raw_user_meta_data ->> 'username', '');
    if explicit_username !~ '^[A-Za-z0-9_]{3,20}$' then
      raise exception 'username_invalid';
    end if;
    insert into public.profiles (id, username)
    values (new.id, explicit_username);
    return new;
  end if;

  oauth_raw := coalesce(
    new.raw_user_meta_data ->> 'user_name',
    new.raw_user_meta_data ->> 'preferred_username',
    split_part(coalesce(new.email, ''), '@', 1),
    ''
  );
  sanitized := regexp_replace(oauth_raw, '[^A-Za-z0-9_]', '_', 'g');
  sanitized := regexp_replace(sanitized, '_+', '_', 'g');
  sanitized := trim(both '_' from sanitized);

  if char_length(sanitized) < 3 then
    sanitized := 'gh_' || substr(replace(new.id::text, '-', ''), 1, 8);
  elsif char_length(sanitized) > 20 then
    sanitized := substr(sanitized, 1, 20);
  end if;

  if exists (select 1 from public.profiles where lower(username) = lower(sanitized)) then
    suffix := '_' || substr(replace(new.id::text, '-', ''), 1, 4);
    sanitized := substr(sanitized, 1, 20 - char_length(suffix)) || suffix;
  end if;

  insert into public.profiles (id, username)
  values (new.id, sanitized);
  return new;
end;
$$;
