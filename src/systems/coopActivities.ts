import { ENEMIES } from "../data/enemies";
import { ITEMS } from "../data/items";
import { MAP_CATALOG } from "../data/maps";
import type {
  InfusableElement,
  ItemDef,
  ItemInstance,
  MapId,
} from "../data/types";
import type {
  CoopActivityHazardBar,
  CoopActivityKind,
  CoopActivityPadNode,
  CoopActivityStateSnapshot,
  CoopEmoteId,
  CoopPingKind,
  SharedCoopParcelSnapshot,
} from "../net/protocol";

export interface CoopEmoteDef {
  id: CoopEmoteId;
  icon: string;
  label: string;
  bubbleText: string;
  color: string;
}

export const COOP_EMOTES: readonly CoopEmoteDef[] = [
  { id: "wave", icon: "👋", label: "Chào", bubbleText: "👋 Chào đội!", color: "#5ef2ff" },
  { id: "gg", icon: "🔥", label: "Hay lắm", bubbleText: "🔥 GG Hay lắm!", color: "#ffb347" },
  { id: "cheer", icon: "⚔", label: "Xung phong", bubbleText: "⚔ Lên nào!", color: "#ffe066" },
  { id: "love", icon: "💖", label: "Cảm ơn", bubbleText: "💖 Cảm ơn bồ!", color: "#ff7eb6" },
  { id: "laugh", icon: "😆", label: "Haha", bubbleText: "😆 Haha!", color: "#70f0b4" },
  { id: "help", icon: "🆘", label: "Cứu với", bubbleText: "🆘 Cứu mình với!", color: "#ff5566" },
  { id: "loot", icon: "🎁", label: "Có đồ", bubbleText: "🎁 Ra nhận đồ nè!", color: "#c084fc" },
  { id: "puzzle", icon: "🧩", label: "Giải đố", bubbleText: "🧩 Đứng vào ô nhé!", color: "#60a5fa" },
] as const;

export function getCoopEmoteDef(id: string): CoopEmoteDef {
  return COOP_EMOTES.find((e) => e.id === id) ?? COOP_EMOTES[0]!;
}

export interface CoopPingDef {
  kind: CoopPingKind;
  icon: string;
  shortLabel: string;
  beaconText: string;
  color: string;
}

export const COOP_PING_DEFS: readonly CoopPingDef[] = [
  { kind: "gather", icon: "📍", shortLabel: "Tập hợp", beaconText: "TẬP HỢP!", color: "#5ef2ff" },
  { kind: "attack", icon: "⚔", shortLabel: "Tấn công", beaconText: "TẤN CÔNG!", color: "#ff5c77" },
  { kind: "defend", icon: "🛡", shortLabel: "Giữ trụ", beaconText: "GIỮ VỊ TRÍ!", color: "#ffe066" },
  { kind: "help", icon: "🆘", shortLabel: "Cần cứu", beaconText: "CỨU VỚI!", color: "#ff4444" },
  { kind: "loot", icon: "🎁", shortLabel: "Chia đồ", beaconText: "NHẶT ĐỒ NÈ!", color: "#c084fc" },
  { kind: "puzzle", icon: "🧩", shortLabel: "Cơ quan", beaconText: "DẪM Ô CƠ QUAN!", color: "#70f0b4" },
] as const;

export function getCoopPingDef(kind?: CoopPingKind): CoopPingDef {
  return COOP_PING_DEFS.find((p) => p.kind === kind) ?? COOP_PING_DEFS[0]!;
}

export interface CoopActivityCatalogEntry {
  kind: CoopActivityKind;
  icon: string;
  title: string;
  shortDesc: string;
  elementTheme: InfusableElement;
}

export const COOP_ACTIVITY_CATALOG: readonly CoopActivityCatalogEntry[] = [
  {
    kind: "elemental_pads",
    icon: "🔮",
    title: "Ô Nguyên Tố Mở Phong Ấn",
    shortDesc: "Cả đội cùng đứng lên các ô nguyên tố để phá phong ấn & mở rương báu.",
    elementTheme: "fire",
  },
  {
    kind: "logic_circuit",
    icon: "⚡",
    title: "Giải Đố Mạch Cổ Ngữ",
    shortDesc: "Bật các trụ mạch liên kết (XOR/Lights-Out) sao cho toàn bộ cổ ngữ cùng sáng.",
    elementTheme: "volt",
  },
  {
    kind: "pattern_puzzle",
    icon: "🧩",
    title: "Xếp Hình Ma Trận Lăng Kính",
    shortDesc: "Phối hợp xoay/kích hoạt bảng 3×3 khớp đúng sơ đồ tinh thể mẫu.",
    elementTheme: "chroma",
  },
  {
    kind: "obby_gauntlet",
    icon: "🏃",
    title: "Vượt Chướng Ngại Vật Obby",
    shortDesc: "Đồng đội giữ nút ngắt tia laser pha để người chạy chạm Đích Lăng Kính.",
    elementTheme: "wind",
  },
  {
    kind: "hold_base",
    icon: "🏰",
    title: "Giữ Căn Cứ Lăng Kính",
    shortDesc: "Bảo vệ Lõi Lăng Kính trung tâm trước 3 đợt quái công thành theo quân số đội.",
    elementTheme: "quake",
  },
  {
    kind: "capture_flag",
    icon: "🚩",
    title: "Cướp Cờ Tinh Thể",
    shortDesc: "Đoạt Cờ Sắc Quang, chuyền cờ [F] cho đồng đội và hộ tống về trụ căn cứ.",
    elementTheme: "ice",
  },
] as const;

export interface CoopHeroActor {
  id: string;
  name: string;
  x: number;
  y: number;
  hp: number;
  downed?: boolean;
  mapId: MapId;
  element?: InfusableElement | null;
}

const PAD_ELEMENTS: readonly InfusableElement[] = [
  "fire",
  "ice",
  "volt",
  "wind",
  "nature",
  "chroma",
];

export function isShareableCoopItem(def: ItemDef | undefined | null): boolean {
  if (!def) return false;
  if (def.tradable === false) return false;
  if (def.eventOnly) return false;
  return (
    def.category === "consumable" ||
    def.category === "equipment" ||
    def.category === "material"
  );
}

/**
 * Host-authoritative Co-op Shared Loot Parcel Arbitrator.
 * Guarantees 0% item duplication: sender removes item before dropping,
 * and Host awards each `parcelId` to at most one claimer atomically.
 */
export class CoopSharedLootSystem {
  private readonly parcels = new Map<string, SharedCoopParcelSnapshot>();
  private readonly claimedIds = new Set<string>();

  getParcelsForMap(mapId?: MapId): SharedCoopParcelSnapshot[] {
    const all = Array.from(this.parcels.values());
    return mapId ? all.filter((p) => p.mapId === mapId) : all;
  }

  getAllParcels(): SharedCoopParcelSnapshot[] {
    return Array.from(this.parcels.values());
  }

  applySnapshot(list: SharedCoopParcelSnapshot[]): void {
    this.parcels.clear();
    for (const p of list) {
      if (p && p.parcelId && !this.claimedIds.has(p.parcelId)) {
        this.parcels.set(p.parcelId, structuredClone(p));
      }
    }
  }

  clear(): void {
    this.parcels.clear();
    this.claimedIds.clear();
  }

  hostAddParcel(parcel: SharedCoopParcelSnapshot): boolean {
    if (!parcel?.parcelId || this.claimedIds.has(parcel.parcelId) || this.parcels.has(parcel.parcelId)) {
      return false;
    }
    const def = ITEMS[parcel.item?.defId ?? ""];
    if (!isShareableCoopItem(def)) return false;
    const safeQty = Math.max(1, Math.min(999, Math.floor(parcel.item.qty || 1)));
    this.parcels.set(parcel.parcelId, {
      ...structuredClone(parcel),
      item: {
        ...structuredClone(parcel.item),
        qty: def.category !== "equipment" ? safeQty : 1,
      },
    });
    return true;
  }

  hostClaimParcel(
    parcelId: string,
    claimerId: string,
    nowMs = Date.now()
  ): SharedCoopParcelSnapshot | null {
    if (!parcelId || !claimerId || this.claimedIds.has(parcelId)) return null;
    const parcel = this.parcels.get(parcelId);
    if (!parcel) return null;
    // Prevent accidental instant self-pickup for 1.4s right after tossing for a teammate
    if (parcel.senderId === claimerId && nowMs - parcel.createdAt < 1_400) {
      return null;
    }
    this.parcels.delete(parcelId);
    this.claimedIds.add(parcelId);
    if (this.claimedIds.size > 500) {
      const oldest = this.claimedIds.values().next().value;
      if (oldest) this.claimedIds.delete(oldest);
    }
    return parcel;
  }
}

export interface ActivitySimCallbacks {
  onSpawnWaveEnemies?: (
    mapId: MapId,
    originX: number,
    originY: number,
    count: number,
    wave: number
  ) => void;
  onTeleportPlayer?: (playerId: string, x: number, y: number) => void;
  onCompleted?: (state: CoopActivityStateSnapshot, reward: {
    gold: number;
    xp: number;
    bonusItemDefIds: string[];
  }) => void;
  onFailed?: (state: CoopActivityStateSnapshot, reason: string) => void;
}

function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export interface WalkabilityCheck {
  isBlocked: (wx: number, wy: number, radius?: number) => boolean;
  isInSafeTown?: (wx: number, wy: number) => boolean;
}

/**
 * Returns every critical relative coordinate + clearance radius occupied by a Co-op activity
 * so walls, trees, cliffs, lakes, or safe-town overlaps are detected before spawning (BUG-V41-04).
 */
export function getCoopActivityFootprintOffsets(
  kind: CoopActivityKind,
  partySizeRaw = 1
): ReadonlyArray<{ dx: number; dy: number; r: number }> {
  const partySize = Math.max(1, Math.min(4, Math.floor(partySizeRaw || 1)));
  const pts: { dx: number; dy: number; r: number }[] = [{ dx: 0, dy: 0, r: 14 }];

  if (kind === "elemental_pads") {
    const padCount = Math.max(2, partySize);
    const radiusRing = 64 + padCount * 8;
    for (let i = 0; i < padCount; i++) {
      const ang = (i / padCount) * Math.PI * 2 - Math.PI / 2;
      pts.push({
        dx: Math.round(Math.cos(ang) * radiusRing),
        dy: Math.round(Math.sin(ang) * radiusRing),
        r: 20,
      });
    }
    return pts;
  }

  if (kind === "logic_circuit") {
    const runeCount = Math.min(6, partySize + 2);
    const ringR = 76;
    for (let i = 0; i < runeCount; i++) {
      const ang = (i / runeCount) * Math.PI * 2 - Math.PI / 2;
      pts.push({
        dx: Math.round(Math.cos(ang) * ringR),
        dy: Math.round(Math.sin(ang) * ringR),
        r: 18,
      });
    }
    return pts;
  }

  if (kind === "pattern_puzzle") {
    const spacing = 42;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        pts.push({
          dx: (col - 1) * spacing,
          dy: 18 + (row - 1) * spacing,
          r: 15,
        });
      }
    }
    return pts;
  }

  if (kind === "obby_gauntlet") {
    const laserCount = 2 + partySize;
    for (let i = 0; i < laserCount; i++) {
      const lx = 52 + i * 44;
      pts.push({ dx: lx, dy: 0, r: 16 });
      pts.push({ dx: lx, dy: -46, r: 12 });
      pts.push({ dx: lx, dy: 46, r: 12 });
    }
    const relayCount = Math.max(1, partySize - 1);
    for (let r = 0; r < relayCount; r++) {
      pts.push({ dx: 50 + r * 72, dy: -78, r: 18 });
    }
    pts.push({ dx: 64 + laserCount * 44, dy: 0, r: 24 });
    return pts;
  }

  if (kind === "hold_base") {
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      pts.push({
        dx: Math.round(Math.cos(ang) * 68),
        dy: Math.round(Math.sin(ang) * 68),
        r: 16,
      });
    }
    return pts;
  }

  // capture_flag
  pts.push({ dx: -90, dy: 0, r: 24 });
  pts.push({ dx: 0, dy: 0, r: 18 });
  pts.push({ dx: 92, dy: 0, r: 16 });
  pts.push({ dx: 185, dy: 0, r: 24 });
  return pts;
}

export function isCoopActivityOriginWalkable(
  kind: CoopActivityKind,
  originX: number,
  originY: number,
  partySize: number,
  world: WalkabilityCheck,
  allowSafeTown = false
): boolean {
  const offsets = getCoopActivityFootprintOffsets(kind, partySize);
  for (const pt of offsets) {
    const wx = originX + pt.dx;
    const wy = originY + pt.dy;
    if (world.isBlocked(wx, wy, pt.r)) return false;
    if (!allowSafeTown && world.isInSafeTown?.(wx, wy)) return false;
  }
  return true;
}

export function findSafeCoopActivityOrigin(
  kind: CoopActivityKind,
  preferredX: number,
  preferredY: number,
  partySize: number,
  world: WalkabilityCheck,
  allowSafeTown = false
): { x: number; y: number } | null {
  const startX = Math.round(preferredX);
  const startY = Math.round(preferredY);
  if (isCoopActivityOriginWalkable(kind, startX, startY, partySize, world, allowSafeTown)) {
    return { x: startX, y: startY };
  }
  for (let radius = 24; radius <= 480; radius += 28) {
    const steps = Math.max(12, Math.floor((radius * Math.PI * 2) / 36));
    for (let s = 0; s < steps; s++) {
      const ang = (s / steps) * Math.PI * 2;
      const cx = Math.round(startX + Math.cos(ang) * radius);
      const cy = Math.round(startY + Math.sin(ang) * radius);
      if (isCoopActivityOriginWalkable(kind, cx, cy, partySize, world, allowSafeTown)) {
        return { x: cx, y: cy };
      }
    }
  }
  return null;
}

export function getCoopWaveSpawnConfig(
  mapId: MapId,
  overrideMinLevel?: number
): { pool: string[]; targetLevel: number } {
  const mapDef = MAP_CATALOG[mapId];
  const rawIds = mapDef?.enemyIds?.filter((id) => {
    const edef = ENEMIES[id];
    return Boolean(edef && !edef.isBoss && !edef.isWorldBoss);
  });
  const pool =
    rawIds && rawIds.length > 0
      ? rawIds
      : ["null_slime", "static_wisp", "thorn_crawler"];
  const minLv = overrideMinLevel ?? mapDef?.enemyLevelRange?.[0] ?? mapDef?.recommendedLevel ?? 1;
  const maxLv = Math.max(minLv, mapDef?.enemyLevelRange?.[1] ?? minLv);
  const targetLevel = Math.max(1, Math.round((minLv + maxLv) / 2));
  return { pool, targetLevel };
}

/**
 * Host-authoritative Party-Scaled Co-op Mechanics Engine.
 * Dynamically adapts pad counts, puzzle targets, relay switches, core HP, and capture quotas
 * to active party size `N = 1..4`.
 */
export class CoopActivitySystem {
  state: CoopActivityStateSnapshot | null = null;
  private holdAccumSec = 0;
  private soloPadLocks = new Map<number, number>();
  private elapsedSec = 0;
  private waveSpawnTimer = 0;
  private readonly cb: ActivitySimCallbacks;

  constructor(cb: ActivitySimCallbacks = {}) {
    this.cb = cb;
  }

  startActivity(
    kind: CoopActivityKind,
    mapId: MapId,
    originX: number,
    originY: number,
    partySizeRaw: number,
    walkability?: WalkabilityCheck
  ): CoopActivityStateSnapshot {
    const partySize = Math.max(1, Math.min(4, Math.floor(partySizeRaw || 1)));
    if (walkability) {
      const safe = findSafeCoopActivityOrigin(
        kind,
        originX,
        originY,
        partySize,
        walkability,
        false
      );
      if (safe) {
        originX = safe.x;
        originY = safe.y;
      }
    }
    this.holdAccumSec = 0;
    this.soloPadLocks.clear();
    this.elapsedSec = 0;
    this.waveSpawnTimer = 1.2;
    const activityId = `act_${kind}_${Date.now().toString(36)}`;

    if (kind === "elemental_pads") {
      const padCount = Math.max(2, partySize);
      const radiusRing = 64 + padCount * 8;
      const nodes: CoopActivityPadNode[] = [];
      for (let i = 0; i < padCount; i++) {
        const ang = (i / padCount) * Math.PI * 2 - Math.PI / 2;
        nodes.push({
          id: i,
          x: Math.round(originX + Math.cos(ang) * radiusRing),
          y: Math.round(originY + Math.sin(ang) * radiusRing),
          radius: 26,
          element: PAD_ELEMENTS[i % PAD_ELEMENTS.length]!,
          active: false,
        });
      }
      this.state = {
        activityId,
        kind,
        mapId,
        originX,
        originY,
        partySize,
        requiredPlayers: partySize,
        status: "active",
        title: "🔮 Ô Nguyên Tố Mở Phong Ấn",
        objectiveText:
          partySize >= 2
            ? `Cần ${partySize}/${partySize} người đứng cùng lúc lên ${padCount} Ô Nguyên Tố (giữ 2s)!`
            : "Đứng lần lượt lên 2 Ô Nguyên Tố để tích điện mở phong ấn!",
        progress: 0,
        targetProgress: padCount,
        timeLeft: 75,
        maxTime: 75,
        nodes,
      };
      return this.state;
    }

    if (kind === "logic_circuit") {
      const runeCount = Math.min(6, partySize + 2);
      const ringR = 76;
      const nodes: CoopActivityPadNode[] = [];
      for (let i = 0; i < runeCount; i++) {
        const ang = (i / runeCount) * Math.PI * 2 - Math.PI / 2;
        nodes.push({
          id: i,
          x: Math.round(originX + Math.cos(ang) * ringR),
          y: Math.round(originY + Math.sin(ang) * ringR),
          radius: 22,
          element: PAD_ELEMENTS[(i + 2) % PAD_ELEMENTS.length]!,
          active: true,
        });
      }
      // Guarantee solvable state by applying (partySize + 1) valid Lights-Out toggles from all-ON!
      for (let step = 0; step < partySize + 1; step++) {
        const pick = (step * 2 + 1) % runeCount;
        this._toggleLogicNode(nodes, pick);
      }
      if (nodes.every((n) => n.active)) {
        this._toggleLogicNode(nodes, 0);
      }
      const litNow = nodes.filter((n) => n.active).length;
      this.state = {
        activityId,
        kind,
        mapId,
        originX,
        originY,
        partySize,
        requiredPlayers: partySize,
        status: "active",
        title: "⚡ Giải Đố Mạch Cổ Ngữ",
        objectiveText: `Bấm [F] cạnh Trụ Cổ Ngữ (đảo trạng thái trụ đó & 2 trụ kề) để bật sáng ${runeCount}/${runeCount} trụ!`,
        progress: litNow,
        targetProgress: runeCount,
        timeLeft: 90,
        maxTime: 90,
        nodes,
      };
      return this.state;
    }

    if (kind === "pattern_puzzle") {
      const spacing = 42;
      const nodes: CoopActivityPadNode[] = [];
      const targetPattern: number[] = [];
      const litGoalCount = Math.min(7, partySize + 2);
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          const idx = row * 3 + col;
          const shouldLight = ((idx * 5 + partySize * 3 + 1) % 9) < litGoalCount;
          targetPattern.push(shouldLight ? 1 : 0);
          nodes.push({
            id: idx,
            x: Math.round(originX + (col - 1) * spacing),
            y: Math.round(originY + 18 + (row - 1) * spacing),
            radius: 17,
            element: shouldLight ? "chroma" : "ice",
            active: false,
            glyph: shouldLight ? 1 : 0,
          });
        }
      }
      this.state = {
        activityId,
        kind,
        mapId,
        originX,
        originY,
        partySize,
        requiredPlayers: partySize,
        status: "active",
        title: "🧩 Xếp Hình Ma Trận 3×3",
        objectiveText: "Bấm [F] lên các ô 3×3 sao cho các ô SÁNG khớp đúng viền Vàng mục tiêu!",
        progress: this._countPatternMatches(nodes, targetPattern),
        targetProgress: 9,
        timeLeft: 90,
        maxTime: 90,
        nodes,
        targetPattern,
      };
      return this.state;
    }

    if (kind === "obby_gauntlet") {
      const laserCount = 2 + partySize;
      const lasers: CoopActivityHazardBar[] = [];
      for (let i = 0; i < laserCount; i++) {
        const lx = Math.round(originX + 52 + i * 44);
        lasers.push({
          id: i,
          x1: lx,
          y1: originY - 54,
          x2: lx,
          y2: originY + 54,
          phaseOffset: i * 0.85,
          period: Math.max(1.8, 3.0 - partySize * 0.2),
          suppressed: false,
        });
      }
      const relayCount = Math.max(1, partySize - 1);
      const nodes: CoopActivityPadNode[] = [];
      for (let r = 0; r < relayCount; r++) {
        nodes.push({
          id: r,
          x: Math.round(originX + 50 + r * 72),
          y: Math.round(originY - 78),
          radius: 22,
          element: "wind",
          active: false,
        });
      }
      const goalX = Math.round(originX + 64 + laserCount * 44);
      const goalY = originY;
      const quota = Math.max(1, partySize >= 2 ? partySize - 1 : 1);
      this.state = {
        activityId,
        kind,
        mapId,
        originX,
        originY,
        partySize,
        requiredPlayers: partySize,
        status: "active",
        title: "🏃 Vượt Chướng Ngại Vật Obby",
        objectiveText:
          partySize >= 2
            ? `Đồng đội đứng lên Đệm Ngắt Gió phía trên để tắt tia Laser cho ${quota} người vượt tới Đích!`
            : "Canh nhịp vượt qua hành lang Laser Pha để chạm Cột Đích Lăng Kính!",
        progress: 0,
        targetProgress: quota,
        timeLeft: 75,
        maxTime: 75,
        goalX,
        goalY,
        nodes,
        lasers,
        checkpointsReached: [],
      };
      return this.state;
    }

    if (kind === "hold_base") {
      const baseMaxHp = 500 + partySize * 250;
      const nodes: CoopActivityPadNode[] = [
        {
          id: 0,
          x: originX,
          y: originY,
          radius: 78,
          element: "quake",
          active: false,
        },
      ];
      this.state = {
        activityId,
        kind,
        mapId,
        originX,
        originY,
        partySize,
        requiredPlayers: Math.max(1, Math.ceil(partySize * 0.75)),
        status: "active",
        title: "🏰 Giữ Căn Cứ Lăng Kính",
        objectiveText: `Đứng trong Vòng Bảo Hộ quanh Lõi (${partySize} người) & đẩy lùi 3 đợt quái!`,
        progress: 0,
        targetProgress: 100,
        timeLeft: 85,
        maxTime: 85,
        wave: 1,
        maxWaves: 3,
        baseHp: baseMaxHp,
        baseMaxHp,
        nodes,
      };
      return this.state;
    }

    // capture_flag
    const flagVaultX = originX + 185;
    const flagVaultY = originY;
    const goalX = originX - 90;
    const goalY = originY;
    const targetCaptures = Math.min(3, Math.max(2, partySize));
    this.state = {
      activityId,
      kind: "capture_flag",
      mapId,
      originX,
      originY,
      partySize,
      requiredPlayers: partySize,
      status: "active",
      title: "🚩 Cướp Cờ Tinh Thể",
      objectiveText: `Đoạt Cờ Sắc Quang ở phía Đông, chuyền cờ [F] hoặc hộ tống đem về Bệ Căn Cứ (${targetCaptures} lần)!`,
      progress: 0,
      targetProgress: targetCaptures,
      timeLeft: 95,
      maxTime: 95,
      flagX: flagVaultX,
      flagY: flagVaultY,
      flagCarrierId: null,
      flagCarrierName: null,
      goalX,
      goalY,
      nodes: [
        {
          id: 0,
          x: goalX,
          y: goalY,
          radius: 34,
          element: "ice",
          active: true,
        },
        {
          id: 1,
          x: flagVaultX,
          y: flagVaultY,
          radius: 30,
          element: "fire",
          active: false,
        },
      ],
    };
    return this.state;
  }

  cancelActivity(): void {
    this.state = null;
    this.holdAccumSec = 0;
    this.soloPadLocks.clear();
  }

  interactNode(playerId: string, playerName: string, heroes: CoopHeroActor[], nodeId?: number): boolean {
    const st = this.state;
    if (!st || st.status !== "active") return false;
    const actor = heroes.find((h) => h.id === playerId && h.mapId === st.mapId && !h.downed && h.hp > 0);
    if (!actor) return false;

    if (st.kind === "logic_circuit") {
      const target =
        nodeId !== undefined
          ? st.nodes.find((n) => n.id === nodeId)
          : this._findNearestNode(st.nodes, actor.x, actor.y, 48);
      if (!target || Math.hypot(actor.x - target.x, actor.y - target.y) > 54) return false;
      this._toggleLogicNode(st.nodes, target.id);
      st.progress = st.nodes.filter((n) => n.active).length;
      if (st.progress >= st.targetProgress) {
        this._completeCurrentActivity();
      }
      return true;
    }

    if (st.kind === "pattern_puzzle" && st.targetPattern) {
      const target =
        nodeId !== undefined
          ? st.nodes.find((n) => n.id === nodeId)
          : this._findNearestNode(st.nodes, actor.x, actor.y, 38);
      if (!target || Math.hypot(actor.x - target.x, actor.y - target.y) > 44) return false;
      target.active = !target.active;
      target.occupantName = playerName;
      st.progress = this._countPatternMatches(st.nodes, st.targetPattern);
      if (st.progress >= st.targetProgress) {
        this._completeCurrentActivity();
      }
      return true;
    }

    if (st.kind === "capture_flag") {
      if (st.flagCarrierId === playerId) {
        // Pass the flag to nearest ally within 110px, or drop slightly ahead
        let bestAlly: CoopHeroActor | null = null;
        let bestDist = 110;
        for (const h of heroes) {
          if (h.id === playerId || h.mapId !== st.mapId || h.downed || h.hp <= 0) continue;
          const d = Math.hypot(h.x - actor.x, h.y - actor.y);
          if (d < bestDist) {
            bestDist = d;
            bestAlly = h;
          }
        }
        if (bestAlly) {
          st.flagCarrierId = bestAlly.id;
          st.flagCarrierName = bestAlly.name;
          st.flagX = bestAlly.x;
          st.flagY = bestAlly.y;
          return true;
        }
      }
    }
    return false;
  }

  updateHost(
    dt: number,
    heroes: CoopHeroActor[],
    nearbyHostilePositions: Array<{ x: number; y: number }> = []
  ): CoopActivityStateSnapshot | null {
    const st = this.state;
    if (!st || st.status !== "active") return st;

    this.elapsedSec += dt;
    st.timeLeft = Math.max(0, st.timeLeft - dt);
    if (st.timeLeft <= 0) {
      st.status = "failed";
      this.cb.onFailed?.(st, "Đã hết thời gian thử thách Co-op!");
      return st;
    }

    const mapHeroes = heroes.filter((h) => h.mapId === st.mapId && !h.downed && h.hp > 0);

    if (st.kind === "elemental_pads") {
      let litCount = 0;
      for (const pad of st.nodes) {
        const occ = mapHeroes.find((h) => Math.hypot(h.x - pad.x, h.y - pad.y) <= pad.radius + 10);
        if (occ) {
          pad.active = true;
          pad.occupantName = occ.name;
          if (st.partySize === 1) {
            this.soloPadLocks.set(pad.id, 8.0);
          }
          litCount++;
        } else if (st.partySize === 1 && (this.soloPadLocks.get(pad.id) ?? 0) > 0) {
          const nextLock = Math.max(0, (this.soloPadLocks.get(pad.id) ?? 0) - dt);
          if (nextLock > 0) {
            this.soloPadLocks.set(pad.id, nextLock);
            pad.active = true;
            litCount++;
          } else {
            this.soloPadLocks.delete(pad.id);
            pad.active = false;
            pad.occupantName = undefined;
          }
        } else {
          pad.active = false;
          pad.occupantName = undefined;
        }
      }
      st.progress = litCount;
      if (litCount >= st.targetProgress) {
        this.holdAccumSec += dt;
        if (this.holdAccumSec >= (st.partySize === 1 ? 1.0 : 1.8)) {
          this._completeCurrentActivity();
        }
      } else {
        this.holdAccumSec = Math.max(0, this.holdAccumSec - dt * 0.5);
      }
      return st;
    }

    if (st.kind === "obby_gauntlet" && st.lasers && st.goalX !== undefined && st.goalY !== undefined) {
      let activeRelays = 0;
      for (const pad of st.nodes) {
        const occ = mapHeroes.find((h) => Math.hypot(h.x - pad.x, h.y - pad.y) <= pad.radius + 8);
        pad.active = Boolean(occ);
        pad.occupantName = occ?.name;
        if (occ) activeRelays++;
      }
      for (let i = 0; i < st.lasers.length; i++) {
        const bar = st.lasers[i]!;
        if (activeRelays > 0 && i % Math.max(1, st.nodes.length) < activeRelays) {
          bar.suppressed = true;
        } else {
          const cycle = ((this.elapsedSec + bar.phaseOffset) % bar.period) / bar.period;
          bar.suppressed = cycle > 0.58;
        }
        if (!bar.suppressed) {
          for (const h of mapHeroes) {
            if (pointToSegmentDist(h.x, h.y, bar.x1, bar.y1, bar.x2, bar.y2) <= 13) {
              this.cb.onTeleportPlayer?.(h.id, st.originX, st.originY);
            }
          }
        }
      }
      const reached = new Set(st.checkpointsReached ?? []);
      for (const h of mapHeroes) {
        if (Math.hypot(h.x - st.goalX, h.y - st.goalY) <= 32) {
          reached.add(h.id);
        }
      }
      st.checkpointsReached = Array.from(reached);
      st.progress = reached.size;
      if (st.progress >= st.targetProgress) {
        this._completeCurrentActivity();
      }
      return st;
    }

    if (st.kind === "hold_base") {
      const ring = st.nodes[0]!;
      const defenders = mapHeroes.filter(
        (h) => Math.hypot(h.x - st.originX, h.y - st.originY) <= ring.radius
      );
      ring.active = defenders.length >= st.requiredPlayers;
      ring.occupantName = defenders.length > 0 ? `${defenders.length}/${st.partySize}` : undefined;

      const chargeRate = defenders.length > 0 ? (ring.active ? 5.2 : 2.5) : 0;
      st.progress = Math.min(st.targetProgress, st.progress + chargeRate * dt);

      // Core takes chip damage when raiders reach inner 46px without defenders clearing them
      let coreAttackers = 0;
      for (const e of nearbyHostilePositions) {
        if (Math.hypot(e.x - st.originX, e.y - st.originY) <= 52) {
          coreAttackers++;
        }
      }
      if (coreAttackers > 0 && st.baseHp !== undefined) {
        st.baseHp = Math.max(0, st.baseHp - coreAttackers * 18 * dt);
        if (st.baseHp <= 0) {
          st.status = "failed";
          this.cb.onFailed?.(st, "Lõi Lăng Kính đã bị phá hủy!");
          return st;
        }
      }

      this.waveSpawnTimer -= dt;
      const expectedWave = st.progress >= 66 ? 3 : st.progress >= 33 ? 2 : 1;
      if ((st.wave ?? 1) < expectedWave || this.waveSpawnTimer <= 0) {
        if ((st.wave ?? 1) < expectedWave) {
          st.wave = expectedWave;
        }
        this.waveSpawnTimer = 14;
        this.cb.onSpawnWaveEnemies?.(
          st.mapId,
          st.originX,
          st.originY,
          Math.min(6, 1 + st.partySize),
          st.wave ?? 1
        );
      }

      if (st.progress >= st.targetProgress) {
        this._completeCurrentActivity();
      }
      return st;
    }

    if (st.kind === "capture_flag" && st.goalX !== undefined && st.goalY !== undefined) {
      const flagVault = st.nodes[1]!;
      if (st.flagCarrierId) {
        const carrier = mapHeroes.find((h) => h.id === st.flagCarrierId);
        if (!carrier) {
          // Carrier downed or left map -> drop flag on ground
          st.flagCarrierId = null;
          st.flagCarrierName = null;
        } else {
          st.flagX = carrier.x;
          st.flagY = carrier.y;
          if (Math.hypot(carrier.x - st.goalX, carrier.y - st.goalY) <= 38) {
            st.progress += 1;
            st.flagCarrierId = null;
            st.flagCarrierName = null;
            st.flagX = flagVault.x;
            st.flagY = flagVault.y;
            if (st.progress >= st.targetProgress) {
              this._completeCurrentActivity();
              return st;
            } else {
              this.cb.onSpawnWaveEnemies?.(
                st.mapId,
                flagVault.x,
                flagVault.y,
                Math.min(4, 1 + st.partySize),
                st.progress + 1
              );
            }
          }
        }
      } else if (st.flagX !== undefined && st.flagY !== undefined) {
        const picker = mapHeroes.find((h) => Math.hypot(h.x - st.flagX!, h.y - st.flagY!) <= 28);
        if (picker) {
          st.flagCarrierId = picker.id;
          st.flagCarrierName = picker.name;
          st.flagX = picker.x;
          st.flagY = picker.y;
        }
      }
      return st;
    }

    return st;
  }

  private _toggleLogicNode(nodes: CoopActivityPadNode[], idx: number): void {
    const n = nodes.length;
    if (n === 0) return;
    const targets = [idx, (idx - 1 + n) % n, (idx + 1) % n];
    const seen = new Set<number>();
    for (const t of targets) {
      if (seen.has(t)) continue;
      seen.add(t);
      const pad = nodes[t];
      if (pad) pad.active = !pad.active;
    }
  }

  private _countPatternMatches(nodes: CoopActivityPadNode[], targetPattern: number[]): number {
    let matches = 0;
    for (let i = 0; i < nodes.length; i++) {
      const want = Boolean(targetPattern[i]);
      if (Boolean(nodes[i]?.active) === want) matches++;
    }
    return matches;
  }

  private _findNearestNode(
    nodes: CoopActivityPadNode[],
    x: number,
    y: number,
    maxDist: number
  ): CoopActivityPadNode | undefined {
    let best: CoopActivityPadNode | undefined;
    let bestDist = maxDist;
    for (const node of nodes) {
      const d = Math.hypot(node.x - x, node.y - y);
      if (d <= bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return best;
  }

  private _completeCurrentActivity(): void {
    const st = this.state;
    if (!st || st.status !== "active") return;
    st.status = "completed";
    st.progress = st.targetProgress;
    const scale = 1 + (st.partySize - 1) * 0.35;
    const gold = Math.round(140 * scale);
    const xp = Math.round(180 * scale);
    const bonusItemDefIds = [
      st.partySize >= 3 ? "pot_hp_greater" : "pot_hp",
      "mat_prism_shard",
      ...(st.partySize >= 2 ? ["pot_stamina"] : []),
    ];
    this.cb.onCompleted?.(st, { gold, xp, bonusItemDefIds });
  }
}
