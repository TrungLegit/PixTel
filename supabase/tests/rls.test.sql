begin;

select plan(24);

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
insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000000001', 'admin');
insert into public.player_bans (user_id, reason)
values ('00000000-0000-0000-0000-000000000002', 'test ban');
insert into public.mailbox_messages (recipient_user_id, sender_name, mail_type, subject, body, attachments)
values
  ('00000000-0000-0000-0000-000000000001', 'System', 'reward', 'Alpha Gift', 'Reward for alpha', '[]'::jsonb),
  ('00000000-0000-0000-0000-000000000002', 'System', 'reward', 'Beta Gift', 'Reward for beta', '[]'::jsonb);
insert into public.admin_audit_logs (actor_user_id, actor_username, actor_role, action, target_type, details)
values ('00000000-0000-0000-0000-000000000001', 'AlphaTest', 'admin', 'ban_player', 'player', '{}'::jsonb);
insert into public.system_events (severity, category, message)
values ('warn', 'suspicious_activity', 'test anomaly');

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
select is(
  (select count(*)::integer from public.mailbox_messages),
  1,
  'Alpha can read only their own mailbox messages'
);
select throws_ok(
  $$insert into public.mailbox_messages (recipient_user_id, sender_name, mail_type, subject, body, attachments)
    values ('00000000-0000-0000-0000-000000000001', 'Self', 'reward', 'Fake', 'Fake', '[]'::jsonb)$$,
  '42501',
  null,
  'Clients cannot insert mailbox messages directly'
);
select throws_ok(
  $$update public.mailbox_messages set claimed_at = null$$,
  '42501',
  null,
  'Clients cannot mutate mailbox messages directly'
);
select throws_ok(
  $$select * from public.user_roles$$,
  '42501',
  null,
  'Clients cannot read or tamper with user_roles directly'
);
select throws_ok(
  $$insert into public.user_roles (user_id, role)
    values ('00000000-0000-0000-0000-000000000002', 'admin')$$,
  '42501',
  null,
  'Clients cannot self-assign admin role'
);
select throws_ok(
  $$select * from public.player_bans$$,
  '42501',
  null,
  'Clients cannot read player_bans directly'
);
select throws_ok(
  $$select * from public.admin_audit_logs$$,
  '42501',
  null,
  'Clients cannot read admin_audit_logs directly'
);
select throws_ok(
  $$select * from public.system_events$$,
  '42501',
  null,
  'Clients cannot read system_events directly'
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
select is(
  (select count(*)::integer from public.mailbox_messages where recipient_user_id = '00000000-0000-0000-0000-000000000001'),
  0,
  'Beta cannot read Alpha mailbox messages'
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
select throws_ok(
  $$select * from public.super_admin_identities$$,
  '42501',
  null,
  'Clients cannot read super_admin_identities directly'
);
select throws_ok(
  $$insert into public.super_admin_identities (github_user_id, display_name, expected_github_login)
    values (999999999, 'Attacker', 'Attacker')$$,
  '42501',
  null,
  'Clients cannot add themselves to super_admin_identities'
);
select throws_ok(
  $$select * from public.admin_sessions$$,
  '42501',
  null,
  'Clients cannot read admin_sessions directly'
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
select is(
  (select count(*)::integer from public.mailbox_messages),
  2,
  'Trusted game server can read all mailbox messages'
);
select is(
  (select count(*)::integer from public.super_admin_identities),
  3,
  'Exactly three verified Super Admin identities are seeded'
);

select * from finish();
rollback;
