import { ENEMIES } from "../data/enemies";
import { EXPANSION_MAPS, MAP_CATALOG } from "../data/maps";
import { ITEMS, createItemInstance, pickRandomEquipByRarity } from "../data/items";
import { getMapSourceLootTable, rollMapSourceLoot } from "../data/lootTables";
import { TILE_SIZE, WAYPOINTS, WORLD_CAMPS, WORLD_RESOURCES } from "../data/worldConfig";
import type {
  BiomeId,
  CampDef,
  ClassId,
  ExpansionMapId,
  InfusableElement,
  LootRollOutcome,
  MapId,
  Rarity,
  WaypointDef,
} from "../data/types";
import type {
  ArenaTotemEntity,
  CampRuntime,
  ChestEntity,
  EnemyEntity,
  GroundLootEntity,
  ResourceEntity,
} from "./entities";
import type { VfxManager } from "../vfx/vfxManager";
import { assignEliteAffixes, isEliteDef, resolveMobRole } from "../systems/mobTactics";

let entityUidSeq = 1;
export function nextEntityUid(): number {
  return entityUidSeq++;
}

export interface CoopEnemyScale {
  partySize: number;
  hpMult: number;
  shieldMult: number;
  atkMult: number;
}

export function computeCoopEnemyScale(partySize: number): CoopEnemyScale {
  const n = Math.max(1, Math.min(4, Math.floor(partySize)));
  return {
    partySize: n,
    hpMult: 1 + 0.65 * (n - 1),
    shieldMult: 1 + 0.5 * (n - 1),
    atkMult: 1 + 0.12 * (n - 1),
  };
}

/**
 * Manages open-world Enemy Camps (patrol/aggro/leash + 30-90s respawn + locked chests),
 * Waypoint Chroma Chests, Arena Chroma Totems, pixel-bounce Ground Loot, and respawning Ore / Crystal mining nodes.
 */
export class WorldSpawner {
  readonly camps: CampRuntime[] = [];
  readonly chests: ChestEntity[] = [];
  readonly resources: ResourceEntity[] = [];
  readonly enemies: EnemyEntity[] = [];
  readonly groundLoot: GroundLootEntity[] = [];
  readonly arenaTotems: ArenaTotemEntity[] = [];
  private coopPartySize = 1;

  getCoopPartySize(): number {
    return this.coopPartySize;
  }

  setCoopPartySize(partySize: number) {
    const nextScale = computeCoopEnemyScale(partySize);
    if (nextScale.partySize === this.coopPartySize) return;
    const prevScale = computeCoopEnemyScale(this.coopPartySize);
    this.coopPartySize = nextScale.partySize;
    const hpRatio = nextScale.hpMult / prevScale.hpMult;
    const shieldRatio = nextScale.shieldMult / prevScale.shieldMult;
    const atkRatio = nextScale.atkMult / prevScale.atkMult;
    for (const e of this.enemies) {
      const prevMaxHp = Math.max(1, e.maxHp);
      const nextMaxHp = Math.max(1, Math.round(prevMaxHp * hpRatio));
      const hpPct = e.hp / prevMaxHp;
      e.maxHp = nextMaxHp;
      e.hp = Math.max(1, Math.min(nextMaxHp, Math.round(nextMaxHp * hpPct)));
      if (e.maxBleachShield > 0) {
        const prevMaxShield = Math.max(1, e.maxBleachShield);
        const nextMaxShield = Math.max(1, Math.round(prevMaxShield * shieldRatio));
        const shieldPct = e.bleachShield / prevMaxShield;
        e.maxBleachShield = nextMaxShield;
        e.bleachShield = Math.max(0, Math.min(nextMaxShield, Math.round(nextMaxShield * shieldPct)));
      }
      e.atk = Math.max(1, Math.round(e.atk * atkRatio));
    }
  }

  reset(
    openedChestIds: string[] = [],
    unlockedWaypoints: string[] = [],
    mapId?: MapId,
    defeatedBossIds: ReadonlySet<string> = new Set(),
    dungeonChallengeTier = 1
  ) {
    this.camps.length = 0;
    this.chests.length = 0;
    this.resources.length = 0;
    this.enemies.length = 0;
    this.groundLoot.length = 0;
    this.arenaTotems.length = 0;

    const openedSet = new Set(openedChestIds);
    const unlockedSet = new Set(unlockedWaypoints);

    if (mapId && Object.prototype.hasOwnProperty.call(EXPANSION_MAPS, mapId)) {
      this._resetExpansionMap(mapId as ExpansionMapId, openedSet, defeatedBossIds, dungeonChallengeTier);
      return;
    }

    const activeBiome = mapId ?? null;
    for (const def of WORLD_CAMPS) {
      if (activeBiome && def.biome !== activeBiome) continue;
      this.camps.push({
        def,
        respawnTimer: 0,
        waitingRespawn: false,
      });

      if (def.hasLockedChest) {
        this.chests.push({
          campId: def.id,
          x: def.tx * TILE_SIZE + 8,
          y: def.ty * TILE_SIZE - 8,
          rarity: def.chestRarity,
          state: openedSet.has(def.id) ? "opened" : "locked",
        });
      }

      this._spawnCampEnemies(def.id, null);
    }

    // Restore Waypoint Chroma Chests for previously unlocked non-town waypoints
    for (const wp of WAYPOINTS) {
      if (wp.initiallyUnlocked || !unlockedSet.has(wp.id)) continue;
      if (activeBiome && wp.biome !== activeBiome) continue;
      const cid = `wp_chest_${wp.id}`;
      this.chests.push({
        campId: cid,
        x: (wp.tx + 2) * TILE_SIZE + 8,
        y: wp.ty * TILE_SIZE + 8,
        rarity: this._waypointChestRarity(wp),
        state: openedSet.has(cid) ? "opened" : "unlocked",
      });
    }

    for (const rdef of WORLD_RESOURCES) {
      if (activeBiome && rdef.biome !== activeBiome) continue;
      this.resources.push({
        def: rdef,
        x: rdef.tx * TILE_SIZE + 8,
        y: rdef.ty * TILE_SIZE + 8,
        hp: rdef.maxHp,
        maxHp: rdef.maxHp,
        alive: true,
        respawnTimer: 0,
        hitFlash: 0,
      });
    }
  }

  private _resetExpansionMap(
    mapId: ExpansionMapId,
    openedSet: ReadonlySet<string>,
    defeatedBossIds: ReadonlySet<string>,
    dungeonChallengeTier = 1
  ) {
    const map = EXPANSION_MAPS[mapId];
    const isSanctum = mapId === "dungeon_sanctum";
    const tierMult = isSanctum
      ? dungeonChallengeTier === 3
        ? 1.75
        : dungeonChallengeTier === 2
          ? 1.35
          : 1.0
      : 1.0;
    const bossArenas = Object.values(map.bossArenas ?? {});
    const isNearBossArena = (tx: number, ty: number) =>
      bossArenas.some((arena) => {
        const arenaTx = Math.floor(arena.cx / TILE_SIZE);
        const arenaTy = Math.floor(arena.cy / TILE_SIZE);
        return Math.hypot(tx - arenaTx, ty - arenaTy) <= 12;
      });
    const expansionCandidates = [
      ...map.mines,
      ...map.chests,
      ...map.waypoints.slice(1, -1),
      { id: `${mapId}_mid`, tx: map.spawnPoint.tx, ty: map.spawnPoint.ty },
    ].filter((pt) => !isNearBossArena(pt.tx, pt.ty));
    if (!isSanctum && expansionCandidates.length < 2) {
      const fallbacks = [
        { id: `${mapId}_fallback_nw`, tx: 40, ty: 40 },
        { id: `${mapId}_fallback_ne`, tx: 112, ty: 40 },
        { id: `${mapId}_fallback_sw`, tx: 40, ty: 112 },
        { id: `${mapId}_fallback_mid`, tx: Math.max(12, map.spawnPoint.tx - 16), ty: Math.max(12, map.spawnPoint.ty - 16) },
      ];
      for (const fb of fallbacks) {
        if (expansionCandidates.length >= 2) break;
        if (!isNearBossArena(fb.tx, fb.ty) && !expansionCandidates.some((p) => p.tx === fb.tx && p.ty === fb.ty)) {
          expansionCandidates.push(fb);
        }
      }
    }
    const candidatePoints = isSanctum
      ? [
          { tx: 42, ty: 52 },
          { tx: 80, ty: 70 },
          { tx: 118, ty: 88 },
          { tx: 72, ty: 124 },
          { tx: 88, ty: 124 },
        ]
      : expansionCandidates;
    const campCount = isSanctum
      ? candidatePoints.length
      : Math.min(candidatePoints.length, Math.max(2, Math.round(map.spawnDensity * 4)));
    const levelSpan = map.enemyLevelRange[1] - map.enemyLevelRange[0] + 1;

    for (let i = 0; i < campCount; i++) {
      const point = candidatePoints[i];
      const enemyId = map.enemyIds[i % map.enemyIds.length];
      const campId = `${mapId}_camp_${i + 1}`;
      const def: CampDef = {
        id: campId,
        biome: map.biome,
        tx: point.tx,
        ty: point.ty,
        enemies: [{ typeId: enemyId, count: 2 }],
        hasLockedChest: false,
        chestRarity: "rare",
        respawnSec: 45,
      };
      this.camps.push({ def, respawnTimer: 0, waitingRespawn: false });
      const firstSpawned = this.enemies.length;
      this._spawnCampEnemies(campId, null);
      for (let enemyIndex = firstSpawned; enemyIndex < this.enemies.length; enemyIndex++) {
        const enemy = this.enemies[enemyIndex];
        const targetLevel = map.enemyLevelRange[0] + (i % levelSpan);
        const statScale = Math.max(0.6, Math.min(2.2, 1 + (targetLevel - enemy.level) * 0.07)) * tierMult;
        enemy.level = targetLevel;
        enemy.maxHp = Math.round(enemy.maxHp * statScale);
        enemy.hp = enemy.maxHp;
        enemy.atk = Math.round(enemy.atk * statScale);
        enemy.def = Math.round(enemy.def * statScale);
      }
    }

    const bossId = isSanctum
      ? map.bossIds[0]
      : map.bossIds.find(
          (id) => !defeatedBossIds.has(id) && !defeatedBossIds.has(`${mapId}:${id}`)
        );
    if (bossId) {
      const arena = map.bossArenas?.[bossId];
      const bossPoint = map.waypoints[map.waypoints.length - 1] ?? map.spawnPoint;
      const bossTx = arena ? Math.floor(arena.cx / TILE_SIZE) : bossPoint.tx;
      const bossTy = arena ? Math.floor(arena.cy / TILE_SIZE) : bossPoint.ty;
      const def: CampDef = {
        id: `${mapId}_boss`,
        biome: map.biome,
        tx: bossTx,
        ty: bossTy,
        enemies: [{ typeId: bossId, count: 1 }],
        hasLockedChest: false,
        chestRarity: "epic",
        respawnSec: 300,
      };
      this.camps.push({ def, respawnTimer: 0, waitingRespawn: false });
      const firstSpawned = this.enemies.length;
      this._spawnCampEnemies(def.id, null);
      for (let i = firstSpawned; i < this.enemies.length; i++) {
        const enemy = this.enemies[i];
        if (arena) {
          enemy.x = arena.cx;
          enemy.y = arena.cy;
          enemy.homeX = arena.cx;
          enemy.homeY = arena.cy;
          enemy.patrolTargetX = arena.cx;
          enemy.patrolTargetY = arena.cy;
        }
        const targetLevel = map.enemyLevelRange[1];
        const statScale = Math.max(0.6, Math.min(2.2, 1 + (targetLevel - enemy.level) * 0.07)) * tierMult;
        enemy.level = targetLevel;
        enemy.maxHp = Math.round(enemy.maxHp * statScale);
        enemy.hp = enemy.maxHp;
        enemy.atk = Math.round(enemy.atk * statScale);
        enemy.def = Math.round(enemy.def * statScale);
      }
    }

    for (const mine of map.mines) {
      const template = WORLD_RESOURCES.find((resource) => resource.biome === map.biome);
      if (!template) continue;
      const def = { ...template, id: mine.id, tx: mine.tx, ty: mine.ty };
      this.resources.push({
        def,
        x: mine.tx * TILE_SIZE + 8,
        y: mine.ty * TILE_SIZE + 8,
        hp: def.maxHp,
        maxHp: def.maxHp,
        alive: true,
        respawnTimer: 0,
        hitFlash: 0,
      });
    }

    const rarity: Rarity = map.difficultyTier.rank >= 5 ? "epic" : map.difficultyTier.rank >= 3 ? "rare" : "uncommon";
    for (const chest of map.chests) {
      this.chests.push({
        campId: chest.id,
        x: chest.tx * TILE_SIZE + 8,
        y: chest.ty * TILE_SIZE + 8,
        rarity,
        state: openedSet.has(chest.id) ? "opened" : "unlocked",
      });
    }
  }

  /**
   * Spawns 4 Resonance Chroma Totems around The Eraser's arena:
   * - Phase 2: 4 Classic Elemental Totems (fire, ice, nature, volt)
   * - Phase 3: 4 Primordial Expanded Totems (void, chroma, wind, quake)
   */
  spawnEraserTotems(centerX: number, centerY: number, vfx: VfxManager | null, phase = 2) {
    this.arenaTotems.length = 0;
    const elems: InfusableElement[] =
      phase >= 3
        ? ["void", "chroma", "wind", "quake"]
        : ["fire", "ice", "nature", "volt"];
    const offsets: [number, number][] = [
      [-68, -56],
      [68, -56],
      [-68, 56],
      [68, 56],
    ];
    for (let i = 0; i < 4; i++) {
      const tx = centerX + offsets[i][0];
      const ty = centerY + offsets[i][1];
      this.arenaTotems.push({
        uid: nextEntityUid(),
        element: elems[i],
        x: tx,
        y: ty,
        lit: false,
        hitFlash: 0,
      });
      if (vfx) {
        vfx.spawnPooled("portal-void", { x: tx, y: ty, layer: "back" });
      }
    }
  }

  private _waypointChestRarity(wp: WaypointDef): Rarity {
    if (wp.biome === "ruins") return "legendary";
    if (wp.biome === "amber") return "epic";
    if (wp.biome === "quartz") return "rare";
    return "uncommon";
  }

  /** Spawns an unlocked Chroma Chest right beside a newly awakened Chroma Waypoint. */
  spawnWaypointChromaChest(wp: WaypointDef, vfx: VfxManager): ChestEntity | null {
    if (wp.initiallyUnlocked) return null;
    const cid = `wp_chest_${wp.id}`;
    const existing = this.chests.find((c) => c.campId === cid);
    if (existing) return existing;

    const chest: ChestEntity = {
      campId: cid,
      x: (wp.tx + 2) * TILE_SIZE + 8,
      y: wp.ty * TILE_SIZE + 8,
      rarity: this._waypointChestRarity(wp),
      state: "unlocked",
    };
    this.chests.push(chest);
    vfx.spawnPooled("collect-burst", { x: chest.x, y: chest.y - 4 });
    vfx.spawnDamageText(chest.x, chest.y - 12, "CHROMA CHEST!", { color: "#5ef2ff", crit: true });
    return chest;
  }

  getOpenedChestIds(): string[] {
    return this.chests.filter((c) => c.state === "opened").map((c) => c.campId);
  }

  private _spawnCampEnemies(campId: string, vfx: VfxManager | null) {
    const camp = this.camps.find((c) => c.def.id === campId);
    if (!camp) return;
    const cx = camp.def.tx * TILE_SIZE + 8;
    const cy = camp.def.ty * TILE_SIZE + 8;

    let slot = 0;
    for (const entry of camp.def.enemies) {
      const edef = ENEMIES[entry.typeId];
      if (!edef) continue;
      const regionScale = {
        town: 1,
        meadow: 1,
        quartz: 1.1,
        amber: 1.22,
        ruins: 1.35,
      }[camp.def.biome];
      const bossScale = edef.isBoss ? 1.15 : 1;
      const coopScale = computeCoopEnemyScale(this.coopPartySize);
      const hp = Math.round(edef.maxHp * regionScale * bossScale * coopScale.hpMult);
      const atk = Math.round(
        edef.atk * (1 + (regionScale - 1) * 0.45) * (edef.isBoss ? 1.1 : 1) * coopScale.atkMult
      );
      const enemyDef = Math.round(edef.def * (1 + (regionScale - 1) * 0.35) * (edef.isBoss ? 1.08 : 1));
      for (let i = 0; i < entry.count; i++) {
        const ang = (slot * 2.1) + 0.4;
        const dist = edef.isBoss ? 0 : 18 + (slot % 3) * 14;
        const ex = cx + Math.cos(ang) * dist;
        const ey = cy + Math.sin(ang) * dist;
        slot++;

        const uid = nextEntityUid();
        const role = resolveMobRole(edef);
        const eliteMeta = isEliteDef(edef) ? assignEliteAffixes(edef, uid + campId.length) : null;
        // Non-boss bruisers get thin frontal White Armor right away; Bosses activate full armor on Phase transitions (40% initial)
        const baseDefShield =
          edef.bleachShield && edef.bleachShield > 0
            ? edef.bleachShield
            : !edef.isBoss && role === "bruiser" && edef.level >= 2
              ? Math.round(edef.maxHp * 0.25)
              : 0;
        const maxShield = Math.round(
          baseDefShield *
            (1 + (regionScale - 1) * 0.5) *
            (edef.isBoss ? 1.1 : 1) *
            coopScale.shieldMult
        );
        const initShield = edef.isBoss ? Math.round(maxShield * 0.4) : maxShield;

        this.enemies.push({
          uid,
          defId: edef.id,
          campId,
          biome: camp.def.biome,
          x: ex,
          y: ey,
          homeX: ex,
          homeY: ey,
          vx: 0,
          vy: 0,
          facing: 1,
          facingDir: "down",
          radius: edef.radius,
          hp,
          maxHp: hp,
          atk,
          def: enemyDef,
          spd: edef.spd,
          level: edef.level,
          isBoss: !!edef.isBoss,
          isWorldBoss: !!edef.isWorldBoss,
          state: "patrol",
          patrolTargetX: ex,
          patrolTargetY: ey,
          patrolWait: 0.6 + Math.random() * 1.6,
          aiTimer: edef.isBoss ? 0.45 + Math.random() * 0.35 : 0.75 + Math.random() * 0.7,
          specialTimer: edef.isBoss ? 1.6 + Math.random() * 0.7 : 2.6 + Math.random() * 1.2,
          phase: 1,
          hitFlash: 0,
          walkTime: Math.random() * 5,
          animKind: "idle",
          animTime: 0,
          animDuration: 0.4,
          animAngle: 0,
          animImpactDone: false,
          dashVx: 0,
          dashVy: 0,
          dashTime: 0,
          guardTime: 0,
          skillCycle: 0,
          spawnAnimTime: vfx ? 0.52 : 0,
          alertTimer: 0,
          hurtTilt: 0,
          element: null,
          elementTime: 0,
          reactionIcd: 0,
          burnTime: 0,
          burnTick: 0,
          slowTime: 0,
          poisonTime: 0,
          poisonTick: 0,
          rootTime: 0,
          stunTime: 0,
          vulnTime: 0,
          critVulnTime: 0,
          normalAmpTime: 0,
          disruptTime: 0,
          blightDecayTime: 0,
          chromaSlowBonusTime: 0,
          enrageBuffTime: 0,
          bleachShield: initShield,
          maxBleachShield: maxShield,
          totemChannelTimer: 0,
          mobRole: role,
          frontShieldActive: !edef.isBoss && role === "bruiser" && initShield > 0,
          eliteAffixes: eliteMeta?.affixes,
          resistElement: eliteMeta?.resistElement,
          supportCastCd: role === "support" ? 2.2 : 0,
          bleachTrailTimer: 0.9,
        });

        if (vfx) {
          vfx.spawnPooled("portal-void", { x: ex, y: ey, layer: "back" });
        }
      }
    }

    // Ensure non-boss camps of 3+ mobs contain tactical role diversity (promote 1 backline mob to Support / Bleach Weaver if absent!)
    const campMobs = this.enemies.filter((m) => m.campId === campId && !m.isBoss);
    if (campMobs.length >= 3 && !campMobs.some((m) => m.mobRole === "support")) {
      const candidate =
        campMobs.find((m) => m.mobRole === "artillery") ?? campMobs[campMobs.length - 1];
      if (candidate) {
        candidate.mobRole = "support";
        candidate.supportCastCd = 2.0;
      }
    }
  }

  /** Spawns 1 tactical minion reinforcement wave (2 biome adds) during Boss Phase 2. */
  spawnBossAdds(boss: EnemyEntity, vfx: VfxManager | null = null): EnemyEntity[] {
    if (boss.bossSummonedAdds) return [];
    boss.bossSummonedAdds = true;
    const poolByBiome: Record<BiomeId, [string, string]> = {
      town: ["ash_hopper", "thorn_archer"],
      meadow: ["ash_hopper", "thorn_archer"],
      quartz: ["bleach_hound", "static_imp"],
      amber: ["cinder_imp", "amber_beetle"],
      ruins: ["void_wraith", "null_knight"],
    };
    const pair = poolByBiome[boss.biome] ?? ["ash_hopper", "thorn_archer"];
    const spawned: EnemyEntity[] = [];
    for (let i = 0; i < pair.length; i++) {
      const ang = (i === 0 ? -0.9 : 0.9) + Math.random() * 0.4;
      const sx = boss.x + Math.cos(ang) * 44;
      const sy = boss.y + Math.sin(ang) * 34;
      const add = this.spawnScriptedEnemy(pair[i], sx, sy, boss.homeX, boss.homeY, boss.biome, vfx);
      if (add) {
        add.isSummonedMinion = true;
        add.campId = boss.campId;
        // 1 flanker/artillery + 1 support Bleach Weaver to force real raid target priority!
        add.mobRole = i === 0 ? "flanker" : "support";
        add.supportCastCd = i === 1 ? 1.8 : 0;
        add.hp = Math.max(25, Math.round(add.hp * 0.65));
        add.maxHp = add.hp;
        spawned.push(add);
      }
    }
    return spawned;
  }

  /** Spawns a party-scaled raider for Co-op world activities (Hold Base / Capture Flag). */
  spawnScriptedEnemy(
    typeId: string,
    x: number,
    y: number,
    homeX = x,
    homeY = y,
    biome: BiomeId = "meadow",
    vfx: VfxManager | null = null
  ): EnemyEntity | null {
    const edef = ENEMIES[typeId];
    if (!edef) return null;
    const uid = nextEntityUid();
    const role = resolveMobRole(edef);
    const eliteMeta = isEliteDef(edef) ? assignEliteAffixes(edef, uid) : null;
    const coopScale = computeCoopEnemyScale(this.coopPartySize);
    const hp = Math.round(edef.maxHp * coopScale.hpMult);
    const atk = Math.round(edef.atk * coopScale.atkMult);
    const maxShield = Math.round((edef.bleachShield ?? 0) * coopScale.shieldMult);
    const ent: EnemyEntity = {
      uid,
      defId: edef.id,
      campId: "coop_activity_wave",
      biome,
      x,
      y,
      homeX,
      homeY,
      vx: 0,
      vy: 0,
      facing: homeX >= x ? 1 : -1,
      facingDir: "down",
      radius: edef.radius,
      hp,
      maxHp: hp,
      atk,
      def: edef.def,
      spd: edef.spd,
      level: edef.level,
      isBoss: false,
      isWorldBoss: false,
      state: "aggro",
      patrolTargetX: homeX,
      patrolTargetY: homeY,
      patrolWait: 0.4,
      aiTimer: 0.5,
      specialTimer: 2.4,
      phase: 1,
      hitFlash: 0,
      walkTime: 0,
      animKind: "idle",
      animTime: 0,
      animDuration: 0.4,
      animAngle: 0,
      animImpactDone: false,
      dashVx: 0,
      dashVy: 0,
      dashTime: 0,
      guardTime: 0,
      skillCycle: 0,
      spawnAnimTime: vfx ? 0.52 : 0,
      alertTimer: 0,
      hurtTilt: 0,
      element: null,
      elementTime: 0,
      reactionIcd: 0,
      burnTime: 0,
      burnTick: 0,
      slowTime: 0,
      poisonTime: 0,
      poisonTick: 0,
      rootTime: 0,
      stunTime: 0,
      vulnTime: 0,
      critVulnTime: 0,
      normalAmpTime: 0,
      disruptTime: 0,
      blightDecayTime: 0,
      chromaSlowBonusTime: 0,
      enrageBuffTime: 0,
      bleachShield: maxShield,
      maxBleachShield: maxShield,
      totemChannelTimer: 0,
      mobRole: role,
      frontShieldActive: role === "bruiser" && maxShield > 0,
      eliteAffixes: eliteMeta?.affixes,
      resistElement: eliteMeta?.resistElement,
      supportCastCd: role === "support" ? 2.2 : 0,
      bleachTrailTimer: 0.9,
    };
    this.enemies.push(ent);
    if (vfx) {
      vfx.spawnPooled("portal-void", { x, y, layer: "back" });
    }
    return ent;
  }

  /** Called right after an enemy dies so camp chests unlock and respawn timers arm. */
  onEnemyRemoved(campId: string, vfx: VfxManager): { chestUnlocked: boolean } {
    const aliveInCamp = this.enemies.some((e) => e.campId === campId);
    if (aliveInCamp) return { chestUnlocked: false };

    const camp = this.camps.find((c) => c.def.id === campId);
    const hasBoss = camp?.def.enemies.some((entry) => ENEMIES[entry.typeId]?.isBoss) ?? false;
    if (camp && !hasBoss && !camp.waitingRespawn) {
      camp.waitingRespawn = true;
      camp.respawnTimer = camp.def.respawnSec;
    }

    const chest = this.chests.find((c) => c.campId === campId);
    if (chest && chest.state === "locked") {
      chest.state = "unlocked";
      vfx.spawnPooled("collect-burst", { x: chest.x, y: chest.y - 4 });
      vfx.spawnDamageText(chest.x, chest.y - 12, "CHEST UNLOCKED!", { color: "#ffe066", crit: true });
      return { chestUnlocked: true };
    }
    return { chestUnlocked: false };
  }

  /** Resets an aggro Boss back to full HP/Phase 1 if the player falls in its sealed arena. */
  resetBossOnPlayerDeath(bossUid: number) {
    const boss = this.enemies.find((e) => e.uid === bossUid && e.isBoss);
    if (boss) {
      const edef = ENEMIES[boss.defId];
      boss.hp = boss.maxHp;
      boss.phase = 1;
      boss.state = "patrol";
      boss.x = boss.homeX;
      boss.y = boss.homeY;
      boss.vx = 0;
      boss.vy = 0;
      boss.facingDir = "down";
      boss.animKind = "idle";
      boss.animTime = 0;
      boss.animImpactDone = false;
      boss.dashTime = 0;
      boss.guardTime = 0;
      boss.skillCycle = 0;
      boss.bleachShield = edef?.bleachShield ? Math.round(boss.bleachShield * 0.4) : 0;
      boss.bossSummonedAdds = false;
      boss.element = null;
      boss.elementTime = 0;
      boss.vulnTime = 0;
      boss.stunTime = 0;
      boss.rootTime = 0;
      boss.totemChannelTimer = 0;
      if (boss.defId === "boss_the_eraser") {
        this.arenaTotems.length = 0;
      }
    }
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].isSummonedMinion) {
        this.enemies.splice(i, 1);
      }
    }
  }

  private _inferChestMapId(campId: string): MapId | null {
    for (const entry of Object.values(MAP_CATALOG)) {
      if (entry.chestIds.includes(campId)) return entry.id;
    }
    return null;
  }

  /** Opens an unlocked camp/waypoint Chroma Chest and bursts gold + equipment + Prism Shards. */
  openChest(
    chest: ChestEntity,
    vfx: VfxManager,
    preferredClassId?: ClassId,
    options?: {
      mapId?: MapId;
      playerLevel?: number;
      luck?: number;
      restoredBiome?: boolean;
      pityCounters?: Record<string, number>;
      deferLootToServer?: boolean;
    }
  ): LootRollOutcome | null {
    if (chest.state !== "unlocked") return null;
    chest.state = "opened";
    vfx.spawnPooled("chest-open", { x: chest.x, y: chest.y - 4, scale: 1.1 });

    if (options?.deferLootToServer) {
      return null;
    }

    const mapId = options?.mapId ?? this._inferChestMapId(chest.campId);
    if (mapId && getMapSourceLootTable(mapId, "chest", chest.campId)) {
      const minMapLevel = MAP_CATALOG[mapId].minLevel;
      const outcome = rollMapSourceLoot({
        mapId,
        sourceKind: "chest",
        sourceId: chest.campId,
        playerLevel: Math.max(options?.playerLevel ?? minMapLevel, minMapLevel),
        luck: options?.luck ?? 0,
        classId: preferredClassId,
        restoredBiome: options?.restoredBiome ?? false,
        pityCounters: options?.pityCounters,
      });
      if (outcome.goldBonus > 0) {
        this.spawnGoldLoot(chest.x - 10, chest.y + 8, outcome.goldBonus);
      }
      for (let i = 0; i < outcome.drops.length; i++) {
        const drop = outcome.drops[i];
        const ox = ((i % 3) - 1) * 6;
        const oy = 8 + Math.floor(i / 3) * 4;
        this.spawnItemLoot(chest.x + ox, chest.y + oy, drop.itemId, drop.qty, drop.enhanceLevel);
      }
      return outcome;
    }

    // Legacy fallback for synthetic test chests outside MAP_CATALOG
    const goldBase =
      chest.rarity === "legendary"
        ? 260
        : chest.rarity === "epic"
          ? 140
          : chest.rarity === "rare"
            ? 80
            : 45;
    this.spawnGoldLoot(chest.x - 10, chest.y + 8, goldBase + Math.floor(Math.random() * 35));

    const eqId = pickRandomEquipByRarity(chest.rarity, preferredClassId);
    const enh = chest.rarity === "legendary" ? 2 : chest.rarity === "epic" ? 1 : 0;
    this.spawnItemLoot(chest.x + 10, chest.y + 8, eqId, 1, enh);

    const shardQty = chest.rarity === "legendary" ? 6 : chest.rarity === "epic" ? 4 : 2;
    this.spawnItemLoot(chest.x - 4, chest.y + 12, "mat_prism_shard", shardQty);

    const bonusId =
      chest.rarity === "legendary"
        ? "mat_void_prism"
        : chest.rarity === "epic"
          ? "mat_amber_gem"
          : chest.rarity === "rare"
            ? "mat_quartz_shard"
            : "pot_hp";
    this.spawnItemLoot(chest.x + 4, chest.y + 13, bonusId, 2);

    const bossKeyMap: Record<string, string> = {
      camp_meadow_boss: "key_season_spring",
      camp_quartz_boss: "key_season_winter",
      camp_amber_boss: "key_season_summer",
      camp_world_boss: "key_season_eclipse",
    };
    const keyId = bossKeyMap[chest.campId];
    if (keyId) {
      this.spawnItemLoot(chest.x, chest.y + 15, keyId, 1);
    }
    return null;
  }

  spawnGoldLoot(x: number, y: number, gold: number) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 28 + Math.random() * 34;
    this.groundLoot.push({
      uid: nextEntityUid(),
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      z: 2,
      vz: 85 + Math.random() * 35,
      kind: "gold",
      gold,
      rarity: "common",
      age: 0,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  spawnItemLoot(x: number, y: number, defId: string, qty = 1, enhanceLevel = 0) {
    const def = ITEMS[defId];
    if (!def) return;
    const ang = Math.random() * Math.PI * 2;
    const spd = 30 + Math.random() * 40;
    this.groundLoot.push({
      uid: nextEntityUid(),
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      z: 3,
      vz: 95 + Math.random() * 40,
      kind: "item",
      item: createItemInstance(defId, qty, enhanceLevel),
      rarity: def.rarity,
      age: 0,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  update(dt: number, playerX: number, playerY: number, vfx: VfxManager) {
    // Respawn cleared camps when timer expires and player isn't standing directly on top
    for (const camp of this.camps) {
      if (!camp.waitingRespawn) continue;
      camp.respawnTimer -= dt;
      if (camp.respawnTimer <= 0) {
        const cx = camp.def.tx * TILE_SIZE + 8;
        const cy = camp.def.ty * TILE_SIZE + 8;
        const dist = Math.hypot(playerX - cx, playerY - cy);
        if (dist > 64) {
          camp.waitingRespawn = false;
          this._spawnCampEnemies(camp.def.id, vfx);
        } else {
          camp.respawnTimer = 4; // defer slightly while player stands right inside camp
        }
      }
    }

    // Respawn mined resources
    for (const res of this.resources) {
      if (res.hitFlash > 0) res.hitFlash = Math.max(0, res.hitFlash - dt);
      if (res.alive) continue;
      res.respawnTimer -= dt;
      if (res.respawnTimer <= 0) {
        res.alive = true;
        res.hp = res.maxHp;
        vfx.spawnPooled("collect-burst", { x: res.x, y: res.y });
      }
    }

    // Pixel-bounce physics + age ground loot (expire after 180s)
    for (let i = this.groundLoot.length - 1; i >= 0; i--) {
      const l = this.groundLoot[i];
      l.age += dt;
      if (l.z > 0 || l.vz !== 0 || Math.abs(l.vx) > 0.5 || Math.abs(l.vy) > 0.5) {
        l.x += l.vx * dt;
        l.y += l.vy * dt;
        l.vz -= 340 * dt;
        l.z += l.vz * dt;
        if (l.z <= 0) {
          l.z = 0;
          if (Math.abs(l.vz) > 36) {
            l.vz = -l.vz * 0.42;
            l.vx *= 0.55;
            l.vy *= 0.55;
          } else {
            l.vz = 0;
            l.vx = 0;
            l.vy = 0;
          }
        }
      }
      if (l.age > 180) {
        this.groundLoot.splice(i, 1);
      }
    }
  }
}
