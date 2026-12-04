import { randomUUID } from "node:crypto";
import { CLASSES } from "../src/data/classes";
import { ENEMIES } from "../src/data/enemies";
import { ITEMS } from "../src/data/items";
import { rollEnemyDropTable } from "../src/data/lootTables";
import { MAP_CATALOG } from "../src/data/maps";
import type { MapId } from "../src/data/types";
import type { AuthoritativeLootGrant, AuthoritativeLootItem, PlayerNetSnapshot } from "../src/net/protocol";
import { getServerWorldMap } from "./antiCheat";

interface AuthoritativeEnemyState {
  uid: number;
  defId: string;
  campId: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  def: number;
  contributors: Set<string>;
  respawnAt: number;
}

interface StoredLootGrant extends AuthoritativeLootGrant {
  instanceKey: string;
  claimed: boolean;
}

export interface CombatIntentInput {
  serverId: string;
  mapId: MapId;
  instanceId: string;
  attacker: PlayerNetSnapshot;
  enemyUid: number;
  defId: string;
  campId: string;
  enemyX: number;
  enemyY: number;
  enemyMaxHp?: number;
  skillMultiplier?: number;
}

export type CombatIntentResult =
  | {
      ok: true;
      damage: number;
      hp: number;
      maxHp: number;
      killed: boolean;
      x: number;
      y: number;
      grants: AuthoritativeLootGrant[];
    }
  | { ok: false; reason: string };

export type PickupIntentResult =
  | { ok: true; grant: AuthoritativeLootGrant }
  | { ok: false; reason: string };

const ENEMY_RESPAWN_MS = 18_000;
const LOOT_TTL_MS = 90_000;
const MAX_COMBAT_RANGE_PX = 280;
const MAX_PICKUP_RANGE_PX = 160;

export class ServerWorldAuthority {
  private readonly enemies = new Map<string, AuthoritativeEnemyState>();
  private readonly grants = new Map<string, StoredLootGrant>();
  private lastCleanupAt = 0;

  instanceKey(serverId: string, mapId: string, instanceId: string): string {
    return `${serverId}|${mapId}|${instanceId}`;
  }

  processCombatIntent(input: CombatIntentInput, now = Date.now()): CombatIntentResult {
    this.cleanupExpired(now);
    const { attacker, mapId } = input;
    if (attacker.downed || attacker.hp <= 0) {
      return { ok: false, reason: "Không thể tấn công khi đang gục." };
    }

    const mapMeta = MAP_CATALOG[mapId];
    if (!mapMeta) {
      return { ok: false, reason: "Bản đồ không tồn tại." };
    }
    const world = getServerWorldMap(mapId);
    if (mapMeta.safeZone || (!world.mapId && world.isInSafeTown(attacker.x, attacker.y))) {
      return { ok: false, reason: "Không thể chiến đấu trong khu vực an toàn." };
    }

    const edef = ENEMIES[input.defId];
    if (!edef) {
      return { ok: false, reason: "Mục tiêu quái vật không hợp lệ." };
    }
    if (!Number.isFinite(input.enemyX) || !Number.isFinite(input.enemyY) || !Number.isInteger(input.enemyUid) || input.enemyUid <= 0) {
      return { ok: false, reason: "Dữ liệu mục tiêu không hợp lệ." };
    }

    const dist = Math.hypot(attacker.x - input.enemyX, attacker.y - input.enemyY);
    if (dist > MAX_COMBAT_RANGE_PX) {
      return { ok: false, reason: "Mục tiêu ở ngoài tầm đánh hợp lệ." };
    }

    const key = `${this.instanceKey(input.serverId, mapId, input.instanceId)}|${input.enemyUid}`;
    let state = this.enemies.get(key);
    const boundMaxHp = Math.round(
      Math.max(edef.maxHp, Math.min(edef.maxHp * 4, Number(input.enemyMaxHp) || edef.maxHp))
    );
    if (!state || (state.respawnAt > 0 && now >= state.respawnAt)) {
      state = {
        uid: input.enemyUid,
        defId: edef.id,
        campId: input.campId.slice(0, 64),
        x: input.enemyX,
        y: input.enemyY,
        hp: boundMaxHp,
        maxHp: boundMaxHp,
        def: edef.def,
        contributors: new Set<string>(),
        respawnAt: 0,
      };
      this.enemies.set(key, state);
    }

    if (state.hp <= 0) {
      return { ok: false, reason: "Mục tiêu đã bị hạ gục trước đó." };
    }

    state.x = input.enemyX;
    state.y = input.enemyY;
    state.contributors.add(attacker.id);

    const damage = this.computeServerDamage(attacker, state.def, input.skillMultiplier);
    state.hp = Math.max(0, state.hp - damage);
    const killed = state.hp === 0;
    const grants: AuthoritativeLootGrant[] = [];

    if (killed) {
      state.respawnAt = now + ENEMY_RESPAWN_MS;
      const instKey = this.instanceKey(input.serverId, mapId, input.instanceId);
      const owners = Array.from(state.contributors).slice(0, 8);
      for (const ownerId of owners) {
        const rolled = this.rollRewardsForDef(edef.id);
        const grant: StoredLootGrant = {
          grantId: randomUUID(),
          ownerId,
          enemyUid: state.uid,
          defId: state.defId,
          x: state.x,
          y: state.y,
          gold: rolled.gold,
          xp: rolled.xp,
          items: rolled.items,
          expiresAt: now + LOOT_TTL_MS,
          instanceKey: instKey,
          claimed: false,
        };
        this.grants.set(grant.grantId, grant);
        grants.push({
          grantId: grant.grantId,
          ownerId: grant.ownerId,
          enemyUid: grant.enemyUid,
          defId: grant.defId,
          x: grant.x,
          y: grant.y,
          gold: grant.gold,
          xp: grant.xp,
          items: grant.items,
          expiresAt: grant.expiresAt,
        });
      }
      state.contributors.clear();
    }

    return {
      ok: true,
      damage,
      hp: state.hp,
      maxHp: state.maxHp,
      killed,
      x: state.x,
      y: state.y,
      grants,
    };
  }

  processPickupIntent(
    serverId: string,
    mapId: MapId,
    instanceId: string,
    userId: string,
    grantId: string,
    playerX: number,
    playerY: number,
    now = Date.now()
  ): PickupIntentResult {
    this.cleanupExpired(now);
    const grant = this.grants.get(grantId);
    const expectedInstKey = this.instanceKey(serverId, mapId, instanceId);
    if (!grant || grant.instanceKey !== expectedInstKey || now > grant.expiresAt) {
      return { ok: false, reason: "Chiến lợi phẩm không tồn tại hoặc đã hết hạn." };
    }
    if (grant.ownerId !== userId) {
      return { ok: false, reason: "Chiến lợi phẩm này thuộc quyền sở hữu của người chơi khác." };
    }
    if (grant.claimed) {
      return { ok: false, reason: "Chiến lợi phẩm này đã được nhặt trước đó." };
    }
    if (!Number.isFinite(playerX) || !Number.isFinite(playerY) || Math.hypot(playerX - grant.x, playerY - grant.y) > MAX_PICKUP_RANGE_PX) {
      return { ok: false, reason: "Bạn đang đứng quá xa vật phẩm rơi." };
    }

    grant.claimed = true;
    this.grants.delete(grant.grantId);
    return {
      ok: true,
      grant: {
        grantId: grant.grantId,
        ownerId: grant.ownerId,
        enemyUid: grant.enemyUid,
        defId: grant.defId,
        x: grant.x,
        y: grant.y,
        gold: grant.gold,
        xp: grant.xp,
        items: grant.items,
        expiresAt: grant.expiresAt,
      },
    };
  }

  rollCoopEnemyRewards(
    defId: string,
    memberIds: readonly string[]
  ): Record<string, { gold: number; xp: number; items: AuthoritativeLootItem[] }> | undefined {
    if (!ENEMIES[defId] || memberIds.length === 0) return undefined;
    const out: Record<string, { gold: number; xp: number; items: AuthoritativeLootItem[] }> = {};
    for (const id of memberIds) {
      out[id] = this.rollRewardsForDef(defId);
    }
    return out;
  }

  private rollRewardsForDef(defId: string): { gold: number; xp: number; items: AuthoritativeLootItem[] } {
    const edef = ENEMIES[defId];
    if (!edef) return { gold: 0, xp: 0, items: [] };
    const [gMin, gMax] = edef.gold;
    const gold = gMin + Math.floor(Math.random() * (Math.max(gMin, gMax) - gMin + 1));
    const items = rollEnemyDropTable(defId).map((drop) => ({
      defId: drop.itemId,
      qty: drop.qty,
      ...(drop.enhanceLevel > 0 ? { enhanceLevel: drop.enhanceLevel } : {}),
    }));
    return { gold, xp: edef.xp, items };
  }

  private computeServerDamage(player: PlayerNetSnapshot, enemyDef: number, rawSkillMult = 1): number {
    const cls = CLASSES.find((entry) => entry.id === player.classId);
    const weapon = player.equip.weapon;
    const weaponDef = weapon ? ITEMS[weapon.defId] : undefined;
    const enhBonus = weapon ? 1 + weapon.enh * 0.08 : 1;
    const baseWeaponPower = weaponDef
      ? Math.max(weaponDef.baseStats?.atk ?? 0, weaponDef.baseStats?.mag ?? 0, 14)
      : 10;
    const classBasePower = cls?.baseStats.atk ?? 16;
    const skillMult = typeof rawSkillMult === "number" && Number.isFinite(rawSkillMult)
      ? Math.max(0.4, Math.min(3.2, rawSkillMult))
      : 1.0;
    const offense = (classBasePower + player.level * 4.5 + baseWeaponPower * enhBonus) * skillMult;
    const mitigated = Math.max(1, Math.round(offense - enemyDef * 0.45));
    return mitigated;
  }

  private cleanupExpired(now: number): void {
    if (now - this.lastCleanupAt < 10_000) return;
    this.lastCleanupAt = now;
    for (const [grantId, grant] of this.grants) {
      if (grant.claimed || now > grant.expiresAt) {
        this.grants.delete(grantId);
      }
    }
    for (const [key, enemy] of this.enemies) {
      if (enemy.respawnAt > 0 && now - enemy.respawnAt > 60_000) {
        this.enemies.delete(key);
      }
    }
  }
}
