begin;

select plan(100);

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
  ),
  (
    '00000000-0000-0000-0000-000000000003',
    'authenticated', 'authenticated', 'gamma@example.test', 'test-hash', now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"username":"GammaTest"}'::jsonb, now(), now()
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
insert into public.player_loot_state (user_id, character_slot, pity_counters, total_rolls)
values
  ('00000000-0000-0000-0000-000000000001', 1, '{"pity_meadow_enemy":4}'::jsonb, 4),
  ('00000000-0000-0000-0000-000000000002', 1, '{"pity_ruins_boss":2}'::jsonb, 2);
insert into public.loot_roll_idempotency (user_id, idempotency_key, request_hash, response)
values (
  '00000000-0000-0000-0000-000000000001',
  '11111111-1111-4111-8111-111111111111',
  'hash-alpha',
  '{"serverAuthoritative":true}'::jsonb
);
insert into public.loot_roll_logs (user_id, map_id, source_kind, source_id, drops, luck)
values
  ('00000000-0000-0000-0000-000000000001', 'meadow', 'enemy', 'null_slime', '[]'::jsonb, 0.2),
  ('00000000-0000-0000-0000-000000000002', 'ruins', 'boss', 'boss_the_eraser', '[]'::jsonb, 0.5);

insert into public.trade_sessions (
  id, server_id, map_id, instance_id, initiator_id, partner_id, status, escrow_status
) values (
  '33333333-3333-4333-8333-333333333333',
  'aethel-1', 'town', 'town:1',
  '00000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000002',
  'locked', 'locked'
);
insert into public.trade_escrow_holdings (
  trade_id, owner_user_id, character_slot, gold, items, status
) values (
  '33333333-3333-4333-8333-333333333333',
  '00000000-0000-0000-0000-000000000001',
  1, 100, '[]'::jsonb, 'held'
);
insert into public.trade_idempotency_keys (
  user_id, idempotency_key, operation, trade_id, request_hash, response
) values (
  '00000000-0000-0000-0000-000000000001',
  '44444444-4444-4444-8444-444444444444',
  'lock',
  '33333333-3333-4333-8333-333333333333',
  'hash-trade-lock',
  '{"ok":true}'::jsonb
);
insert into public.trade_audit_logs (
  trade_id, actor_user_id, initiator_id, partner_id, event_type, offer_revision, escrow_status, details
) values (
  '33333333-3333-4333-8333-333333333333',
  '00000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000002',
  'trade_settled', 1, 'settled', '{}'::jsonb
);

insert into public.guilds (
  id, name, tag, leader_id, level, xp, gold_treasury, vault_capacity, join_mode, min_level, motd
) values (
  '66666666-6666-4666-8666-666666666666',
  'Hoi Sac Quang', 'HSQ',
  '00000000-0000-0000-0000-000000000001',
  1, 0, 500, 40, 'approval', 5, 'Welcome'
);
insert into public.guild_members (guild_id, user_id, role)
values ('66666666-6666-4666-8666-666666666666', '00000000-0000-0000-0000-000000000001', 'leader');
insert into public.guild_applications (guild_id, user_id, kind, status)
values ('66666666-6666-4666-8666-666666666666', '00000000-0000-0000-0000-000000000002', 'application', 'pending');
insert into public.guild_logs (guild_id, actor_id, action, details)
values ('66666666-6666-4666-8666-666666666666', '00000000-0000-0000-0000-000000000001', 'guild_created', '{}'::jsonb);
insert into public.guild_idempotency_keys (user_id, idempotency_key, action, request_hash, response)
values (
  '00000000-0000-0000-0000-000000000001',
  '77777777-7777-4777-8777-777777777777',
  'create_guild',
  'hash-guild-create',
  '{"ok":true}'::jsonb
);
insert into public.guild_vault_items (
  guild_id, item_uid, def_id, qty, enhance_level, item_json, deposited_by
) values (
  '66666666-6666-4666-8666-666666666666',
  'gv_test_item_1',
  'mat_iron_ore',
  5,
  0,
  '{"uid":"gv_test_item_1","defId":"mat_iron_ore","qty":5,"enhanceLevel":0}'::jsonb,
  '00000000-0000-0000-0000-000000000001'
);
insert into public.guild_vault_logs (
  guild_id, actor_id, actor_name, action, item_uid, item_def_id, qty
) values (
  '66666666-6666-4666-8666-666666666666',
  '00000000-0000-0000-0000-000000000001',
  'AlphaTest',
  'deposit_item',
  'gv_test_item_1',
  'mat_iron_ore',
  5
);
insert into public.guild_missions (
  guild_id, period_type, period_key, mission_def_id, mission_kind, progress, target, reward_guild_xp, reward_guild_gold
) values (
  '66666666-6666-4666-8666-666666666666',
  'daily',
  '2026-12-04',
  'daily_kill_enemies',
  'kill_enemies',
  10,
  30,
  120,
  300
);
insert into public.guild_vault_idempotency (
  user_id, idempotency_key, operation, request_hash, response
) values (
  '00000000-0000-0000-0000-000000000001',
  '99999999-9999-4999-8999-999999999999',
  'deposit_gold',
  'hash-vault-deposit',
  '{"ok":true}'::jsonb
);
insert into public.player_mailbox (
  id, user_id, source_kind, source_ref, title, body, attachments
) values
  (
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
    '00000000-0000-0000-0000-000000000001',
    'system',
    'rls_alpha_mail',
    'Alpha Mail',
    'Alpha rewards',
    '{"gold":100,"items":[]}'::jsonb
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
    '00000000-0000-0000-0000-000000000002',
    'system',
    'rls_beta_mail',
    'Beta Mail',
    'Beta rewards',
    '{"gold":200,"items":[]}'::jsonb
  );
insert into public.mailbox_idempotency_keys (
  user_id, idempotency_key, request_hash, response
) values (
  '00000000-0000-0000-0000-000000000001',
  'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
  'hash-mail-claim',
  '{"ok":true}'::jsonb
);
insert into public.player_attendance_cycles (
  user_id, cycle_id, start_date_utc7
) values
  ('00000000-0000-0000-0000-000000000001', 'beginner_7d', '2026-12-04'),
  ('00000000-0000-0000-0000-000000000002', 'beginner_7d', '2026-12-04');
insert into public.player_attendance_claims (
  user_id, cycle_id, day_index, claim_kind, claimed_date_utc7, gold_spent, rewards, idempotency_key
) values
  (
    '00000000-0000-0000-0000-000000000001',
    'beginner_7d',
    1,
    'daily',
    '2026-12-04',
    0,
    '{"gold":100,"items":[]}'::jsonb,
    '12121212-1212-4212-8212-121212121211'
  ),
  (
    '00000000-0000-0000-0000-000000000002',
    'beginner_7d',
    1,
    'daily',
    '2026-12-04',
    0,
    '{"gold":100,"items":[]}'::jsonb,
    '12121212-1212-4212-8212-121212121212'
  );
insert into public.attendance_idempotency_keys (
  user_id, idempotency_key, request_hash, response
) values (
  '00000000-0000-0000-0000-000000000001',
  '13131313-1313-4313-8313-131313131311',
  'hash-att-claim',
  '{"ok":true}'::jsonb
);
insert into public.live_events (
  id, title, subtitle, banner_color, currency_id, currency_name, starts_at, ends_at, enabled, definition_json
) values
  (
    'ev_rls_enabled',
    'Su Kien RLS Bat',
    'Su kien dang hoat dong',
    '#ff66c4',
    'chroma_petals',
    'Canh Hoa',
    '2026-12-01T00:00:00Z',
    '2026-12-31T23:59:59Z',
    true,
    '{"id":"ev_rls_enabled"}'::jsonb
  ),
  (
    'ev_rls_disabled',
    'Su Kien RLS Tat',
    'Su kien dang tat',
    '#ff66c4',
    'chroma_petals',
    'Canh Hoa',
    '2026-12-01T00:00:00Z',
    '2026-12-31T23:59:59Z',
    false,
    '{"id":"ev_rls_disabled"}'::jsonb
  );
insert into public.player_event_progress (
  event_id, user_id, action_counts, points, currency_balance
) values
  (
    'ev_rls_enabled',
    '00000000-0000-0000-0000-000000000001',
    '{"kill_enemies":5}'::jsonb,
    10,
    5
  ),
  (
    'ev_rls_enabled',
    '00000000-0000-0000-0000-000000000002',
    '{"kill_enemies":9}'::jsonb,
    20,
    15
  );
insert into public.gift_codes (code, campaign, rewards, max_total_uses)
values ('RLSCODE2026', 'rls', '{"gold":100}'::jsonb, 10);
insert into public.gift_code_redemptions (code, user_id, status, idempotency_key)
values (
  'RLSCODE2026',
  '00000000-0000-0000-0000-000000000001',
  'delivered',
  '18181818-1818-4818-8818-181818181818'
);
insert into public.gift_code_audit_logs (code, user_id, outcome, reason)
values ('RLSCODE2026', '00000000-0000-0000-0000-000000000001', 'redeemed', 'rls seed');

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
select is(
  (select count(*)::integer from public.player_mailbox),
  1,
  'Alpha can read their own player_mailbox rows'
);
select is(
  (select count(*)::integer from public.player_mailbox where user_id = '00000000-0000-0000-0000-000000000002'),
  0,
  'Alpha cannot read Beta player_mailbox rows'
);
select throws_ok(
  $$insert into public.player_mailbox (user_id, source_kind, title)
    values ('00000000-0000-0000-0000-000000000001', 'system', 'Forged Mail')$$,
  '42501',
  null,
  'Players cannot insert into player_mailbox directly'
);
select throws_ok(
  $$update public.player_mailbox set gold_claimed = true where user_id = '00000000-0000-0000-0000-000000000001'$$,
  '42501',
  null,
  'Players cannot update player_mailbox directly'
);
select throws_ok(
  $$select * from public.mailbox_idempotency_keys$$,
  '42501',
  null,
  'Players cannot read mailbox_idempotency_keys directly'
);
select throws_ok(
  $$select public.send_player_mail(
    '00000000-0000-0000-0000-000000000001',
    'system',
    null,
    'Hacked',
    '',
    '{}'::jsonb,
    null
  )$$,
  '42501',
  null,
  'Players cannot execute send_player_mail RPC directly'
);
select throws_ok(
  $$select public.claim_player_mail_atomic(
    '00000000-0000-0000-0000-000000000001',
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
    1::smallint,
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    'hacked',
    '{}'
  )$$,
  '42501',
  null,
  'Players cannot execute claim_player_mail_atomic RPC directly'
);
select throws_ok(
  $$select public.claim_all_player_mail_atomic(
    '00000000-0000-0000-0000-000000000001',
    1::smallint,
    'ffffffff-ffff-4fff-8fff-ffffffffffff',
    'hacked',
    '{}'
  )$$,
  '42501',
  null,
  'Players cannot execute claim_all_player_mail_atomic RPC directly'
);
select is(
  (select count(*)::integer from public.player_attendance_cycles),
  1,
  'Alpha can read their own player_attendance_cycles rows'
);
select is(
  (select count(*)::integer from public.player_attendance_cycles where user_id = '00000000-0000-0000-0000-000000000002'),
  0,
  'Alpha cannot read Beta player_attendance_cycles rows'
);
select is(
  (select count(*)::integer from public.player_attendance_claims),
  1,
  'Alpha can read their own player_attendance_claims rows'
);
select is(
  (select count(*)::integer from public.player_attendance_claims where user_id = '00000000-0000-0000-0000-000000000002'),
  0,
  'Alpha cannot read Beta player_attendance_claims rows'
);
select throws_ok(
  $$insert into public.player_attendance_claims (
    user_id, cycle_id, day_index, claim_kind, claimed_date_utc7, gold_spent, rewards, idempotency_key
  ) values (
    '00000000-0000-0000-0000-000000000001',
    'beginner_7d',
    2::smallint,
    'daily',
    '2026-12-04',
    0,
    '{}'::jsonb,
    '14141414-1414-4414-8414-141414141414'
  )$$,
  '42501',
  null,
  'Players cannot insert into player_attendance_claims directly'
);
select throws_ok(
  $$select * from public.attendance_idempotency_keys$$,
  '42501',
  null,
  'Players cannot read attendance_idempotency_keys directly'
);
select throws_ok(
  $$select public.get_or_init_attendance_status(
    '00000000-0000-0000-0000-000000000001',
    'beginner_7d'
  )$$,
  '42501',
  null,
  'Players cannot execute get_or_init_attendance_status RPC directly'
);
select throws_ok(
  $$select public.claim_attendance_day_atomic(
    '00000000-0000-0000-0000-000000000001',
    'beginner_7d',
    2::smallint,
    'daily',
    0,
    '{}'::jsonb,
    'Hack',
    '',
    now() + interval '1 day',
    '15151515-1515-4515-8515-151515151515',
    'hacked',
    1::smallint,
    true
  )$$,
  '42501',
  null,
  'Players cannot execute claim_attendance_day_atomic RPC directly'
);
select is(
  (select count(*)::integer from public.live_events),
  1,
  'Alpha can read only enabled live_events'
);
select throws_ok(
  $$insert into public.live_events (
    id, title, subtitle, currency_name, starts_at, ends_at, enabled, definition_json
  ) values (
    'ev_hack', 'Hack', 'Hack', 'Hoa', now(), now() + interval '1 day', true, '{}'::jsonb
  )$$,
  '42501',
  null,
  'Players cannot insert live_events directly'
);
select is(
  (select count(*)::integer from public.player_event_progress),
  1,
  'Alpha can read only own player_event_progress'
);
select is(
  (select count(*)::integer from public.player_event_progress where user_id = '00000000-0000-0000-0000-000000000002'),
  0,
  'Alpha cannot read Beta player_event_progress'
);
select throws_ok(
  $$update public.player_event_progress set points = 9999 where user_id = '00000000-0000-0000-0000-000000000001'$$,
  '42501',
  null,
  'Players cannot update player_event_progress directly'
);
select throws_ok(
  $$select * from public.event_idempotency_keys$$,
  '42501',
  null,
  'Players cannot read event_idempotency_keys directly'
);
select throws_ok(
  $$select * from public.event_logs$$,
  '42501',
  null,
  'Players cannot read event_logs directly'
);
select throws_ok(
  $$select public.record_event_action_atomic(
    '00000000-0000-0000-0000-000000000001',
    'kill_enemies',
    5,
    '{}'::jsonb
  )$$,
  '42501',
  null,
  'Players cannot execute record_event_action_atomic RPC directly'
);
select throws_ok(
  $$select public.claim_event_reward_atomic(
    '00000000-0000-0000-0000-000000000001',
    'ev_rls_enabled',
    'task',
    't1',
    '16161616-1616-4616-8616-161616161616',
    'hack'
  )$$,
  '42501',
  null,
  'Players cannot execute claim_event_reward_atomic RPC directly'
);
select throws_ok(
  $$select public.buy_event_shop_atomic(
    '00000000-0000-0000-0000-000000000001',
    'ev_rls_enabled',
    'offer1',
    1,
    10,
    '17171717-1717-4717-8717-171717171717',
    'hack'
  )$$,
  '42501',
  null,
  'Players cannot execute buy_event_shop_atomic RPC directly'
);
select throws_ok(
  $$select * from public.gift_codes$$,
  '42501',
  null,
  'Players cannot read gift_codes directly'
);
select throws_ok(
  $$insert into public.gift_codes (code, rewards, max_total_uses) values ('HACKCODE', '{"gold":999999}'::jsonb, 1)$$,
  '42501',
  null,
  'Players cannot create gift_codes directly'
);
select throws_ok(
  $$select * from public.gift_code_redemptions$$,
  '42501',
  null,
  'Players cannot read gift_code_redemptions directly'
);
select throws_ok(
  $$select * from public.gift_code_audit_logs$$,
  '42501',
  null,
  'Players cannot read gift_code_audit_logs directly'
);
select throws_ok(
  $$select public.redeem_gift_code_atomic(
    '00000000-0000-0000-0000-000000000001',
    'RLSCODE2026',
    '19191919-1919-4919-8919-191919191919',
    '',
    1::smallint,
    10::smallint
  )$$,
  '42501',
  null,
  'Players cannot execute redeem_gift_code_atomic RPC directly'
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
select is(
  (select count(*)::integer from public.mailbox_messages where recipient_user_id = '00000000-0000-0000-0000-000000000001'),
  0,
  'Beta cannot read Alpha mailbox messages'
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
select is(
  (select count(*)::integer from public.player_loot_state where user_id = '00000000-0000-0000-0000-000000000002'),
  1,
  'Beta can read their own loot pity state'
);
select is(
  (select count(*)::integer from public.player_loot_state where user_id = '00000000-0000-0000-0000-000000000001'),
  0,
  'Beta cannot read Alpha loot pity state'
);
select throws_ok(
  $$update public.player_loot_state set total_rolls = 999 where user_id = '00000000-0000-0000-0000-000000000002'$$,
  '42501',
  null,
  'Players cannot mutate player_loot_state directly'
);
select throws_ok(
  $$select * from public.loot_roll_idempotency$$,
  '42501',
  null,
  'Players cannot read loot roll idempotency directly'
);
select throws_ok(
  $$select * from public.loot_roll_logs$$,
  '42501',
  null,
  'Players cannot read loot roll logs directly'
);
select throws_ok(
  $$select public.commit_player_loot_roll(
    '00000000-0000-0000-0000-000000000002',
    1::smallint,
    '22222222-2222-4222-8222-222222222222',
    'hacked',
    'ruins',
    'boss',
    'boss_the_eraser',
    '{}'::jsonb,
    '[]'::jsonb,
    0,
    0.0
  )$$,
  '42501',
  null,
  'Players cannot execute server loot RPC directly'
);
select throws_ok(
  $$select * from public.trade_sessions$$,
  '42501',
  null,
  'Players cannot read trade_sessions directly'
);
select throws_ok(
  $$select * from public.trade_escrow_holdings$$,
  '42501',
  null,
  'Players cannot read trade_escrow_holdings directly'
);
select throws_ok(
  $$select * from public.trade_idempotency_keys$$,
  '42501',
  null,
  'Players cannot read trade_idempotency_keys directly'
);
select is(
  (select count(*)::integer from public.trade_audit_logs),
  1,
  'Beta can read their own trade audit logs'
);
select throws_ok(
  $$insert into public.trade_audit_logs (
    trade_id, actor_user_id, initiator_id, partner_id, event_type, offer_revision, escrow_status
  ) values (
    '33333333-3333-4333-8333-333333333333',
    '00000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000002',
    'forged', 1, 'settled'
  )$$,
  '42501',
  null,
  'Players cannot mutate trade_audit_logs directly'
);
select throws_ok(
  $$select public.settle_trade_escrow_atomic(
    '33333333-3333-4333-8333-333333333333',
    '00000000-0000-0000-0000-000000000002',
    1::smallint,
    1,
    '55555555-5555-4555-8555-555555555555',
    'hacked'
  )$$,
  '42501',
  null,
  'Players cannot execute server trade escrow RPCs directly'
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true);
select is(
  (select count(*)::integer from public.trade_audit_logs),
  0,
  'Gamma cannot read Alpha/Beta trade audit logs'
);
select throws_ok(
  $$select * from public.guilds$$,
  '42501',
  null,
  'Players cannot read guilds table directly without server API'
);
select throws_ok(
  $$select * from public.guild_members$$,
  '42501',
  null,
  'Players cannot read guild_members directly'
);
select throws_ok(
  $$select * from public.guild_applications$$,
  '42501',
  null,
  'Players cannot read guild_applications directly'
);
select throws_ok(
  $$select * from public.guild_logs$$,
  '42501',
  null,
  'Players cannot read guild_logs directly'
);
select throws_ok(
  $$select * from public.guild_idempotency_keys$$,
  '42501',
  null,
  'Players cannot read guild_idempotency_keys directly'
);
select throws_ok(
  $$select public.create_guild_atomic(
    '00000000-0000-0000-0000-000000000002',
    1::smallint,
    '88888888-8888-4888-8888-888888888888',
    'hacked',
    'Hacked Guild',
    'HACK'
  )$$,
  '42501',
  null,
  'Players cannot execute create_guild_atomic RPC directly'
);
select throws_ok(
  $$select * from public.guild_vault_items$$,
  '42501',
  null,
  'Players cannot read guild_vault_items directly'
);
select throws_ok(
  $$select * from public.guild_vault_logs$$,
  '42501',
  null,
  'Players cannot read guild_vault_logs directly'
);
select throws_ok(
  $$select * from public.guild_missions$$,
  '42501',
  null,
  'Players cannot read guild_missions directly'
);
select throws_ok(
  $$select * from public.guild_vault_idempotency$$,
  '42501',
  null,
  'Players cannot read guild_vault_idempotency directly'
);
select throws_ok(
  $$select public.guild_vault_transfer_atomic(
    '66666666-6666-4666-8666-666666666666',
    '00000000-0000-0000-0000-000000000001',
    1::smallint,
    'withdraw_gold',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'hacked',
    null,
    null,
    1,
    false,
    true,
    500,
    'Hacker'
  )$$,
  '42501',
  null,
  'Players cannot execute guild_vault_transfer_atomic RPC directly'
);
select throws_ok(
  $$select public.claim_guild_mission_atomic(
    '66666666-6666-4666-8666-666666666666',
    '00000000-0000-0000-0000-000000000001',
    'daily',
    '2026-12-04',
    'daily_kill_enemies',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'hacked',
    40
  )$$,
  '42501',
  null,
  'Players cannot execute claim_guild_mission_atomic RPC directly'
);

set local role service_role;
select is(
  (select count(*)::integer from public.profiles),
  3,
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
select is(
  (select count(*)::integer from public.player_loot_state),
  2,
  'Trusted game server can read player loot state'
);
select is(
  (select count(*)::integer from public.loot_roll_logs),
  2,
  'Trusted game server can read loot roll audit logs'
);
select is(
  (select count(*)::integer from public.trade_sessions),
  1,
  'Trusted game server can read trade sessions'
);
select is(
  (select count(*)::integer from public.trade_escrow_holdings),
  1,
  'Trusted game server can read trade escrow holdings'
);
select is(
  (select count(*)::integer from public.trade_audit_logs),
  1,
  'Trusted game server can read trade audit logs'
);
select is(
  (select count(*)::integer from public.guilds),
  1,
  'Trusted game server can read guilds'
);
select is(
  (select count(*)::integer from public.guild_members),
  1,
  'Trusted game server can read guild_members'
);
select is(
  (select count(*)::integer from public.guild_logs),
  1,
  'Trusted game server can read guild_logs'
);
select is(
  (select count(*)::integer from public.guild_vault_items),
  1,
  'Trusted game server can read guild_vault_items'
);
select is(
  (select count(*)::integer from public.guild_vault_logs),
  1,
  'Trusted game server can read guild_vault_logs'
);
select is(
  (select count(*)::integer from public.guild_missions),
  1,
  'Trusted game server can read guild_missions'
);
select is(
  (select count(*)::integer from public.player_mailbox),
  2,
  'Trusted game server can read player_mailbox'
);
select is(
  (select count(*)::integer from public.mailbox_idempotency_keys),
  1,
  'Trusted game server can read mailbox_idempotency_keys'
);
select is(
  (select count(*)::integer from public.player_attendance_cycles),
  2,
  'Trusted game server can read player_attendance_cycles'
);
select is(
  (select count(*)::integer from public.player_attendance_claims),
  2,
  'Trusted game server can read player_attendance_claims'
);
select is(
  (select count(*)::integer from public.live_events),
  2,
  'Trusted game server can read all live_events'
);
select is(
  (select count(*)::integer from public.player_event_progress),
  2,
  'Trusted game server can read player_event_progress'
);
select is(
  (select count(*)::integer from public.gift_codes),
  1,
  'Trusted game server can read gift_codes'
);
select is(
  (select count(*)::integer from public.gift_code_redemptions),
  1,
  'Trusted game server can read gift_code_redemptions'
);
select is(
  (select count(*)::integer from public.gift_code_audit_logs),
  1,
  'Trusted game server can read gift_code_audit_logs'
);

select * from finish();
rollback;
