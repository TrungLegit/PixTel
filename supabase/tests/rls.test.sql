begin;

select plan(10);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    '00000000-0000-0000-0000-000000000001',
    'authenticated', 'authenticated', 'alpha@example.test', 'test-hash', now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"username":"AlphaTest"}'::jsonb, now(), now()
  ),
  (
    '00000000-0000-0000-0000-000000000002',
    'authenticated', 'authenticated', 'beta@example.test', 'test-hash', now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"username":"BetaTest"}'::jsonb, now(), now()
  );

insert into public.player_saves (user_id, character_slot, save_json, version)
values
  ('00000000-0000-0000-0000-000000000001', 1, '{"owner":"alpha"}'::jsonb, 1),
  ('00000000-0000-0000-0000-000000000002', 1, '{"owner":"beta"}'::jsonb, 1);

insert into public.player_relationships (user_id, target_user_id, relation)
values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'friend');
insert into public.chat_reports (reporter_id, reported_user_id, reason)
values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'test report');
insert into public.chat_mutes (user_id, expires_at, reason)
values ('00000000-0000-0000-0000-000000000002', now() + interval '1 hour', 'test mute');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);

select is(
  (select count(*)::integer from public.player_saves where user_id = '00000000-0000-0000-0000-000000000002'),
  0,
  'Alpha cannot read Beta save'
);
select is(
  (select count(*)::integer from public.player_saves),
  1,
  'Alpha can read their own save'
);
select throws_ok(
  $$insert into public.player_saves (user_id, character_slot, save_json, version)
    values ('00000000-0000-0000-0000-000000000002', 2, '{}'::jsonb, 1)$$,
  '42501',
  null,
  'Alpha cannot insert a save for Beta'
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select is(
  (select count(*)::integer from public.player_saves),
  1,
  'Beta can read only their own save'
);
select is(
  (select count(*)::integer from public.profiles),
  1,
  'Profile rows are isolated by auth.uid()'
);
select throws_ok(
  $$select * from public.player_relationships$$,
  '42501',
  null,
  'Players cannot read social relationships directly'
);
select throws_ok(
  $$select * from public.chat_reports$$,
  '42501',
  null,
  'Players cannot read moderation reports directly'
);
select throws_ok(
  $$select * from public.chat_mutes$$,
  '42501',
  null,
  'Players cannot read moderation state directly'
);

set local role service_role;
select is(
  (select count(*)::integer from public.profiles),
  2,
  'Trusted game server can read player profiles'
);
select is(
  (select count(*)::integer from public.player_saves),
  2,
  'Trusted game server can read cloud saves'
);

select * from finish();
rollback;
