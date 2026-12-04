import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  canAssignTargetRole,
  canManageTargetRole,
  DAILY_VAULT_LIMITS,
  getGuildBuffs,
  getGuildMaxMembers,
  GUILD_CREATE_COST_GOLD,
  GUILD_CREATE_MIN_LEVEL,
  GUILD_LEVEL_TABLE,
  GUILD_NAME_REGEX,
  GUILD_PERMISSIONS,
  GUILD_ROLE_RANK,
  GUILD_TAG_REGEX,
  hasGuildPermission,
  validateGuildName,
  validateGuildTag,
  type GuildPermission,
  type GuildRole,
} from "../src/data/guildConfig";
import {
  GuildService,
  GuildServiceError,
  MemoryGuildStore,
  type GuildNotificationEvent,
} from "../server/guildService";
import { GuildApiError, GuildClient } from "../src/net/guildClient";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const tests: { name: string; fn: () => void | Promise<void> }[] = [];
function runTest(name: string, fn: () => void | Promise<void>) {
  tests.push({ name, fn });
}

async function expectGuildError(
  promise: Promise<unknown>,
  expectedStatus: number,
  expectedCode?: string
): Promise<GuildServiceError> {
  try {
    await promise;
    assert.fail(`Expected GuildServiceError(${expectedStatus}, ${expectedCode ?? "*"})`);
  } catch (err) {
    assert.ok(err instanceof GuildServiceError, `Expected GuildServiceError, got ${String(err)}`);
    assert.equal(err.statusCode, expectedStatus, `Unexpected statusCode: ${err.message}`);
    if (expectedCode) {
      assert.equal(err.code, expectedCode, `Unexpected error code: ${err.code} (${err.message})`);
    }
    return err;
  }
}

runTest("guildConfig: roles, permissions matrix, hierarchy helpers, regexes, level buffs & vault limits", () => {
  assert.deepEqual(GUILD_ROLE_RANK, { leader: 4, officer: 3, veteran: 2, member: 1 });
  assert.equal(GUILD_CREATE_MIN_LEVEL, 5);
  assert.equal(GUILD_CREATE_COST_GOLD, 500);

  const expectedPerms: Record<GuildRole, Set<GuildPermission>> = {
    member: new Set(["vault_deposit", "guild_chat"]),
    veteran: new Set(["invite", "vault_deposit", "vault_withdraw", "guild_chat"]),
    officer: new Set([
      "invite",
      "approve_application",
      "kick",
      "promote_demote",
      "edit_settings",
      "vault_deposit",
      "vault_withdraw",
      "claim_mission",
      "guild_chat",
    ]),
    leader: new Set(GUILD_PERMISSIONS),
  };

  for (const role of ["member", "veteran", "officer", "leader"] as const) {
    for (const perm of GUILD_PERMISSIONS) {
      assert.equal(
        hasGuildPermission(role, perm),
        expectedPerms[role].has(perm),
        `Permission mismatch for ${role}.${perm}`
      );
    }
  }

  // Strict management rank boundary checks
  assert.equal(canManageTargetRole("leader", "officer"), true);
  assert.equal(canManageTargetRole("leader", "veteran"), true);
  assert.equal(canManageTargetRole("leader", "member"), true);
  assert.equal(canManageTargetRole("leader", "leader"), false);

  assert.equal(canManageTargetRole("officer", "veteran"), true);
  assert.equal(canManageTargetRole("officer", "member"), true);
  assert.equal(canManageTargetRole("officer", "officer"), false);
  assert.equal(canManageTargetRole("officer", "leader"), false);

  assert.equal(canManageTargetRole("veteran", "member"), false);
  assert.equal(canManageTargetRole("member", "member"), false);

  // Role assignment boundaries
  assert.equal(canAssignTargetRole("officer", "member", "veteran"), true);
  assert.equal(canAssignTargetRole("officer", "veteran", "member"), true);
  assert.equal(canAssignTargetRole("officer", "veteran", "officer"), false);
  assert.equal(canAssignTargetRole("officer", "member", "leader"), false);
  assert.equal(canAssignTargetRole("leader", "veteran", "officer"), true);
  assert.equal(canAssignTargetRole("leader", "officer", "member"), true);
  assert.equal(canAssignTargetRole("leader", "officer", "leader"), false);

  // Name & tag validation
  assert.equal(validateGuildName("  Hội   Ánh   Sáng  ").normalized, "Hội Ánh Sáng");
  assert.equal(validateGuildName("  Hội   Ánh   Sáng  ").valid, true);
  assert.equal(GUILD_NAME_REGEX.test("ABC"), true);
  assert.equal(validateGuildName("AB").valid, false);
  assert.equal(validateGuildName("A".repeat(25)).valid, false);
  assert.equal(validateGuildName("<script>alert(1)</script>").valid, false);

  assert.equal(validateGuildTag(" px01 ").normalized, "PX01");
  assert.equal(validateGuildTag(" px01 ").valid, true);
  assert.equal(GUILD_TAG_REGEX.test("PX01"), true);
  assert.equal(GUILD_TAG_REGEX.test("px01"), false);
  assert.equal(validateGuildTag("A").valid, false);
  assert.equal(validateGuildTag("TOOLONG").valid, false);
  assert.equal(validateGuildTag("A-1").valid, false);

  // Level table 1..20 & passive buffs
  assert.equal(GUILD_LEVEL_TABLE.length, 20);
  for (let i = 0; i < GUILD_LEVEL_TABLE.length; i++) {
    const entry = GUILD_LEVEL_TABLE[i];
    assert.equal(entry.level, i + 1);
    assert.equal(entry.maxMembers, 20 + i * 2);
    assert.equal(getGuildMaxMembers(entry.level), entry.maxMembers);
    assert.ok(entry.vaultCapacity >= 40 && entry.vaultCapacity <= 80);
    if (i > 0) {
      const prev = GUILD_LEVEL_TABLE[i - 1];
      assert.ok(entry.totalXpRequired > prev.totalXpRequired);
      assert.ok(entry.buffs.xpBonusPct > prev.buffs.xpBonusPct);
      assert.ok(entry.buffs.goldBonusPct > prev.buffs.goldBonusPct);
      assert.ok(entry.buffs.luckBonusPct >= prev.buffs.luckBonusPct);
    }
  }

  // Vault daily limits per role
  assert.equal(DAILY_VAULT_LIMITS.member.itemsPerDay, 0);
  assert.equal(DAILY_VAULT_LIMITS.member.goldPerDay, 0);
  assert.ok(DAILY_VAULT_LIMITS.veteran.itemsPerDay > 0);
  assert.ok(DAILY_VAULT_LIMITS.officer.itemsPerDay > DAILY_VAULT_LIMITS.veteran.itemsPerDay);
  assert.ok(DAILY_VAULT_LIMITS.leader.itemsPerDay > DAILY_VAULT_LIMITS.officer.itemsPerDay);
});

runTest("createGuild: level/gold requirements, unique name/tag, idempotency replay, and atomic concurrency", async () => {
  const store = new MemoryGuildStore();
  const events: GuildNotificationEvent[] = [];
  const service = new GuildService({
    store,
    onNotification: (e) => events.push(e),
  });

  const lowLevelId = randomUUID();
  const poorId = randomUUID();
  const leaderId = randomUUID();
  const rivalId = randomUUID();

  store.seedPlayer(lowLevelId, "Lowbie", { level: 4, gold: 2000 });
  store.seedPlayer(poorId, "PoorHero", { level: 10, gold: 499 });
  store.seedPlayer(leaderId, "AlphaLeader", { level: 12, gold: 1500 });
  store.seedPlayer(rivalId, "RivalHero", { level: 15, gold: 1200 });

  // Level < 5 rejected without touching gold
  await expectGuildError(
    service.createGuild({
      userId: lowLevelId,
      idempotencyKey: randomUUID(),
      name: "Low Guild",
      tag: "LOW",
    }),
    403,
    "guild_level_too_low"
  );
  assert.equal((await store.getPlayerSave(lowLevelId))?.save.player.gold, 2000);

  // Gold < 500 rejected without touching gold
  await expectGuildError(
    service.createGuild({
      userId: poorId,
      idempotencyKey: randomUUID(),
      name: "Poor Guild",
      tag: "POOR",
    }),
    400,
    "insufficient_gold"
  );
  assert.equal((await store.getPlayerSave(poorId))?.save.player.gold, 499);

  // Non-UUID idempotency key rejected
  await expectGuildError(
    service.createGuild({
      userId: leaderId,
      idempotencyKey: "not-a-uuid",
      name: "Aurora Knights",
      tag: "AUR",
    }),
    400,
    "invalid_uuid"
  );

  // Happy path create + idempotent replay (must NOT deduct 500G twice)
  const createKey = randomUUID();
  const created = await service.createGuild({
    userId: leaderId,
    idempotencyKey: createKey,
    name: "  Aurora   Knights ",
    tag: "aur",
    joinMode: "approval",
    minLevel: 3,
    motd: "Welcome!",
  });

  assert.equal(created.guild.name, "Aurora Knights");
  assert.equal(created.guild.tag, "AUR");
  assert.equal(created.member.role, "leader");
  assert.equal(created.saveRecord.save.player.gold, 1000);
  assert.equal(created.saveRecord.version, 2);

  const replayed = await service.createGuild({
    userId: leaderId,
    idempotencyKey: createKey,
    name: "Aurora Knights",
    tag: "AUR",
    joinMode: "approval",
    minLevel: 3,
    motd: "Welcome!",
  });
  assert.equal(replayed.guild.id, created.guild.id);
  assert.equal(replayed.saveRecord.save.player.gold, 1000);
  assert.equal(replayed.saveRecord.version, 2);
  assert.equal((await store.getPlayerSave(leaderId))?.save.player.gold, 1000);

  // Reusing same Idempotency-Key with different payload -> 409
  await expectGuildError(
    service.createGuild({
      userId: leaderId,
      idempotencyKey: createKey,
      name: "Different Name",
      tag: "DIFF",
    }),
    409,
    "idempotency_key_reused"
  );

  // Case-insensitive unique name & tag enforcement
  await expectGuildError(
    service.createGuild({
      userId: rivalId,
      idempotencyKey: randomUUID(),
      name: "aurora knights",
      tag: "NEW1",
    }),
    409,
    "guild_name_taken"
  );
  await expectGuildError(
    service.createGuild({
      userId: rivalId,
      idempotencyKey: randomUUID(),
      name: "Other Guild",
      tag: "aur",
    }),
    409,
    "guild_tag_taken"
  );
  assert.equal((await store.getPlayerSave(rivalId))?.save.player.gold, 1200);

  // Concurrent duplicate creation race by same player -> only 1 can succeed, gold deducted once
  const raceUser = randomUUID();
  store.seedPlayer(raceUser, "RacePlayer", { level: 10, gold: 1000 });
  const [raceA, raceB] = await Promise.allSettled([
    service.createGuild({
      userId: raceUser,
      idempotencyKey: randomUUID(),
      name: "Race Guild One",
      tag: "RG1",
    }),
    service.createGuild({
      userId: raceUser,
      idempotencyKey: randomUUID(),
      name: "Race Guild Two",
      tag: "RG2",
    }),
  ]);
  const fulfilled = [raceA, raceB].filter((r) => r.status === "fulfilled");
  const rejected = [raceA, raceB].filter((r) => r.status === "rejected");
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal((await store.getPlayerSave(raceUser))?.save.player.gold, 500);
  assert.ok(events.some((e) => e.type === "guild_created" && e.guildId === created.guild.id));
});

runTest("membership & join modes: search, open/approval/invite_only, minLevel, full capacity, expiry, 1-guild rule", async () => {
  let nowMs = Date.UTC(2026, 11, 4, 10, 0, 0);
  const store = new MemoryGuildStore({ now: () => nowMs });
  const service = new GuildService({ store, now: () => nowMs });

  const leaderA = randomUUID();
  const officerA = randomUUID();
  const veteranA = randomUUID();
  const memberA = randomUUID();
  const outsider = randomUUID();
  const lowbie = randomUUID();
  const leaderB = randomUUID();

  store.seedPlayer(leaderA, "LeaderA", { level: 20, gold: 2000 });
  store.seedPlayer(officerA, "OfficerA", { level: 15, gold: 1000 });
  store.seedPlayer(veteranA, "VeteranA", { level: 12, gold: 1000 });
  store.seedPlayer(memberA, "MemberA", { level: 10, gold: 1000 });
  store.seedPlayer(outsider, "Outsider", { level: 10, gold: 1000 });
  store.seedPlayer(lowbie, "LowLevelJoiner", { level: 2, gold: 500 });
  store.seedPlayer(leaderB, "LeaderB", { level: 15, gold: 2000 });

  const gA = await service.createGuild({
    userId: leaderA,
    idempotencyKey: randomUUID(),
    name: "Crimson Dawn",
    tag: "CRMN",
    joinMode: "open",
    minLevel: 5,
  });
  const gB = await service.createGuild({
    userId: leaderB,
    idempotencyKey: randomUUID(),
    name: "Shadow Pact",
    tag: "SHDW",
    joinMode: "invite_only",
    minLevel: 5,
  });

  // Search filters
  assert.equal((await service.searchGuilds({ query: "crmn" })).length, 1);
  assert.equal((await service.searchGuilds({ joinMode: "invite_only" })).length, 1);

  // Level gate on open guild
  await expectGuildError(
    service.applyToGuild({ userId: lowbie, guildId: gA.guild.id }),
    403,
    "player_level_too_low"
  );

  // Open join works immediately
  const joinedOpen = await service.applyToGuild({ userId: officerA, guildId: gA.guild.id });
  assert.equal(joinedOpen.joined, true);
  assert.equal(joinedOpen.member?.role, "member");

  // 1-guild-per-user enforced
  await expectGuildError(
    service.applyToGuild({ userId: officerA, guildId: gB.guild.id }),
    409,
    "already_in_guild"
  );

  // Switch guild A to approval mode
  await service.promoteOrDemoteMember({
    actorId: leaderA,
    guildId: gA.guild.id,
    targetUserId: officerA,
    nextRole: "officer",
  });
  await service.updateSettings({
    actorId: officerA,
    guildId: gA.guild.id,
    joinMode: "approval",
  });

  // Approval flow: apply -> member/veteran cannot approve -> officer declines -> re-apply -> officer approves
  const app1 = await service.applyToGuild({
    userId: memberA,
    guildId: gA.guild.id,
    message: "Please accept me",
  });
  assert.equal(app1.joined, false);
  assert.equal(app1.status, "pending");
  assert.ok(app1.application);

  await expectGuildError(
    service.reviewApplication({
      actorId: memberA,
      guildId: gA.guild.id,
      applicationId: app1.application.id,
      approve: true,
    }),
    403,
    "forbidden"
  );

  const declinedApp = await service.reviewApplication({
    actorId: officerA,
    guildId: gA.guild.id,
    applicationId: app1.application.id,
    approve: false,
  });
  assert.equal(declinedApp.approved, false);
  assert.equal(declinedApp.application.status, "declined");

  const app2 = await service.applyToGuild({ userId: memberA, guildId: gA.guild.id });
  assert.ok(app2.application);
  const approvedApp = await service.reviewApplication({
    actorId: officerA,
    guildId: gA.guild.id,
    applicationId: app2.application.id,
    approve: true,
  });
  assert.equal(approvedApp.approved, true);
  assert.equal(approvedApp.member?.role, "member");

  // Invite-only blocks apply
  await expectGuildError(
    service.applyToGuild({ userId: outsider, guildId: gB.guild.id }),
    403,
    "guild_invite_only"
  );

  // Member cannot invite; veteran can invite
  await service.applyToGuild({ userId: veteranA, guildId: gA.guild.id }).catch(() => undefined);
  // Invite veteranA via leaderA since guild A is approval
  const invVet = await service.invitePlayer({
    actorId: officerA,
    guildId: gA.guild.id,
    targetUsername: "VeteranA",
  });
  await service.respondToInvite({ userId: veteranA, applicationId: invVet.id, accept: true });
  await service.promoteOrDemoteMember({
    actorId: officerA,
    guildId: gA.guild.id,
    targetUserId: veteranA,
    nextRole: "veteran",
  });

  // Member CANNOT invite
  await expectGuildError(
    service.invitePlayer({
      actorId: memberA,
      guildId: gA.guild.id,
      targetUserId: outsider,
    }),
    403,
    "forbidden"
  );

  // Veteran CAN invite; check decline + expiry + accept
  const inv1 = await service.invitePlayer({
    actorId: veteranA,
    guildId: gA.guild.id,
    targetUserId: outsider,
  });
  assert.equal((await service.getPlayerInvites(outsider)).length, 1);
  const decl = await service.respondToInvite({
    userId: outsider,
    applicationId: inv1.id,
    accept: false,
  });
  assert.equal(decl.accepted, false);

  const inv2 = await service.invitePlayer({
    actorId: veteranA,
    guildId: gA.guild.id,
    targetUserId: outsider,
  });
  // Advance time past 7d expiry -> 410 expired
  nowMs += 8 * 24 * 60 * 60 * 1000;
  await expectGuildError(
    service.respondToInvite({ userId: outsider, applicationId: inv2.id, accept: true }),
    410,
    "invite_expired"
  );

  // Re-invite & verify full capacity enforcement (Lv1 maxMembers = 20)
  await service.updateSettings({ actorId: leaderA, guildId: gA.guild.id, joinMode: "open" });
  for (let i = 5; i <= 20; i++) {
    const uid = randomUUID();
    store.seedPlayer(uid, `Filler_${i}`, { level: 10, gold: 100 });
    const res = await service.applyToGuild({ userId: uid, guildId: gA.guild.id });
    assert.equal(res.joined, true);
  }
  const fullDetails = await service.getGuildDetails(gA.guild.id, leaderA);
  assert.equal(fullDetails?.guild.memberCount, 20);
  assert.equal(fullDetails?.guild.maxMembers, 20);

  await expectGuildError(
    service.applyToGuild({ userId: outsider, guildId: gA.guild.id }),
    409,
    "guild_full"
  );
  await expectGuildError(
    service.invitePlayer({ actorId: leaderA, guildId: gA.guild.id, targetUserId: outsider }),
    409,
    "guild_full"
  );
});

runTest("hierarchy, kick, promote/demote, settings, leader transfer, leave & disband", async () => {
  const store = new MemoryGuildStore();
  const service = new GuildService({ store });

  const leader = randomUUID();
  const officer1 = randomUUID();
  const officer2 = randomUUID();
  const veteran = randomUUID();
  const member = randomUUID();

  store.seedPlayer(leader, "GuildBoss", { level: 20, gold: 2000 });
  store.seedPlayer(officer1, "OfficerOne", { level: 15, gold: 500 });
  store.seedPlayer(officer2, "OfficerTwo", { level: 15, gold: 500 });
  store.seedPlayer(veteran, "VetHero", { level: 10, gold: 500 });
  store.seedPlayer(member, "Newbie", { level: 6, gold: 500 });

  const { guild } = await service.createGuild({
    userId: leader,
    idempotencyKey: randomUUID(),
    name: "Iron Bastion",
    tag: "IRON",
    joinMode: "open",
  });

  await service.applyToGuild({ userId: officer1, guildId: guild.id });
  await service.applyToGuild({ userId: officer2, guildId: guild.id });
  await service.applyToGuild({ userId: veteran, guildId: guild.id });
  await service.applyToGuild({ userId: member, guildId: guild.id });

  await service.promoteOrDemoteMember({
    actorId: leader,
    guildId: guild.id,
    targetUserId: officer1,
    nextRole: "officer",
  });
  await service.promoteOrDemoteMember({
    actorId: leader,
    guildId: guild.id,
    targetUserId: officer2,
    nextRole: "officer",
  });
  await service.promoteOrDemoteMember({
    actorId: officer1,
    guildId: guild.id,
    targetUserId: veteran,
    nextRole: "veteran",
  });

  // Member & Veteran cannot promote/demote, kick, or edit settings
  await expectGuildError(
    service.promoteOrDemoteMember({
      actorId: veteran,
      guildId: guild.id,
      targetUserId: member,
      nextRole: "veteran",
    }),
    403,
    "forbidden"
  );
  await expectGuildError(
    service.kickMember({ actorId: veteran, guildId: guild.id, targetUserId: member }),
    403,
    "forbidden"
  );
  await expectGuildError(
    service.updateSettings({ actorId: veteran, guildId: guild.id, motd: "Hacked" }),
    403,
    "forbidden"
  );

  // Officer CANNOT kick or demote another Officer or Leader, nor promote to Officer/Leader
  await expectGuildError(
    service.kickMember({ actorId: officer1, guildId: guild.id, targetUserId: officer2 }),
    403,
    "insufficient_rank"
  );
  await expectGuildError(
    service.kickMember({ actorId: officer1, guildId: guild.id, targetUserId: leader }),
    403,
    "insufficient_rank"
  );
  await expectGuildError(
    service.promoteOrDemoteMember({
      actorId: officer1,
      guildId: guild.id,
      targetUserId: officer2,
      nextRole: "member",
    }),
    403,
    "insufficient_rank"
  );
  await expectGuildError(
    service.promoteOrDemoteMember({
      actorId: officer1,
      guildId: guild.id,
      targetUserId: veteran,
      nextRole: "officer",
    }),
    403,
    "insufficient_rank"
  );
  await expectGuildError(
    service.promoteOrDemoteMember({
      actorId: leader,
      guildId: guild.id,
      targetUserId: officer1,
      nextRole: "leader",
    }),
    400,
    "use_transfer_leader"
  );

  // Officer CAN demote veteran -> member and kick member
  await service.promoteOrDemoteMember({
    actorId: officer1,
    guildId: guild.id,
    targetUserId: veteran,
    nextRole: "member",
  });
  await service.kickMember({
    actorId: officer1,
    guildId: guild.id,
    targetUserId: member,
    reason: "Inactive",
  });
  assert.equal(await service.getPlayerGuild(member), null);

  // Non-leader cannot transfer leadership or disband
  await expectGuildError(
    service.transferLeadership({
      actorId: officer1,
      guildId: guild.id,
      targetUserId: officer2,
      idempotencyKey: randomUUID(),
    }),
    403,
    "forbidden"
  );
  await expectGuildError(
    service.disbandGuild({
      actorId: officer1,
      guildId: guild.id,
      idempotencyKey: randomUUID(),
    }),
    403,
    "forbidden"
  );

  // Leader CANNOT leave while other members exist
  await expectGuildError(
    service.leaveGuild({ userId: leader, guildId: guild.id }),
    409,
    "leader_must_transfer_or_disband"
  );

  // Leader transfers leadership (idempotent) -> old leader becomes officer and CAN now leave
  const transferKey = randomUUID();
  const transferRes = await service.transferLeadership({
    actorId: leader,
    guildId: guild.id,
    targetUserId: officer1,
    idempotencyKey: transferKey,
  });
  assert.equal(transferRes.newLeaderId, officer1);
  const transferReplay = await service.transferLeadership({
    actorId: leader,
    guildId: guild.id,
    targetUserId: officer1,
    idempotencyKey: transferKey,
  });
  assert.deepEqual(transferReplay, transferRes);

  const afterTransfer = await service.getGuildDetails(guild.id, leader);
  assert.equal(afterTransfer?.guild.leaderId, officer1);
  assert.equal(afterTransfer?.myRole, "officer");

  const leftOldLeader = await service.leaveGuild({ userId: leader, guildId: guild.id });
  assert.equal(leftOldLeader.disbanded, false);

  // New leader disbands guild (idempotent)
  const disbandKey = randomUUID();
  const disbandRes = await service.disbandGuild({
    actorId: officer1,
    guildId: guild.id,
    idempotencyKey: disbandKey,
  });
  assert.equal(disbandRes.disbanded, true);
  const disbandReplay = await service.disbandGuild({
    actorId: officer1,
    guildId: guild.id,
    idempotencyKey: disbandKey,
  });
  assert.equal(disbandReplay.disbanded, true);
  assert.equal(await service.getGuildDetails(guild.id), null);
  assert.equal(await service.getPlayerGuild(officer2), null);

  // Solo leader leaving last-member guild disbands automatically
  const solo = await service.createGuild({
    userId: leader,
    idempotencyKey: randomUUID(),
    name: "Solo Wolf",
    tag: "SOLO",
  });
  const soloLeave = await service.leaveGuild({ userId: leader, guildId: solo.guild.id });
  assert.equal(soloLeave.disbanded, true);
  assert.equal(await service.getGuildDetails(solo.guild.id), null);
});

runTest("addGuildContribution: XP level-up, buffs, member stats, notifications & audit logs", async () => {
  const store = new MemoryGuildStore();
  const notifications: GuildNotificationEvent[] = [];
  const service = new GuildService({ store, onNotification: (e) => notifications.push(e) });

  const leader = randomUUID();
  const ally = randomUUID();
  const outsider = randomUUID();

  store.seedPlayer(leader, "StarLeader", { level: 15, gold: 3000 });
  store.seedPlayer(ally, "StarAlly", { level: 10, gold: 500 });
  store.seedPlayer(outsider, "OutsiderWatcher", { level: 10, gold: 500 });

  const { guild } = await service.createGuild({
    userId: leader,
    idempotencyKey: randomUUID(),
    name: "Starlight Order",
    tag: "STAR",
    joinMode: "open",
  });
  await service.applyToGuild({ userId: ally, guildId: guild.id });

  const lvl1Buffs = getGuildBuffs(1);
  const contrib = await service.addGuildContribution({
    guildId: guild.id,
    userId: ally,
    xpDelta: 2500, // Lv 1 (0) -> Lv 2 (1000) -> Lv 3 (2500)
    goldDelta: 750,
    reason: "weekly_boss_mission",
  });

  assert.equal(contrib.previousLevel, 1);
  assert.equal(contrib.newLevel, 3);
  assert.equal(contrib.leveledUp, true);
  assert.equal(contrib.guild.maxMembers, 24);
  assert.equal(contrib.guild.goldTreasury, 750);
  assert.ok(contrib.buffs.xpBonusPct > lvl1Buffs.xpBonusPct);
  assert.ok(contrib.buffs.goldBonusPct > lvl1Buffs.goldBonusPct);
  assert.ok(contrib.buffs.luckBonusPct > lvl1Buffs.luckBonusPct);

  const details = await service.getGuildDetails(guild.id, leader);
  const allyRow = details?.members.find((m) => m.userId === ally);
  assert.equal(allyRow?.contributionXp, 2500);
  assert.equal(allyRow?.contributionGold, 750);

  const levelUpNotice = notifications.find((n) => n.type === "guild_level_up");
  assert.ok(levelUpNotice);
  assert.ok(levelUpNotice.targetUserIds.includes(leader));
  assert.ok(levelUpNotice.targetUserIds.includes(ally));

  // Audit logs restricted to members
  await expectGuildError(
    service.getGuildLogs({ actorId: outsider, guildId: guild.id }),
    403,
    "forbidden"
  );
  const logs = await service.getGuildLogs({ actorId: ally, guildId: guild.id });
  const actions = new Set(logs.map((l) => l.action));
  assert.ok(actions.has("guild_created"));
  assert.ok(actions.has("member_joined"));
  assert.ok(actions.has("guild_contribution"));
  assert.ok(actions.has("guild_level_up"));
});

runTest("GuildClient: Bearer auth, Idempotency-Key UUID, save sync hook, vault/missions/rankings/logs & errors", async () => {
  const calls: { url: string; method: string; auth: string | null; idempotencyKey: string | null }[] = [];
  const syncedVersions: number[] = [];

  const mockSave = {
    version: 3,
    savedAt: 1,
    classId: "prism_knight" as const,
    player: { x: 0, y: 0, hp: 100, level: 8, xp: 0, xpNext: 100, gold: 400, overdrive: 0, respawnWaypointId: "wp_town" },
    equipment: {},
    bag: [],
    unlockedWaypoints: ["wp_town"],
    openedChests: [],
    quests: {},
    stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0 },
  };

  const mockFetch: typeof fetch = async (input, init) => {
    const url = input instanceof URL ? input.toString() : String(input);
    const headers = new Headers(init?.headers);
    calls.push({
      url,
      method: init?.method ?? "GET",
      auth: headers.get("Authorization"),
      idempotencyKey: headers.get("Idempotency-Key"),
    });

    if (url.endsWith("/api/guilds") && init?.method === "POST") {
      return new Response(
        JSON.stringify({
          guild: { id: "g1", name: "Prism", tag: "PRM", level: 1, xp: 0 },
          member: { guildId: "g1", userId: "u1", username: "Hero", role: "leader" },
          buffs: { xpBonusPct: 2, goldBonusPct: 1, luckBonusPct: 1 },
          save: mockSave,
          version: 7,
          updatedAt: "2026-12-04T10:00:00Z",
        }),
        { status: 201 }
      );
    }
    if (url.includes("/api/guilds/rankings")) {
      return new Response(JSON.stringify({ rankings: [{ rank: 1, guildId: "g1", name: "Prism", tag: "PRM" }] }), {
        status: 200,
      });
    }
    if (url.endsWith("/api/guilds/g1/vault") && init?.method === "POST") {
      return new Response(
        JSON.stringify({
          vault: { guildId: "g1", capacity: 40, goldTreasury: 200, items: [] },
          save: mockSave,
          version: 8,
          updatedAt: "2026-12-04T10:01:00Z",
        }),
        { status: 200 }
      );
    }
    if (url.endsWith("/api/guilds/g1/missions")) {
      return new Response(
        JSON.stringify({
          guildId: "g1",
          periodKeys: { daily: "2026-12-04", weekly: "2026-W49" },
          missions: [],
        }),
        { status: 200 }
      );
    }
    if (url.includes("/api/guilds/g1/logs")) {
      return new Response(JSON.stringify({ logs: [{ id: "l1", action: "guild_created" }] }), { status: 200 });
    }
    if (url.includes("/api/guilds/bad")) {
      return new Response(JSON.stringify({ error: "Not found", code: "guild_not_found" }), { status: 404 });
    }
    return new Response(JSON.stringify({ guilds: [] }), { status: 200 });
  };

  const guestClient = new GuildClient(null, mockFetch, "https://api.example.test");
  await assert.rejects(
    () => guestClient.createGuild({ name: "Test", tag: "TST" }),
    (err: unknown) => err instanceof GuildApiError && err.status === 401
  );
  // Public rankings work without auth token
  const rankings = await guestClient.getRankings(10);
  assert.equal(rankings.length, 1);

  const authClient = new GuildClient(
    { accessToken: async () => "test-jwt-access-token" },
    mockFetch,
    "https://api.example.test",
    (sync) => syncedVersions.push(sync.version)
  );
  await authClient.createGuild({ name: "Prism", tag: "PRM" });
  await authClient.depositVaultGold("g1", 200);
  await authClient.getMissions("g1");
  const logs = await authClient.getLogs("g1", { limit: 10 });
  assert.equal(logs.length, 1);

  assert.deepEqual(syncedVersions, [7, 8]);

  const mutationCalls = calls.filter((c) => c.method === "POST");
  assert.equal(mutationCalls.length, 2);
  for (const call of mutationCalls) {
    assert.equal(call.auth, "Bearer test-jwt-access-token");
    assert.ok(call.idempotencyKey && UUID_REGEX.test(call.idempotencyKey));
  }

  await assert.rejects(
    () => authClient.getGuildDetails("bad"),
    (err: unknown) => err instanceof GuildApiError && err.status === 404 && err.code === "guild_not_found"
  );
});

runTest("SQL migration: RLS, anon/authenticated revoke, service_role grants, SECURITY DEFINER RPCs & FOR UPDATE", () => {
  const sqlPath = path.resolve("supabase/migrations/20261204101000_phase3_guilds_core.sql");
  const sql = readFileSync(sqlPath, "utf8");

  for (const table of [
    "public.guilds",
    "public.guild_members",
    "public.guild_applications",
    "public.guild_logs",
    "public.guild_idempotency_keys",
  ]) {
    assert.ok(sql.includes(`create table ${table}`), `Missing table ${table}`);
    assert.ok(
      sql.includes(`alter table ${table} enable row level security`),
      `Missing RLS on ${table}`
    );
  }
  assert.ok(sql.includes("guilds_name_lower_unique"), "Missing lower(name) unique index");
  assert.ok(sql.includes("guilds_tag_lower_unique"), "Missing lower(tag) unique index");
  assert.ok(sql.includes("from public, anon, authenticated"), "Missing revoke from anon, authenticated");
  assert.ok(sql.includes("to service_role"), "Missing grant to service_role");
  assert.ok(sql.includes("create or replace function public.create_guild_atomic"));
  assert.ok(sql.includes("create or replace function public.transfer_guild_leader_atomic"));
  assert.ok(sql.includes("create or replace function public.disband_guild_atomic"));
  assert.ok(sql.includes("security definer"));
  assert.ok(sql.includes("set search_path = public, pg_temp"));
  assert.ok(sql.includes("for update"));
  assert.ok(sql.includes("version = v_save.version + 1"));
});

export async function runPhase3GuildCoreTests(): Promise<string[]> {
  const results: string[] = [];
  for (const t of tests) {
    await t.fn();
    results.push(`PASS · Phase 3.6 Guild Core (${t.name})`);
  }
  return results;
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv.some((arg) => arg.includes("phase3GuildCoreTests"));

if (isDirectExecution) {
  runPhase3GuildCoreTests()
    .then((lines) => {
      for (const line of lines) console.log(line);
      console.log(`\n${lines.length}/${tests.length} Phase 3 Guild Core tests passed.`);
    })
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    });
}
