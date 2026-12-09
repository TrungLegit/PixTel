import { sfx } from "../audio/chiptuneSynth";
import { ITEMS, canClassEquip } from "../data/items";
import { EQUIP_SLOTS, type ClassId, type ElementType, type ItemDef, type RecipeDef } from "../data/types";
import type { EnemyEntity } from "../world/entities";
import type { CombatContext } from "./combat";
import type { InventorySystem } from "./inventorySystem";

export type PassiveDamageFn = (
  target: EnemyEntity,
  damage: number,
  crit: boolean,
  hitPreset: string,
  element?: ElementType,
  kbX?: number,
  kbY?: number,
  poiseMult?: number
) => void;

/**
 * Event-driven Item Passive, Curse, Shield, Stealth, Bleed & Set-Aura Manager.
 * Keeps combat loop clean by encapsulating cooldowns, hit counters, shield stacks, and hidden recipe triggers.
 */
export class ItemEffectSystem {
  cooldowns: Record<string, number> = {};
  hitCounters: Record<string, number> = {};
  standStillTimer = 0;
  lastPlayerX = 0;
  lastPlayerY = 0;
  regenTick = 0;
  forgeAuraTick = 0;
  permafrostTick = 0;
  tempestAuraTick = 0;

  shieldHp = 0;
  shieldMaxHp = 0;
  shieldTimer = 0;
  bloodShieldStacks = 0;
  stealthTimer = 0;

  activeSetAura: { setId: string; color: string; label: string } | null = null;

  private _hasEquipCache = false;
  private _cachedInv: InventorySystem | null = null;
  private _cachedClassId: ClassId | undefined = undefined;
  private _cachedWpn: unknown = undefined;
  private _cachedHlm: unknown = undefined;
  private _cachedArm: unknown = undefined;
  private _cachedAcc: unknown = undefined;
  private _cachedWpnId = "";
  private _cachedHlmId = "";
  private _cachedArmId = "";
  private _cachedAccId = "";
  private _cachedPassives = new Set<string>();
  private _cachedAuraSetId: string | null = null;
  private _cachedActiveSetAura: { setId: string; color: string; label: string } | null = null;

  private _enemySnapPool: EnemyEntity[][] = [];
  private _enemySnapDepth = 0;
  private _bleedEnemyScratch: EnemyEntity[] = [];
  private _bleedDmgScratch: number[] = [];
  private _nearestTargets: EnemyEntity[] = [];
  private _nearestDistSq: number[] = [];

  private _acquireEnemySnap(enemies: readonly EnemyEntity[]): EnemyEntity[] {
    let buf = this._enemySnapPool[this._enemySnapDepth];
    if (!buf) {
      buf = [];
      this._enemySnapPool[this._enemySnapDepth] = buf;
    }
    this._enemySnapDepth++;
    const len = enemies.length;
    buf.length = len;
    for (let i = 0; i < len; i++) {
      buf[i] = enemies[i];
    }
    return buf;
  }

  private _releaseEnemySnap(buf: EnemyEntity[]): void {
    buf.length = 0;
    this._enemySnapDepth--;
  }

  private _collectNearestWithin(
    enemies: readonly EnemyEntity[],
    cx: number,
    cy: number,
    baseRadius: number,
    addEnemyRadius: boolean,
    maxCount: number,
    exclude?: EnemyEntity
  ): number {
    let count = 0;
    const targets = this._nearestTargets;
    const dists = this._nearestDistSq;
    const len = enemies.length;
    for (let i = 0; i < len; i++) {
      const en = enemies[i];
      if (en === exclude || en.hp <= 0) continue;
      const r = addEnemyRadius ? baseRadius + en.radius : baseRadius;
      const dx = en.x - cx;
      const dy = en.y - cy;
      if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
      const dSq = dx * dx + dy * dy;
      if (dSq > r * r) continue;
      if (count < maxCount) {
        let pos = count;
        while (pos > 0 && dSq < dists[pos - 1]) {
          targets[pos] = targets[pos - 1];
          dists[pos] = dists[pos - 1];
          pos--;
        }
        targets[pos] = en;
        dists[pos] = dSq;
        count++;
      } else if (dSq < dists[maxCount - 1]) {
        let pos = maxCount - 1;
        while (pos > 0 && dSq < dists[pos - 1]) {
          targets[pos] = targets[pos - 1];
          dists[pos] = dists[pos - 1];
          pos--;
        }
        targets[pos] = en;
        dists[pos] = dSq;
      }
    }
    return count;
  }

  private _syncEquipCache(inv: InventorySystem, classId?: ClassId): Set<string> {
    const eq = inv.equipment;
    const wpn = eq.weapon;
    const hlm = eq.helmet;
    const arm = eq.armor;
    const acc = eq.accessory;
    const wpnId = wpn ? wpn.defId : "";
    const hlmId = hlm ? hlm.defId : "";
    const armId = arm ? arm.defId : "";
    const accId = acc ? acc.defId : "";
    if (
      this._hasEquipCache &&
      this._cachedInv === inv &&
      this._cachedClassId === classId &&
      this._cachedWpn === wpn &&
      this._cachedHlm === hlm &&
      this._cachedArm === arm &&
      this._cachedAcc === acc &&
      this._cachedWpnId === wpnId &&
      this._cachedHlmId === hlmId &&
      this._cachedArmId === armId &&
      this._cachedAccId === accId
    ) {
      return this._cachedPassives;
    }
    this._hasEquipCache = true;
    this._cachedInv = inv;
    this._cachedClassId = classId;
    this._cachedWpn = wpn;
    this._cachedHlm = hlm;
    this._cachedArm = arm;
    this._cachedAcc = acc;
    this._cachedWpnId = wpnId;
    this._cachedHlmId = hlmId;
    this._cachedArmId = armId;
    this._cachedAccId = accId;

    const ids = this._cachedPassives;
    ids.clear();
    for (let i = 0; i < EQUIP_SLOTS.length; i++) {
      const inst = eq[EQUIP_SLOTS[i]];
      if (!inst) continue;
      const def = ITEMS[inst.defId];
      if (!def || (classId && !canClassEquip(def, classId))) continue;
      if (def.passive?.id) ids.add(def.passive.id);
    }

    const activeSets = inv.getActiveSetBonuses(classId);
    let auraSetId: string | null = null;
    let auraObj: { setId: string; color: string; label: string } | null = null;
    for (let i = 0; i < activeSets.length; i++) {
      const s = activeSets[i];
      if (s.threeActive && s.def.threePieceAuraColor) {
        auraSetId = s.def.id;
        auraObj = {
          setId: s.def.id,
          color: s.def.threePieceAuraColor,
          label: s.def.threePieceAuraLabel ?? s.def.name,
        };
        break;
      }
    }
    this._cachedAuraSetId = auraSetId;
    this._cachedActiveSetAura = auraObj;
    return ids;
  }

  reset() {
    this.cooldowns = {};
    this.hitCounters = {};
    this.standStillTimer = 0;
    this.lastPlayerX = 0;
    this.lastPlayerY = 0;
    this.regenTick = 0;
    this.forgeAuraTick = 0;
    this.permafrostTick = 0;
    this.tempestAuraTick = 0;
    this.shieldHp = 0;
    this.shieldMaxHp = 0;
    this.shieldTimer = 0;
    this.bloodShieldStacks = 0;
    this.stealthTimer = 0;
    this.activeSetAura = null;
    this._hasEquipCache = false;
    this._cachedInv = null;
    this._cachedClassId = undefined;
    this._cachedWpn = undefined;
    this._cachedHlm = undefined;
    this._cachedArm = undefined;
    this._cachedAcc = undefined;
    this._cachedWpnId = "";
    this._cachedHlmId = "";
    this._cachedArmId = "";
    this._cachedAccId = "";
    this._cachedPassives.clear();
    this._cachedAuraSetId = null;
    this._cachedActiveSetAura = null;
    this._enemySnapDepth = 0;
    this._bleedEnemyScratch.length = 0;
    this._bleedDmgScratch.length = 0;
  }

  getEquippedPassiveIds(inv: InventorySystem, classId?: ClassId): Set<string> {
    return this._syncEquipCache(inv, classId);
  }

  getCooldown(passiveId: string): number {
    return Math.max(0, this.cooldowns[passiveId] ?? 0);
  }

  addShield(amount: number, durationSec = 10, maxCap?: number) {
    if (amount <= 0) return;
    const cap = maxCap ?? Math.max(this.shieldMaxHp, this.shieldHp + amount);
    this.shieldMaxHp = Math.max(this.shieldMaxHp, cap);
    this.shieldHp = Math.min(this.shieldMaxHp, this.shieldHp + amount);
    this.shieldTimer = Math.max(this.shieldTimer, durationSec);
  }

  /** Evaluates whether a hidden or normal recipe is revealed/craftable. */
  isHiddenRecipeUnlocked(
    recipe: RecipeDef,
    inv: InventorySystem,
    unlockedHiddenItems: Set<string>,
    unlockedHiddenRecipes: Set<string>
  ): boolean {
    if (!recipe.isHidden && !recipe.isHiddenRecipe) return true;
    if (unlockedHiddenRecipes.has(recipe.id) || unlockedHiddenItems.has(recipe.resultDefId)) {
      return true;
    }
    if (recipe.hiddenUnlockRule === "dual_armor_owned") {
      return inv.hasItemAnywhere("ar_bloodstone_plate") && inv.hasItemAnywhere("ar_briar_cloak");
    }
    if (recipe.hiddenUnlockRule === "vanguard_boss2_kill") {
      return false; // Unlocked strictly upon defeating Boss Vùng 2 (Blight Root) with wp_vanguard_chipped
    }
    if (recipe.revealMaterialId && inv.countItem(recipe.revealMaterialId) > 0) {
      return true;
    }
    return false;
  }

  /** Checks boss kill unlock triggers (e.g. carrying wp_vanguard_chipped while defeating Boss Vùng 2). */
  checkBossKillHiddenUnlocks(bossDefId: string, inv: InventorySystem): string[] {
    const unlocked: string[] = [];
    if (
      bossDefId === "boss_blight_root" &&
      (inv.countItem("wp_vanguard_chipped") > 0 || inv.equipment.weapon?.defId === "wp_vanguard_chipped")
    ) {
      unlocked.push("rec_wp_starfall_blade");
    }
    return unlocked;
  }

  getAggroMultiplier(inv: InventorySystem, classId?: ClassId): number {
    if (this.stealthTimer > 0) return 0;
    const passives = this._syncEquipCache(inv, classId);
    return passives.has("stealth_range") ? 0.75 : 1.0;
  }

  update(ctx: CombatContext, dt: number, dealPassiveDamage?: PassiveDamageFn) {
    const { player, inv, spawner, vfx } = ctx;

    const cds = this.cooldowns;
    for (const k in cds) {
      const v = cds[k];
      if (v > 0) {
        cds[k] = v > dt ? v - dt : 0;
      }
    }

    if (this.stealthTimer > 0) {
      this.stealthTimer = Math.max(0, this.stealthTimer - dt);
    }
    player.stealthTime = this.stealthTimer;

    if (this.shieldTimer > 0) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      if (this.shieldTimer <= 0) {
        this.shieldHp = 0;
        this.shieldMaxHp = 0;
        this.bloodShieldStacks = 0;
      }
    }
    player.shieldHp = this.shieldHp;
    player.shieldMaxHp = this.shieldMaxHp;

    const passives = this._syncEquipCache(inv, player.classId);
    const auraSetId = this._cachedAuraSetId;
    this.activeSetAura = this._cachedActiveSetAura;
    player.activeSetAuraColor = this.activeSetAura?.color ?? null;

    // Track stand-still duration for Áo Choàng Gai Cổ Thụ (3s -> 2% HP/s, +1% if set_forest 3/3)
    const mdx = player.x - this.lastPlayerX;
    const mdy = player.y - this.lastPlayerY;
    this.lastPlayerX = player.x;
    this.lastPlayerY = player.y;
    if (mdx * mdx + mdy * mdy < 0.64 && player.dashing <= 0 && !player.charging) {
      this.standStillTimer += dt;
    } else {
      this.standStillTimer = 0;
      this.regenTick = 0;
    }

    if ((passives.has("thorns_regen") || auraSetId === "set_forest") && this.standStillTimer >= 3.0) {
      this.regenTick += dt;
      if (this.regenTick >= 1.0 && player.hp < player.maxHp) {
        this.regenTick -= 1.0;
        const pct = (passives.has("thorns_regen") ? 0.02 : 0) + (auraSetId === "set_forest" ? 0.01 : 0);
        const heal = Math.max(1, Math.round(player.maxHp * pct));
        player.hp = Math.min(player.maxHp, player.hp + heal);
        vfx.spawnDamageText(player.x, player.y - 14, `+${heal} HP`, { color: "#4ade80" });
      }
    }

    // Set Tâm Lò 3/3 aura: scorches nearby enemies every 1.2s
    if (auraSetId === "set_forge" && dealPassiveDamage) {
      this.forgeAuraTick += dt;
      if (this.forgeAuraTick >= 1.2) {
        this.forgeAuraTick = 0;
        const dmg = Math.max(3, Math.round(player.atk * 0.25));
        const snap = this._acquireEnemySnap(spawner.enemies);
        try {
          for (let i = 0; i < snap.length; i++) {
            const en = snap[i];
            const r = 44 + en.radius;
            const dx = en.x - player.x;
            const dy = en.y - player.y;
            if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
            if (dx * dx + dy * dy <= r * r) {
              en.burnTime = Math.max(en.burnTime, 2.0);
              dealPassiveDamage(en, dmg, false, "hit-fire", "fire", 0, 0, 0.3);
            }
          }
        } finally {
          this._releaseEnemySnap(snap);
        }
      }
    }

    // Set Hải Triều Phong Lôi 3/3 aura: zaps nearest enemy within 76px & restores stamina every 1.4s
    if (auraSetId === "set_tempest_tide") {
      this.tempestAuraTick += dt;
      if (this.tempestAuraTick >= 1.4) {
        this.tempestAuraTick = 0;
        player.stamina = Math.min(player.maxStamina, player.stamina + 4);
        if (dealPassiveDamage) {
          let near: EnemyEntity | null = null;
          let nearDistSq = Infinity;
          const enemies = spawner.enemies;
          for (let i = 0; i < enemies.length; i++) {
            const en = enemies[i];
            if (en.hp <= 0) continue;
            const r = 76 + en.radius;
            const dx = en.x - player.x;
            const dy = en.y - player.y;
            if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
            const dSq = dx * dx + dy * dy;
            if (dSq <= r * r && dSq < nearDistSq) {
              nearDistSq = dSq;
              near = en;
            }
          }
          if (near) {
            vfx.spawnPooled("zap-hit", { x: near.x, y: near.y - 6, scale: 0.78 });
            dealPassiveDamage(near, Math.max(4, Math.round(player.atk * 0.35)), false, "zap-hit", "volt", 0, 0, 0.4);
          }
        }
      }
    }

    // Vương Miện Băng Vĩnh Cửu (permafrost_aura) + Set Cực Hàn Chân Không 3/3: làm chậm & sát thương Băng/Hư Không mỗi 1.2s
    if ((passives.has("permafrost_aura") || auraSetId === "set_frost_void") && dealPassiveDamage) {
      this.permafrostTick += dt;
      if (this.permafrostTick >= 1.2) {
        this.permafrostTick = 0;
        const rad = auraSetId === "set_frost_void" ? 66 : 54;
        const mult = (passives.has("permafrost_aura") ? 0.3 : 0) + (auraSetId === "set_frost_void" ? 0.22 : 0);
        const elem: ElementType = auraSetId === "set_frost_void" && !passives.has("permafrost_aura") ? "void" : "ice";
        const pDmg = Math.max(3, Math.round(player.atk * mult));
        let hitAny = false;
        const snap = this._acquireEnemySnap(spawner.enemies);
        try {
          for (let i = 0; i < snap.length; i++) {
            const en = snap[i];
            if (en.hp <= 0) continue;
            const r = rad + en.radius;
            const dx = en.x - player.x;
            const dy = en.y - player.y;
            if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
            if (dx * dx + dy * dy <= r * r) {
              en.slowTime = Math.max(en.slowTime, 2.2);
              dealPassiveDamage(en, pDmg, false, "ice-shatter", elem, 0, 0, 0.35);
              hitAny = true;
            }
          }
        } finally {
          this._releaseEnemySnap(snap);
        }
        if (hitAny) {
          vfx.spawnPooled("ice-nova", { x: player.x, y: player.y, scale: 0.75 });
        }
      }
    }

    // Tick Bleed DOT stacks on enemies (4% ATK/s per stack, up to 3 stacks, 3s)
    if (dealPassiveDamage) {
      const enemies = spawner.enemies;
      let bleedHitCount = 0;
      for (let i = 0; i < enemies.length; i++) {
        const en = enemies[i];
        if ((en.bleedTime ?? 0) > 0 && (en.bleedStacks ?? 0) > 0) {
          en.bleedTime = Math.max(0, (en.bleedTime ?? 0) - dt);
          en.bleedTick = (en.bleedTick ?? 0) - dt;
          if (en.bleedTick <= 0) {
            en.bleedTick = 1.0;
            this._bleedEnemyScratch[bleedHitCount] = en;
            this._bleedDmgScratch[bleedHitCount] = Math.max(2, Math.round(player.atk * 0.04 * (en.bleedStacks ?? 1)));
            bleedHitCount++;
          }
          if (en.bleedTime <= 0) {
            en.bleedStacks = 0;
          }
        }
      }
      if (bleedHitCount > 0) {
        for (let i = 0; i < bleedHitCount; i++) {
          const en = this._bleedEnemyScratch[i];
          const bleedDmg = this._bleedDmgScratch[i];
          this._bleedEnemyScratch[i] = undefined!;
          if (en.hp > 0) {
            dealPassiveDamage(en, bleedDmg, false, "hit-fire", undefined, 0, 0, 0.15);
          }
        }
      }
    }
  }

  onHit(
    ctx: CombatContext,
    target: EnemyEntity,
    damageDealt: number,
    isCrit: boolean,
    opts?: { fromPassive?: boolean; dealPassiveDamage?: PassiveDamageFn }
  ) {
    if (opts?.fromPassive) return;
    const { player, inv, spawner, vfx } = ctx;
    const passives = this._syncEquipCache(inv, player.classId);

    // Lifesteal (stats + Lưỡi Hái Nhật Thực 8%)
    const lsPct = player.lifestealPct ?? 0;
    if (lsPct > 0 && damageDealt > 0 && player.hp < player.maxHp) {
      const heal = Math.max(1, Math.round((damageDealt * lsPct) / 100));
      player.hp = Math.min(player.maxHp, player.hp + heal);
    }

    // Trượng Lôi Đình Tí Hon: Mỗi đòn thứ 3 phóng sét nảy 2 mục tiêu gần nhất (50% DMG)
    if (passives.has("chain_lightning") && opts?.dealPassiveDamage) {
      this.hitCounters.chain_lightning = (this.hitCounters.chain_lightning ?? 0) + 1;
      if (this.hitCounters.chain_lightning % 3 === 0) {
        const count = this._collectNearestWithin(spawner.enemies, target.x, target.y, 140, false, 2, target);
        if (count > 0) {
          const t0 = this._nearestTargets[0];
          const t1 = count > 1 ? this._nearestTargets[1] : null;
          const arcDmg = Math.max(3, Math.round(damageDealt * 0.5));
          vfx.spawnPooled("zap-hit", { x: t0.x, y: t0.y - 6, scale: 0.85 });
          opts.dealPassiveDamage(t0, arcDmg, false, "zap-hit", "volt", 0, 0, 0.5);
          if (t1 && t1.hp > 0) {
            vfx.spawnPooled("zap-hit", { x: t1.x, y: t1.y - 6, scale: 0.85 });
            opts.dealPassiveDamage(t1, arcDmg, false, "zap-hit", "volt", 0, 0, 0.5);
          }
          sfx.playShoot(960);
          vfx.spawnDamageText(target.x, target.y - 16, "⚡ CHAIN!", { color: "#60a5fa" });
        }
      }
    }

    // Lưỡi Hái Nhật Thực: Mỗi đòn thứ 4 chém lan hình bán nguyệt
    if (passives.has("eclipse_lifesteal") && opts?.dealPassiveDamage) {
      this.hitCounters.eclipse_cleave = (this.hitCounters.eclipse_cleave ?? 0) + 1;
      if (this.hitCounters.eclipse_cleave % 4 === 0) {
        const ang = player.aimAngle;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        vfx.spawnPooled("eclipse-reap", {
          x: player.x + cosA * 18,
          y: player.y + sinA * 18,
          angle: ang,
          scale: 1.0,
        });
        const cleaveDmg = Math.max(4, Math.round(player.atk * 0.75));
        const kbX = cosA * 0.5;
        const kbY = sinA * 0.5;
        const snap = this._acquireEnemySnap(spawner.enemies);
        try {
          for (let i = 0; i < snap.length; i++) {
            const en = snap[i];
            if (en === target || en.hp <= 0) continue;
            const r = 62 + en.radius;
            const dx = en.x - player.x;
            const dy = en.y - player.y;
            if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
            if (dx * dx + dy * dy <= r * r) {
              let diff = Math.atan2(dy, dx) - ang;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              if (Math.abs(diff) <= Math.PI * 0.55) {
                opts.dealPassiveDamage(en, cleaveDmg, false, "explode-plasma", "void", kbX, kbY, 0.9);
              }
            }
          }
        } finally {
          this._releaseEnemySnap(snap);
        }
      }
    }

    // Búa Tạ Lò Nung: Đòn thứ 4 đập đất làm choáng 1s bán kính 48px
    if (passives.has("quake_stun")) {
      this.hitCounters.quake_stun = (this.hitCounters.quake_stun ?? 0) + 1;
      if (this.hitCounters.quake_stun % 4 === 0) {
        const cx = target.x;
        const cy = target.y;
        vfx.spawnPooled("ground-slam", { x: cx, y: cy, scale: 1.0 });
        vfx.spawnDamageText(cx, cy - 16, "★ QUAKE STUN!", { color: "#fb923c", crit: true });
        sfx.playExplosion();
        const enemies = spawner.enemies;
        for (let i = 0; i < enemies.length; i++) {
          const en = enemies[i];
          const r = 48 + en.radius;
          const dx = en.x - cx;
          const dy = en.y - cy;
          if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
          if (dx * dx + dy * dy <= r * r) {
            en.stunTime = Math.max(en.stunTime, 1.0);
          }
        }
      }
    }

    // Loạt Gió Xoáy (gale_volley): Đòn thứ 3 phóng lưỡi gió cắt 2 mục tiêu lân cận (55% DMG, hệ Phong) & +15% tốc chạy 2s
    if (passives.has("gale_volley") && opts?.dealPassiveDamage) {
      this.hitCounters.gale_volley = (this.hitCounters.gale_volley ?? 0) + 1;
      if (this.hitCounters.gale_volley % 3 === 0) {
        player.speedBuffTime = Math.max(player.speedBuffTime, 2.0);
        player.speedBuffPct = Math.max(player.speedBuffPct, 0.15);
        const count = this._collectNearestWithin(spawner.enemies, target.x, target.y, 96, true, 2);
        const t0 = count > 0 ? this._nearestTargets[0] : null;
        const t1 = count > 1 ? this._nearestTargets[1] : null;
        const galeDmg = Math.max(3, Math.round(damageDealt * 0.55));
        vfx.spawnPooled("ranger-volley", { x: target.x, y: target.y - 6, scale: 0.85 });
        if (t0 && t0.hp > 0) opts.dealPassiveDamage(t0, galeDmg, false, "ranger-shot", "wind", 0, 0, 0.55);
        if (t1 && t1.hp > 0) opts.dealPassiveDamage(t1, galeDmg, false, "ranger-shot", "wind", 0, 0, 0.55);
        vfx.spawnDamageText(target.x, target.y - 16, "🌪 GALE!", { color: "#5ef2c8" });
      }
    }

    // Nọc Độc Ăn Mòn (venom_corrosion): Đòn thứ 2 tiêm độc Mộc 3.5s + ăn mòn giáp (vulnTime 2.5s) + 35% ATK
    if (passives.has("venom_corrosion") && this.getCooldown("venom_corrosion") <= 0) {
      this.hitCounters.venom_corrosion = (this.hitCounters.venom_corrosion ?? 0) + 1;
      if (this.hitCounters.venom_corrosion % 2 === 0) {
        this.cooldowns.venom_corrosion = 1.2;
        target.poisonTime = Math.max(target.poisonTime, 3.5);
        target.vulnTime = Math.max(target.vulnTime, 2.5);
        vfx.spawnPooled("acid-splash", { x: target.x, y: target.y - 4, scale: 0.85 });
        vfx.spawnDamageText(target.x, target.y - 16, "☣ CORRODE!", { color: "#4ade80" });
        if (opts?.dealPassiveDamage) {
          opts.dealPassiveDamage(target, Math.max(3, Math.round(player.atk * 0.35)), false, "hit-poison", "nature", 0, 0, 0.45);
        }
      }
    }

    // Mắt Ưng Khóa Tâm (hawkeye_focus): Đòn thứ 3 kích hoạt +14% ATK, +12% Crit 3s (& nạp tên Quickstep cho Xạ Thủ)
    if (passives.has("hawkeye_focus") && this.getCooldown("hawkeye_focus") <= 0) {
      this.hitCounters.hawkeye_focus = (this.hitCounters.hawkeye_focus ?? 0) + 1;
      if (this.hitCounters.hawkeye_focus % 3 === 0) {
        this.cooldowns.hawkeye_focus = 3.2;
        player.atkBuffTime = Math.max(player.atkBuffTime, 3.0);
        player.atkBuffPct = Math.max(player.atkBuffPct, 0.14);
        player.atkBuffCrit = Math.max(player.atkBuffCrit, 12);
        if (player.classId === "chroma_ranger") {
          player.quickstepBuffTime = Math.max(player.quickstepBuffTime ?? 0, 1.8);
        }
        vfx.spawnPooled("crit-gold", { x: player.x, y: player.y - 12, scale: 0.8 });
        vfx.spawnDamageText(player.x, player.y - 20, "🎯 MẮT ƯNG (+12% CRIT)", { color: "#5ef2ff" });
      }
    }

    // Dung Nham Bộc Phá (magma_detonation): Đòn thứ 3 kích nổ dung nham 52px gây 85% ATK Hỏa + Thiêu đốt 3s
    if (passives.has("magma_detonation") && this.getCooldown("magma_detonation") <= 0 && opts?.dealPassiveDamage) {
      this.hitCounters.magma_detonation = (this.hitCounters.magma_detonation ?? 0) + 1;
      if (this.hitCounters.magma_detonation % 3 === 0) {
        this.cooldowns.magma_detonation = 1.8;
        const mx = target.x;
        const my = target.y;
        const magmaDmg = Math.max(6, Math.round(player.atk * 0.85));
        vfx.spawnPooled("explode-fire", { x: mx, y: my, scale: 0.95 });
        vfx.spawnDamageText(mx, my - 18, "🔥 MAGMA!", { color: "#ff7b54", crit: true });
        const snap = this._acquireEnemySnap(spawner.enemies);
        try {
          for (let i = 0; i < snap.length; i++) {
            const en = snap[i];
            if (en.hp <= 0) continue;
            const r = 52 + en.radius;
            const dx = en.x - mx;
            const dy = en.y - my;
            if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
            if (dx * dx + dy * dy <= r * r) {
              en.burnTime = Math.max(en.burnTime, 3.0);
              opts.dealPassiveDamage(en, magmaDmg, false, "hit-fire", "fire", 0, 0, 0.85);
            }
          }
        } finally {
          this._releaseEnemySnap(snap);
        }
      }
    }

    // Hố Đen Co Rút (void_implosion): Đòn thứ 3 hút quái bán kính 68px về tâm, gây 90% ATK Hư Không + Nhiễu loạn 2.5s
    if (passives.has("void_implosion") && this.getCooldown("void_implosion") <= 0 && opts?.dealPassiveDamage) {
      this.hitCounters.void_implosion = (this.hitCounters.void_implosion ?? 0) + 1;
      if (this.hitCounters.void_implosion % 3 === 0) {
        this.cooldowns.void_implosion = 2.2;
        const vx = target.x;
        const vy = target.y;
        const voidDmg = Math.max(7, Math.round(player.atk * 0.9));
        vfx.spawnPooled("explode-void", { x: vx, y: vy, scale: 1.0 });
        vfx.spawnDamageText(vx, vy - 18, "✦ HƯ KHÔNG HÚT!", { color: "#c084fc", crit: true });
        const snap = this._acquireEnemySnap(spawner.enemies);
        try {
          for (let i = 0; i < snap.length; i++) {
            const en = snap[i];
            if (en.hp <= 0) continue;
            const r = 68 + en.radius;
            const dx = vx - en.x;
            const dy = vy - en.y;
            if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
            const dSq = dx * dx + dy * dy;
            if (dSq <= r * r) {
              if (dSq > 36 && !en.isBoss) {
                const d = Math.sqrt(dSq);
                const pull = Math.min(16, d * 0.45);
                ctx.world.moveWithCollision(en, (dx / d) * pull, (dy / d) * pull, en.radius * 0.7);
              }
              en.disruptTime = Math.max(en.disruptTime, 2.5);
              opts.dealPassiveDamage(en, voidDmg, false, "explode-void", "void", 0, 0, 1.0);
            }
          }
        } finally {
          this._releaseEnemySnap(snap);
        }
      }
    }

    // Quang Phổ Phân Tách (prism_split_shot): Đòn thứ 3 tán sắc 3 tia Lăng Kính tới quái trong 150px (65% DMG)
    if (passives.has("prism_split_shot") && opts?.dealPassiveDamage) {
      this.hitCounters.prism_split_shot = (this.hitCounters.prism_split_shot ?? 0) + 1;
      if (this.hitCounters.prism_split_shot % 3 === 0) {
        const count = this._collectNearestWithin(spawner.enemies, target.x, target.y, 150, false, 3);
        const t0 = count > 0 ? this._nearestTargets[0] : null;
        const t1 = count > 1 ? this._nearestTargets[1] : null;
        const t2 = count > 2 ? this._nearestTargets[2] : null;
        const splitDmg = Math.max(6, Math.round(damageDealt * 0.65));
        vfx.spawnPooled("ranger-prism", { x: target.x, y: target.y - 6, scale: 1.0 });
        if (t0 && t0.hp > 0) opts.dealPassiveDamage(t0, splitDmg, true, "crit-gold", "prism", 0, 0, 1.1);
        if (t1 && t1.hp > 0) opts.dealPassiveDamage(t1, splitDmg, true, "crit-gold", "prism", 0, 0, 1.1);
        if (t2 && t2.hp > 0) opts.dealPassiveDamage(t2, splitDmg, true, "crit-gold", "prism", 0, 0, 1.1);
        vfx.spawnDamageText(target.x, target.y - 18, "❖ PRISM SPLIT!", { color: "#ff88f2", crit: true });
      }
    }

    // Hư Không Hộ Kích (void_aegis_strike): Đòn thứ 4 nổ xung Hư Không 70% ATK & tạo Khiên 8% MaxHP (tối đa 22% MaxHP)
    if (passives.has("void_aegis_strike")) {
      this.hitCounters.void_aegis_strike = (this.hitCounters.void_aegis_strike ?? 0) + 1;
      if (this.hitCounters.void_aegis_strike % 4 === 0) {
        const shieldGain = Math.max(6, Math.round(player.maxHp * 0.08));
        this.addShield(shieldGain, 7.0, Math.max(shieldGain, Math.round(player.maxHp * 0.22)));
        player.shieldHp = this.shieldHp;
        player.shieldMaxHp = this.shieldMaxHp;
        vfx.spawnPooled("portal-void", { x: target.x, y: target.y - 4, scale: 0.88 });
        vfx.spawnDamageText(player.x, player.y - 18, `🛡 +${shieldGain} VOID AEGIS`, { color: "#a855f7" });
        if (opts?.dealPassiveDamage) {
          const vDmg = Math.max(5, Math.round(player.atk * 0.7));
          const tx = target.x;
          const ty = target.y;
          const snap = this._acquireEnemySnap(spawner.enemies);
          try {
            for (let i = 0; i < snap.length; i++) {
              const en = snap[i];
              if (en.hp <= 0) continue;
              const r = 54 + en.radius;
              const dx = en.x - tx;
              const dy = en.y - ty;
              if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
              if (dx * dx + dy * dy <= r * r) {
                opts.dealPassiveDamage(en, vDmg, false, "explode-void", "void", 0, 0, 0.9);
              }
            }
          } finally {
            this._releaseEnemySnap(snap);
          }
        }
      }
    }

    // Phá Băng Đột Kích (shatter_ambush): Đánh mục tiêu đang Băng/Chậm/Choáng/Trói gây nổ Băng 80% ATK (CD 2.0s)
    if (
      passives.has("shatter_ambush") &&
      this.getCooldown("shatter_ambush") <= 0 &&
      opts?.dealPassiveDamage &&
      (target.slowTime > 0 || target.stunTime > 0 || target.rootTime > 0 || target.element === "ice")
    ) {
      this.cooldowns.shatter_ambush = 2.0;
      const shDmg = Math.max(6, Math.round(player.atk * 0.8));
      vfx.spawnPooled("ice-shatter", { x: target.x, y: target.y - 6, scale: 0.95 });
      vfx.spawnDamageText(target.x, target.y - 18, "❄ SHATTER!", { color: "#67e8f9", crit: true });
      opts.dealPassiveDamage(target, shDmg, true, "ice-shatter", "ice", 0, 0, 1.3);
    }

    // Cộng Hưởng Đa Sắc (chromatic_resonance): Đòn thứ 4 bung xung Sắc Độ 80% (ATK+MAG), hồi +6 Thể lực & +15% ATK 3s
    if (passives.has("chromatic_resonance")) {
      this.hitCounters.chromatic_resonance = (this.hitCounters.chromatic_resonance ?? 0) + 1;
      if (this.hitCounters.chromatic_resonance % 4 === 0) {
        player.stamina = Math.min(player.maxStamina, player.stamina + 6);
        player.atkBuffTime = Math.max(player.atkBuffTime, 3.0);
        player.atkBuffPct = Math.max(player.atkBuffPct, 0.15);
        vfx.spawnPooled("arcane-burst", { x: target.x, y: target.y - 6, scale: 0.95 });
        vfx.spawnDamageText(target.x, target.y - 18, "✦ CHROMA PULSE!", { color: "#f472b6", crit: true });
        if (opts?.dealPassiveDamage) {
          const pulseDmg = Math.max(6, Math.round((player.atk + (player.mag ?? 0) * 0.6) * 0.8));
          const tx = target.x;
          const ty = target.y;
          const snap = this._acquireEnemySnap(spawner.enemies);
          try {
            for (let i = 0; i < snap.length; i++) {
              const en = snap[i];
              if (en.hp <= 0) continue;
              const r = 60 + en.radius;
              const dx = en.x - tx;
              const dy = en.y - ty;
              if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
              if (dx * dx + dy * dy <= r * r) {
                opts.dealPassiveDamage(en, pulseDmg, false, "arcane-burst", "chroma", 0, 0, 0.95);
              }
            }
          } finally {
            this._releaseEnemySnap(snap);
          }
        }
      }
    }

    if (isCrit) {
      this.onCrit(ctx, target, damageDealt, opts);
    }
  }

  onCrit(
    ctx: CombatContext,
    target: EnemyEntity,
    _damageDealt: number,
    opts?: { dealPassiveDamage?: PassiveDamageFn }
  ) {
    const { player, inv, spawner, vfx } = ctx;
    const passives = this._syncEquipCache(inv, player.classId);

    // Dao Găm Gai Rừng: Đòn chí mạng gây chảy máu 4% ATK/s trong 3s (tối đa 3 cộng dồn)
    if (passives.has("bleed_crit")) {
      target.bleedStacks = Math.min(3, (target.bleedStacks ?? 0) + 1);
      target.bleedTime = 3.0;
      target.bleedTick = target.bleedTick && target.bleedTick > 0 ? target.bleedTick : 0.6;
      vfx.spawnPooled("bleed-slash", { x: target.x, y: target.y - 6, scale: 0.9 });
      vfx.spawnDamageText(target.x, target.y - 18, `BLEED x${target.bleedStacks}`, { color: "#f43f5e" });
    }

    // Thánh Kiếm Sao Rơi: Chí mạng gọi sao rơi gây 140% ATK AoE (CD 6s)
    if (passives.has("starfall_crit") && this.getCooldown("starfall_crit") <= 0 && opts?.dealPassiveDamage) {
      this.cooldowns.starfall_crit = 6.0;
      const sx = target.x;
      const sy = target.y;
      const starDmg = Math.max(8, Math.round(player.atk * 1.4));
      vfx.spawnPooled("starfall-aoe", { x: sx, y: sy, scale: 1.05 });
      vfx.spawnDamageText(sx, sy - 22, "★ STARFALL!", { color: "#facc15", crit: true });
      sfx.playExplosion();
      const snap = this._acquireEnemySnap(spawner.enemies);
      try {
        for (let i = 0; i < snap.length; i++) {
          const en = snap[i];
          const r = 56 + en.radius;
          const dx = en.x - sx;
          const dy = en.y - sy;
          if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
          if (dx * dx + dy * dy <= r * r) {
            opts.dealPassiveDamage(en, starDmg, true, "crit-gold", "prism", 0, 0, 1.4);
          }
        }
      } finally {
        this._releaseEnemySnap(snap);
      }
    }

    // Băng Tinh Vũ (frost_starfall): Chí mạng giáng sao băng 60px gây 125% ATK Băng + Chậm 3.5s (CD 4.5s)
    if (passives.has("frost_starfall") && this.getCooldown("frost_starfall") <= 0 && opts?.dealPassiveDamage) {
      this.cooldowns.frost_starfall = 4.5;
      const fx = target.x;
      const fy = target.y;
      const frostDmg = Math.max(8, Math.round(player.atk * 1.25 + (player.mag ?? 0) * 0.4));
      vfx.spawnPooled("ice-nova", { x: fx, y: fy, scale: 1.05 });
      vfx.spawnDamageText(fx, fy - 22, "❄ BĂNG TINH VŨ!", { color: "#67e8f9", crit: true });
      sfx.playExplosion();
      const snap = this._acquireEnemySnap(spawner.enemies);
      try {
        for (let i = 0; i < snap.length; i++) {
          const en = snap[i];
          if (en.hp <= 0) continue;
          const r = 60 + en.radius;
          const dx = en.x - fx;
          const dy = en.y - fy;
          if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
          if (dx * dx + dy * dy <= r * r) {
            en.slowTime = Math.max(en.slowTime, 3.5);
            en.normalAmpTime = Math.max(en.normalAmpTime, 3.0);
            opts.dealPassiveDamage(en, frostDmg, true, "ice-shatter", "ice", 0, 0, 1.25);
          }
        }
      } finally {
        this._releaseEnemySnap(snap);
      }
    }

    // Xung Điện Hồi Kỹ (volt_cd_refund): Chí mạng giảm 0.75s hồi kỹ năng [E] & nạp +4 Overdrive [Q] (CD 1.5s)
    if (passives.has("volt_cd_refund") && this.getCooldown("volt_cd_refund") <= 0) {
      this.cooldowns.volt_cd_refund = 1.5;
      player.skillCd = Math.max(0, player.skillCd - 0.75);
      player.overdrive = Math.min(100, player.overdrive + 4);
      vfx.spawnPooled("zap-hit", { x: target.x, y: target.y - 6, scale: 0.75 });
      vfx.spawnDamageText(player.x, player.y - 18, "⚡ -0.75s [E]", { color: "#38bdf8" });
    }
  }

  onTakeDamage(
    ctx: CombatContext,
    incomingDmg: number,
    srcX: number,
    srcY: number,
    isFire = false,
    dealPassiveDamage?: PassiveDamageFn
  ): number {
    const { player, inv, spawner, vfx } = ctx;
    const passives = this._syncEquipCache(inv, player.classId);

    let dmg = incomingDmg;
    if (isFire) {
      if (passives.has("burn_immune")) return 0;
      const fireRes = Math.min(85, player.fireResPct ?? 0);
      if (fireRes > 0) {
        dmg = Math.max(1, Math.round(dmg * (1 - fireRes / 100)));
      }
    }

    // Huyết Giáp Cuồng Huyết (Curse): Nhận thêm +18% sát thương
    if (passives.has("blood_frenzy_curse")) {
      dmg = Math.round(dmg * 1.18);
    }

    // Áo Choàng Gai Cổ Thụ: Phản 20% sát thương cận chiến
    if (passives.has("thorns_regen") && dealPassiveDamage) {
      let attacker: EnemyEntity | null = null;
      let bestPlayerDistSq = Infinity;
      const enemies = spawner.enemies;
      for (let i = 0; i < enemies.length; i++) {
        const en = enemies[i];
        if (en.hp <= 0) continue;
        const sdx = en.x - srcX;
        const sdy = en.y - srcY;
        if (Math.abs(sdx) > 40 || Math.abs(sdy) > 40) continue;
        if (sdx * sdx + sdy * sdy > 1600) continue;
        const pdx = en.x - player.x;
        const pdy = en.y - player.y;
        const pDistSq = pdx * pdx + pdy * pdy;
        if (pDistSq < bestPlayerDistSq) {
          bestPlayerDistSq = pDistSq;
          attacker = en;
        }
      }
      if (attacker) {
        const maxR = 70 + attacker.radius;
        if (bestPlayerDistSq <= maxR * maxR) {
          const reflectDmg = Math.max(2, Math.round(dmg * 0.2));
          vfx.spawnPooled("thorns-burst", { x: attacker.x, y: attacker.y, scale: 0.85 });
          vfx.spawnDamageText(attacker.x, attacker.y - 12, `THORNS ${reflectDmg}`, { color: "#4ade80" });
          dealPassiveDamage(attacker, reflectDmg, false, "hit-poison", "nature", 0, 0, 0.2);
        }
      }
    }

    // Khiên hấp thụ sát thương (Giáp Huyết Thạch / Huy Hiệu Tro Tàn)
    if (this.shieldHp > 0) {
      const absorbed = Math.min(this.shieldHp, dmg);
      this.shieldHp -= absorbed;
      dmg -= absorbed;
      player.shieldHp = this.shieldHp;
      if (absorbed > 0) {
        vfx.spawnDamageText(player.x, player.y - 16, `SHIELD -${absorbed}`, { color: "#60a5fa" });
      }
      if (this.shieldHp <= 0) {
        this.shieldTimer = 0;
        this.bloodShieldStacks = 0;
      }
    }

    return Math.max(0, dmg);
  }

  onPostTakeDamage(ctx: CombatContext, dealPassiveDamage?: PassiveDamageFn) {
    const { player, inv, spawner, vfx } = ctx;
    if (player.hp <= 0) return;
    const passives = this._syncEquipCache(inv, player.classId);
    const hpRatio = player.hp / Math.max(1, player.maxHp);

    // Vương Miện Nhật Thực Vỡ: Khi HP < 35%, làm chậm quái xung quanh 40% trong 4s (CD 25s)
    if (passives.has("eclipse_slow") && hpRatio < 0.35 && this.getCooldown("eclipse_slow") <= 0) {
      this.cooldowns.eclipse_slow = 25.0;
      vfx.spawnPooled("eclipse-slow", { x: player.x, y: player.y, scale: 1.1 });
      vfx.spawnDamageText(player.x, player.y - 18, "★ ECLIPSE SLOW!", { color: "#c084fc", crit: true });
      const enemies = spawner.enemies;
      for (let i = 0; i < enemies.length; i++) {
        const en = enemies[i];
        const r = 120 + en.radius;
        const dx = en.x - player.x;
        const dy = en.y - player.y;
        if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
        if (dx * dx + dy * dy <= r * r) {
          en.slowTime = Math.max(en.slowTime, 4.0);
        }
      }
    }

    // Huy Hiệu Tro Tàn: Khi HP < 30%, nổ lửa đẩy lùi quái + tạo khiên 20% MaxHP (CD 30s)
    if (passives.has("ember_nova") && hpRatio < 0.3 && this.getCooldown("ember_nova") <= 0) {
      this.cooldowns.ember_nova = 30.0;
      const shieldAmt = Math.max(10, Math.round(player.maxHp * 0.2));
      this.addShield(shieldAmt, 8, Math.max(shieldAmt, Math.round(player.maxHp * 0.25)));
      player.shieldHp = this.shieldHp;
      player.shieldMaxHp = this.shieldMaxHp;
      vfx.spawnPooled("ember-nova", { x: player.x, y: player.y, scale: 1.15 });
      vfx.spawnDamageText(player.x, player.y - 20, `🔥 EMBER NOVA +${shieldAmt} SHIELD`, {
        color: "#fb923c",
        crit: true,
      });
      sfx.playExplosion();
      const novaDmg = dealPassiveDamage ? Math.max(6, Math.round(player.atk * 0.85)) : 0;
      const snap = this._acquireEnemySnap(spawner.enemies);
      try {
        for (let i = 0; i < snap.length; i++) {
          const en = snap[i];
          const r = 78 + en.radius;
          const dx = en.x - player.x;
          const dy = en.y - player.y;
          if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
          const dSq = dx * dx + dy * dy;
          if (dSq <= r * r) {
            const d = Math.sqrt(dSq);
            const nx = d > 0 ? dx / d : 1;
            const ny = d > 0 ? dy / d : 0;
            ctx.world.moveWithCollision(en, nx * 24, ny * 24, en.radius * 0.7);
            en.burnTime = Math.max(en.burnTime, 3.0);
            if (dealPassiveDamage) {
              dealPassiveDamage(en, novaDmg, false, "hit-fire", "fire", nx, ny, 0.8);
            }
          }
        }
      } finally {
        this._releaseEnemySnap(snap);
      }
    }

    // Huyết Giáp Cuồng Huyết (Curse): Khi trúng đòn kích nổ Sóng Huyết Hư Không 64px (1.35x ATK) & +22% ATK / +10% Crit 4s (ICD 3.5s)
    if (passives.has("blood_frenzy_curse") && this.getCooldown("blood_frenzy_curse") <= 0) {
      this.cooldowns.blood_frenzy_curse = 3.5;
      player.atkBuffTime = Math.max(player.atkBuffTime, 4.0);
      player.atkBuffPct = Math.max(player.atkBuffPct, 0.22);
      player.atkBuffCrit = Math.max(player.atkBuffCrit, 10);
      vfx.spawnLive("pixtel/b1_item_crimson_ward", {
        x: player.x,
        y: player.y - 6,
        priority: 5,
        maxLife: 0.75,
      });
      vfx.spawnDamageText(player.x, player.y - 22, "☠ CUỒNG HUYẾT (+22% ATK)", {
        color: "#f43f5e",
        crit: true,
      });
      sfx.playExplosion();
      const frenzyDmg = dealPassiveDamage ? Math.max(8, Math.round(player.atk * 1.35)) : 0;
      const snap = this._acquireEnemySnap(spawner.enemies);
      try {
        for (let i = 0; i < snap.length; i++) {
          const en = snap[i];
          const r = 64 + en.radius;
          const dx = en.x - player.x;
          const dy = en.y - player.y;
          if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
          const dSq = dx * dx + dy * dy;
          if (dSq <= r * r) {
            const d = Math.sqrt(dSq);
            const nx = d > 0 ? dx / d : 1;
            const ny = d > 0 ? dy / d : 0;
            ctx.world.moveWithCollision(en, nx * 16, ny * 16, en.radius * 0.7);
            if (dealPassiveDamage) {
              dealPassiveDamage(en, frenzyDmg, true, "explode-void", "void", nx, ny, 1.2);
            }
          }
        }
      } finally {
        this._releaseEnemySnap(snap);
      }
    }

    // Phản Phóng Hồ Quang (static_retaliation): Trúng đòn phóng xung Lôi 72px gây 80% ATK, choáng 0.8s & Lộ Điện 3s (CD 3.0s)
    if (passives.has("static_retaliation") && this.getCooldown("static_retaliation") <= 0) {
      this.cooldowns.static_retaliation = 3.0;
      vfx.spawnPooled("emp-blast", { x: player.x, y: player.y, scale: 0.95 });
      vfx.spawnDamageText(player.x, player.y - 18, "⚡ STATIC NOVA!", { color: "#38bdf8", crit: true });
      sfx.playShoot(880);
      const staticDmg = dealPassiveDamage ? Math.max(5, Math.round(player.atk * 0.8)) : 0;
      const snap = this._acquireEnemySnap(spawner.enemies);
      try {
        for (let i = 0; i < snap.length; i++) {
          const en = snap[i];
          if (en.hp <= 0) continue;
          const r = 72 + en.radius;
          const dx = en.x - player.x;
          const dy = en.y - player.y;
          if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
          if (dx * dx + dy * dy <= r * r) {
            en.stunTime = Math.max(en.stunTime, 0.8);
            en.critVulnTime = Math.max(en.critVulnTime, 3.0);
            if (dealPassiveDamage) {
              dealPassiveDamage(en, staticDmg, false, "zap-hit", "volt", 0, 0, 0.85);
            }
          }
        }
      } finally {
        this._releaseEnemySnap(snap);
      }
    }
  }

  /** Chiến Giáp Vệ Binh Bất Diệt: 1 lần/45s, chặn đòn tử vong giữ lại 1 HP và bất tử 2s. */
  onFatalDamage(ctx: CombatContext): boolean {
    const { player, inv, vfx } = ctx;
    const passives = this._syncEquipCache(inv, player.classId);
    if (!passives.has("undying_wall") || this.getCooldown("undying_wall") > 0) {
      return false;
    }
    this.cooldowns.undying_wall = 45.0;
    player.hp = 1;
    player.invuln = Math.max(player.invuln, 2.0);
    sfx.playWaypoint();
    vfx.spawnPooled("undying-aegis", { x: player.x, y: player.y, scale: 1.1 });
    vfx.spawnDamageText(player.x, player.y - 20, "★ BẤT DIỆT (1 HP · 2s)", {
      color: "#facc15",
      crit: true,
    });
    ctx.notify("🛡 Chiến Giáp Vệ Binh Bất Diệt chặn đòn tử vong (1 HP + 2s bất tử)!", "epic");
    return true;
  }

  onKill(ctx: CombatContext, _enemy: EnemyEntity) {
    const { player, inv, vfx } = ctx;
    const passives = this._syncEquipCache(inv, player.classId);

    // Giáp Huyết Thạch: Hạ quái nhận khiên 5% MaxHP (tối đa 3 lớp, 10s)
    if (passives.has("blood_shield")) {
      this.bloodShieldStacks = Math.min(3, this.bloodShieldStacks + 1);
      const layerHp = Math.max(4, Math.round(player.maxHp * 0.05));
      const maxShield = layerHp * 3;
      this.shieldMaxHp = Math.max(this.shieldMaxHp, maxShield);
      this.shieldHp = Math.min(maxShield, this.shieldHp + layerHp);
      this.shieldTimer = 10.0;
      player.shieldHp = this.shieldHp;
      player.shieldMaxHp = this.shieldMaxHp;
      vfx.spawnPooled("blood-shield", { x: player.x, y: player.y - 6, scale: 0.95 });
      vfx.spawnDamageText(player.x, player.y - 16, `🛡 HUYẾT KHIÊN (${this.bloodShieldStacks}/3)`, {
        color: "#c084fc",
      });
    }

    // Nhẫn Giao Ước Rạn Nứt (Curse): Mỗi khi hạ quái mất 3% HP hiện tại (không gây chết)
    if (passives.has("pact_drain") && player.hp > 1) {
      const drain = Math.max(1, Math.floor(player.hp * 0.03));
      player.hp = Math.max(1, player.hp - drain);
      vfx.spawnDamageText(player.x, player.y - 12, `-${drain} (KHẾ ƯỚC)`, { color: "#f43f5e" });
    }
  }

  onDash(ctx: CombatContext, dealPassiveDamage?: PassiveDamageFn) {
    this.standStillTimer = 0;
    const { player, inv, spawner, vfx } = ctx;
    const passives = this._syncEquipCache(inv, player.classId);

    // Bộ Hành Phong Vũ (gale_stride): Lướt [Space] nhận +28% Tốc Chạy 2.4s, hồi +10 Thể lực (& nạp Quickstep cho Xạ Thủ, CD 2.5s)
    if (passives.has("gale_stride") && this.getCooldown("gale_stride") <= 0) {
      this.cooldowns.gale_stride = 2.5;
      player.speedBuffTime = Math.max(player.speedBuffTime, 2.4);
      player.speedBuffPct = Math.max(player.speedBuffPct, 0.28);
      player.stamina = Math.min(player.maxStamina, player.stamina + 10);
      if (player.classId === "chroma_ranger") {
        player.quickstepBuffTime = Math.max(player.quickstepBuffTime ?? 0, 1.6);
      }
      vfx.spawnDamageText(player.x, player.y - 16, "🌪 PHONG BỘ (+28% SPD)", { color: "#5ef2c8" });
    }

    // Xung Chấn Địa Tầng (tectonic_pulse): Lướt [Space] chấn động mặt đất 54px gây 75% ATK Địa Chấn + Choáng 0.85s (CD 3.0s)
    if (passives.has("tectonic_pulse") && this.getCooldown("tectonic_pulse") <= 0) {
      this.cooldowns.tectonic_pulse = 3.0;
      vfx.spawnPooled("ground-slam", { x: player.x, y: player.y, scale: 0.92 });
      vfx.spawnDamageText(player.x, player.y - 16, "⛰ ĐỊA CHẤN!", { color: "#fb923c" });
      const pulseDmg = dealPassiveDamage ? Math.max(4, Math.round(player.atk * 0.75)) : 0;
      const snap = this._acquireEnemySnap(spawner.enemies);
      try {
        for (let i = 0; i < snap.length; i++) {
          const en = snap[i];
          if (en.hp <= 0) continue;
          const r = 54 + en.radius;
          const dx = en.x - player.x;
          const dy = en.y - player.y;
          if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
          if (dx * dx + dy * dy <= r * r) {
            en.stunTime = Math.max(en.stunTime, 0.85);
            if (dealPassiveDamage) {
              dealPassiveDamage(en, pulseDmg, false, "ground-slam", "quake", 0, 0, 0.95);
            }
          }
        }
      } finally {
        this._releaseEnemySnap(snap);
      }
    }
  }

  onUseConsumable(ctx: CombatContext, def: ItemDef): boolean {
    if (def.consumableKind !== "mirage_vial") return false;
    const { player, spawner, vfx } = ctx;
    const dur = def.consumableSpec?.stealthSec ?? 2.5;
    const spdPct = def.consumableSpec?.speedPct ?? 0.4;
    this.stealthTimer = Math.max(this.stealthTimer, dur);
    player.stealthTime = this.stealthTimer;
    player.speedBuffTime = Math.max(player.speedBuffTime, dur);
    player.speedBuffPct = Math.max(player.speedBuffPct, spdPct);

    for (const en of spawner.enemies) {
      if (en.state === "aggro") {
        en.state = "patrol";
        en.aiTimer = 1.2;
      }
    }
    sfx.playDash();
    vfx.spawnPooled("mirage-smoke", { x: player.x, y: player.y - 4, scale: 1.05 });
    vfx.spawnDamageText(player.x, player.y - 16, `🌫 TÀNG HÌNH ${dur}s!`, {
      color: "#c084fc",
      crit: true,
    });
    return true;
  }
}
