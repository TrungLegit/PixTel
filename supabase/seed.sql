-- Auth users and player saves are created by Supabase Auth and the game server.
-- Local RLS/integration tests create isolated users in their own transaction.
insert into public.app_settings (key, value)
values ('max_characters_per_account', '1'::jsonb)
on conflict (key) do nothing;
