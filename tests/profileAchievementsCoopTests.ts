import assert from "node:assert/strict";
import {
  ACHIEVEMENTS,
  DEFAULT_PLAYER_PROFILE,
  FINISHER_FX_CATALOG,
  NAMEPLATE_FX_CATALOG,
  PROFILE_AVATARS,
  PROFILE_BANNERS,
  TRAIL_FX_CATALOG,
  computeTotalHonorPoints,
  getHonorRankInfo,
  isAvatarUnlocked,
  isBannerUnlocked,
  isDefaultPlayerProfile,
  isNameplateFxUnlocked,
  isTrailFxUnlocked,
  sanitizeAchievementCounters,
  sanitizePlayerProfile,
  sanitizeProfileAboutMe,
  sanitizeProfileTagname,
  sanitizeUnlockedAchievements,
  type AchievementEvalContext,
} from "../src/data/achievements";
import { HeroTrailSystem } from "../src/graphics/profileCosmeticsRenderer";
import { sanitizeSaveData } from "../src/systems/saveSystem";

export function runProfileAchievementsCoopTests(): string {
  // 1. Catalog completeness & creative diversity
  assert.equal(PROFILE_AVATARS.length, 16, "16 pixel avatars (auto + 15 custom emblems/mascots)");
  assert.equal(PROFILE_BANNERS.length, 6, "6 calling card banner themes");
  assert.equal(NAMEPLATE_FX_CATALOG.length, 8, "8 animated overhead nameplate FX styles");
  assert.equal(TRAIL_FX_CATALOG.length, 9, "9 running ribbon & footstep trail options");
  assert.equal(FINISHER_FX_CATALOG.length, 4, "4 honor crest bursts");
  assert.equal(ACHIEVEMENTS.length, 20, "20 creative achievements across 4 constellations");

  // Starter accessibility: emerald_wind nameplate + prism_shimmer trail unlocked from Lv.1
  const emptySet = new Set<string>();
  assert.equal(isNameplateFxUnlocked("emerald_wind", emptySet), true);
  assert.equal(isTrailFxUnlocked("prism_shimmer", emptySet), true);
  assert.equal(isTrailFxUnlocked("prism_ribbon", emptySet), false);
  assert.equal(
    isTrailFxUnlocked("prism_ribbon", new Set(["ach_fashion_manifesto"])),
    true,
    "Saving profile unlocks Rainbow Silk Ribbon trail"
  );

  // 2. Tagname & About Me Unicode Vietnamese + XSS + Profanity sanitization
  assert.equal(sanitizeProfileTagname("##ThợSăn SắcMàu!!"), "ThợSăn_SắcMàu!!");
  assert.equal(sanitizeProfileTagname("<script>alert(1)</script>"), "scriptalert(1)/s");
  assert.equal(sanitizeProfileAboutMe("  Sẵn sàng   đi Co-op <img src=x> cùng anh em!  "), "Sẵn sàng đi Co-op img src=x cùng anh em!");
  assert.equal(sanitizeProfileTagname("dm"), "", "Profane tagname rejected");

  // 3. Profile ownership enforcement & 3-medal pinning cap
  const unlockedSet = new Set<string>([
    "ach_fashion_manifesto",
    "ach_air_grabber",
    "ach_clutch_heart",
    "ach_guardian_angel",
  ]);
  const sanitized = sanitizePlayerProfile(
    {
      avatarId: "avr_derp_slime",
      tagname: "#CứuBồSố1",
      aboutMe: "Không bỏ rơi đồng đội!",
      bannerId: "theme_prism",
      nameplateFx: "crimson_monarch",
      trailFx: "prism_ribbon",
      finisherFx: "crest_guardian_halo",
      pinnedAchievements: [
        "ach_fashion_manifesto",
        "ach_air_grabber",
        "ach_clutch_heart",
        "ach_guardian_angel",
        "ach_boss_slayer", // not in unlockedSet -> filtered
      ],
      showOwnOverheadName: true,
    },
    unlockedSet
  );
  assert.equal(sanitized.avatarId, "avr_derp_slime");
  assert.equal(sanitized.tagname, "CứuBồSố1");
  assert.equal(sanitized.nameplateFx, "crimson_monarch");
  assert.equal(sanitized.trailFx, "prism_ribbon");
  assert.equal(sanitized.finisherFx, "crest_guardian_halo");
  assert.equal(sanitized.pinnedAchievements.length, 3, "Pinned medals capped at 3");
  assert.equal(isDefaultPlayerProfile(DEFAULT_PLAYER_PROFILE), true);
  assert.equal(isDefaultPlayerProfile(sanitized), false);

  // Locked cosmetic falls back cleanly when achievement not yet earned
  const stripped = sanitizePlayerProfile(
    {
      avatarId: "avr_boss_crown",
      bannerId: "theme_eclipse",
      nameplateFx: "void_eclipse",
      trailFx: "void_butterflies",
    },
    emptySet
  );
  assert.equal(stripped.avatarId, "auto");
  assert.equal(stripped.bannerId, "theme_bronze");
  assert.equal(stripped.nameplateFx, "classic");
  assert.equal(stripped.trailFx, "none");
  assert.equal(isAvatarUnlocked("avr_boss_crown", new Set(["ach_boss_slayer"])), true);
  assert.equal(isBannerUnlocked("theme_eclipse", new Set(["ach_boss_slayer"])), true);

  // 4. Creative & quirky achievement evaluators + Honor Rank progression
  const sampleCtx: AchievementEvalContext = {
    level: 12,
    kills: 45,
    bossesDefeated: 2,
    chestsOpened: 3,
    reactionsTriggered: 15,
    colorWaypoints: 3,
    discoveredLore: 3,
    chronicleCount: 4,
    completedTrials: 1,
    visitedMapsCount: 4,
    counters: {
      justCharges: 3,
      clutchLowHpKills: 1,
      dashesUsed: 22,
      profileCustomized: 1,
      forgeMilestones: 1,
      coopSessions: 1,
      alliesRevived: 1,
      sharedLootDrops: 1,
      emotesSent: 2,
      pingsSent: 1,
      coopActivitiesCleared: 1,
      emptyInteracts: 7,
      brokeShopVisits: 1,
      timesDowned: 1,
      shisaClaimed: 1,
    },
    honorPointsSoFar: 300,
  };
  for (const ach of ACHIEVEMENTS) {
    const res = ach.evaluate(sampleCtx);
    assert.ok(res.current >= res.target, `Achievement ${ach.id} unlocks when criteria met`);
  }
  const totalHonor = computeTotalHonorPoints(ACHIEVEMENTS.map((a) => a.id));
  assert.ok(totalHonor >= 450, `Total Honor across 20 feats >= 450 (got ${totalHonor})`);
  assert.equal(getHonorRankInfo(totalHonor).rankTitle, "Thần Thoại Thất Sắc");

  // 5. HeroTrailSystem: running color ribbons, footsteps, teleport reset, and honor bursts
  const trail = new HeroTrailSystem();
  for (let step = 0; step <= 12; step++) {
    trail.recordActorPosition("hero_1", 100 + step * 5, 120, "prism_ribbon", {
      facing: 1,
      dashing: false,
      classAccent: "#5ef2ff",
    });
    trail.recordActorPosition("peer_2", 200 + step * 9, 140, "starlight_notes", {
      facing: -1,
      dashing: true,
    });
  }
  assert.ok(trail.getActiveParticleCount() >= 8, "Running heroes generate ribbon & note trail particles");

  // Teleport > 90px resets ribbon cleanly without stretching across map
  trail.recordActorPosition("hero_1", 600, 600, "prism_ribbon");
  trail.spawnHonorBurst(600, 600, "crest_prism_firework", "🏆 VINH DANH!");
  for (let i = 0; i < 15; i++) {
    trail.update(0.1);
  }
  assert.equal(trail.getActiveParticleCount(), 0, "Expired trail ribbons and particles clean up with 0 leaks");

  // 6. SaveDataV3 sanitization preserves legacy progression keys when default & round-trips custom profile
  const minimalSave = {
    version: 3,
    savedAt: Date.now(),
    classId: "prism_knight",
    player: {
      level: 5,
      xp: 10,
      hp: 150,
      stamina: 100,
      gold: 80,
      overdrive: 0,
      respawnWaypointId: "wp_town",
    },
    equipment: {},
    bag: [],
    unlockedWaypoints: ["wp_town"],
    openedChests: [],
    quests: {},
    stats: { kills: 3, mined: 1, chestsOpened: 0, bossesDefeated: 0, reactionsTriggered: 1 },
  };
  const cleanLegacy = sanitizeSaveData(minimalSave);
  assert.ok(cleanLegacy, "Minimal save sanitizes");
  assert.deepEqual(
    Object.keys(cleanLegacy.progression ?? {}).sort(),
    ["chronicleEntries", "completedTrials", "selectedAura", "selectedTitle"],
    "Default profile adds zero extra keys to legacy progression object"
  );

  const richSave = sanitizeSaveData({
    ...minimalSave,
    progression: {
      completedTrials: [],
      chronicleEntries: [],
      selectedTitle: "wanderer",
      selectedAura: "none",
      profile: sanitized,
      unlockedAchievements: sanitizeUnlockedAchievements(["ach_fashion_manifesto", "invalid_ach"]),
      achievementCounters: sanitizeAchievementCounters({ emptyInteracts: 7, __bad: -5 }),
    },
  });
  assert.ok(richSave?.progression?.profile, "Custom profile round-trips in SaveDataV3");
  assert.equal(richSave?.progression?.profile?.tagname, "CứuBồSố1");
  assert.equal(richSave?.progression?.profile?.trailFx, "prism_ribbon");
  assert.deepEqual(richSave?.progression?.unlockedAchievements, ["ach_fashion_manifesto"]);
  assert.deepEqual(richSave?.progression?.achievementCounters, { emptyInteracts: 7 });

  return "PASS · Suite 48: Character Profile Studio, Pixel Avatars, Co-op Overhead Nameplate FX, Running Ribbon Trails & 20 Creative Achievements";
}
