import {
  CLASS_DISPLAY_NAMES,
  ITEMS,
  RARITY_INFO,
  SLOT_LABELS,
  canClassEquip,
  getItemEffectiveStats,
  getItemMilestoneSummary,
  getTierBadge,
  type NormalizedEquipStats,
} from "../data/items";
import { FORGE_RECIPES } from "../data/recipes";
import { INFUSABLE_ELEMENTS } from "../data/elements";
import type { InfusableElement } from "../data/types";
import { onCodixelReady } from "../graphics/codixelAtlas";
import { drawItemIcon } from "../graphics/itemIcons";
import {
  CATALYST_BONUS_PCT,
  CATALYST_SHARD_COST,
  ELEMENT_DISPLAY,
  INFUSE_GOLD_COST,
  RANDOM_FORGE_GOLD_COST,
  RANDOM_FORGE_SACRIFICE_COUNT,
} from "../systems/forgeSystem";
import { uiRarityFx } from "../vfx/uiRarityFx";
import { createFrame, clearFrame, createFx, PAL } from "../vfx/pixelfx/core/index.js";
import { PIXELFX_MODS } from "../vfx/vfxManager";
import type { PixelfxFrame, PixelfxInstance } from "../vfx/pixelfxTypes";
import type { PixTelOpenWorldGame } from "../game";
import { sfx } from "../audio/chiptuneSynth";
import { renderPixelIcon } from "./pixelUiKit";

const CHANNEL_DURATION = 0.85;
const STRIKE_MARKS = [0.26, 0.56, 0.86] as const;

interface MatrixFlashSummary {
  ok: boolean;
  label: string;
  deltaText: string;
  bonusText?: string;
}

/**
 * Streamlined 16-bit Blacksmith Forge Modal (v4.4.5):
 * - Visual 240x176 pixel smithy stage (furnace + anvil + live item sprite + 3-strike pixel hammer +
 *   converging material beams + live Probability / Pity / Catalyst meter bar + fail Pity shield pulse)
 * - Icon-first, minimal-text flows across Enhance (+1..+10 & +5 Element), Craft, and 3->1 Random Forge
 */
export class ForgeModalUI {
  private game: PixTelOpenWorldGame;
  private root: HTMLElement;
  private contentEl: HTMLElement;
  private legendEl: HTMLElement;
  private principleEl: HTMLElement | null;
  private stageTagEl: HTMLElement | null;
  private tab: "enhance" | "craft" | "random" = "enhance";
  private craftFilter: "class" | "all" | "hidden" = "class";
  private selectedCraftId: string | null = null;
  private randomForgeUids = new Set<string>();
  private selectedUid: string | null = null;
  private useCatalyst = false;
  private resultMsg = "";
  private resultOk = true;
  private lastFlash: MatrixFlashSummary | null = null;

  private matrixPhase: "idle" | "channeling" | "success" | "fail" = "idle";
  private matrixProgress = 0;
  private matrixTimer = 0;
  private matrixRot = 0;
  private strikeFlash = 0;
  private strikeCount = 0;
  private matrixTargetUid: string | null = null;
  private matrixUseCatalyst = false;

  private fxCanvas: HTMLCanvasElement;
  private fxCtx: CanvasRenderingContext2D;
  private colorCanvas: HTMLCanvasElement;
  private colorCtx: CanvasRenderingContext2D;
  private colorImg: ImageData;
  private colorU32: Uint32Array;
  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;
  private lightImg: ImageData;
  private lightU32: Uint32Array;
  private frame: PixelfxFrame;
  private activeFx: PixelfxInstance[] = [];
  private rafId = 0;
  private lastT = 0;

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("modal-forge")!;
    this.contentEl = document.getElementById("forge-content")!;
    this.legendEl = document.getElementById("forge-matrix-legend")!;
    this.principleEl = document.getElementById("forge-principle-strip");
    this.stageTagEl = document.getElementById("forge-stage-tag");
    this.fxCanvas = document.getElementById("forge-vfx-canvas") as HTMLCanvasElement;
    this.fxCtx = this.fxCanvas.getContext("2d")!;
    this.fxCtx.imageSmoothingEnabled = false;

    const w = this.fxCanvas.width;
    const h = this.fxCanvas.height;
    this.frame = createFrame(w, h, 0, 0);

    this.colorCanvas = document.createElement("canvas");
    this.colorCanvas.width = w;
    this.colorCanvas.height = h;
    this.colorCtx = this.colorCanvas.getContext("2d")!;
    this.colorImg = this.colorCtx.createImageData(w, h);
    this.colorU32 = new Uint32Array(this.colorImg.data.buffer);

    this.lightCanvas = document.createElement("canvas");
    this.lightCanvas.width = w;
    this.lightCanvas.height = h;
    this.lightCtx = this.lightCanvas.getContext("2d")!;
    this.lightImg = this.lightCtx.createImageData(w, h);
    this.lightU32 = new Uint32Array(this.lightImg.data.buffer);

    this._decorateChrome();

    document.getElementById("btn-close-forge")!.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal(null);
    });

    document.getElementById("forge-tab-enhance")!.addEventListener("click", () => {
      if (this.matrixPhase === "channeling") return;
      sfx.playUiClick();
      this.tab = "enhance";
      this.render();
    });

    document.getElementById("forge-tab-craft")!.addEventListener("click", () => {
      if (this.matrixPhase === "channeling") return;
      sfx.playUiClick();
      this.tab = "craft";
      this.render();
    });

    document.getElementById("forge-tab-random")!.addEventListener("click", () => {
      if (this.matrixPhase === "channeling") return;
      sfx.playUiClick();
      this.tab = "random";
      this.render();
    });

    onCodixelReady(() => {
      if (!this.root.classList.contains("hidden")) {
        this.render();
      }
    });
  }

  private _decorateChrome() {
    const titleIco = document.getElementById("forge-title-ico");
    if (titleIco) titleIco.innerHTML = renderPixelIcon("anvil", 16);

    const tabEnh = document.getElementById("forge-tab-enhance");
    if (tabEnh) tabEnh.innerHTML = `${renderPixelIcon("anvil", 14)}<span>+1..+10</span>`;

    const tabCraft = document.getElementById("forge-tab-craft");
    if (tabCraft) tabCraft.innerHTML = `${renderPixelIcon("hammer", 14)}<span>CHẾ TẠO</span>`;

    const tabRand = document.getElementById("forge-tab-random");
    if (tabRand) tabRand.innerHTML = `${renderPixelIcon("dice", 14)}<span>3→1</span>`;
  }

  private _renderPrincipleStrip() {
    if (!this.principleEl) return;
    if (this.tab === "enhance") {
      this.principleEl.innerHTML = `
        <span class="fp-chip" title="Trang bị không bao giờ vỡ hay mất cấp khi thất bại">${renderPixelIcon("shield", 12)}<span>0% Hỏng</span></span>
        <span class="fp-chip gold" title="Mỗi lần thất bại tích thêm +20% tỉ lệ (+25% khi đập +10) cho lần kế tiếp">${renderPixelIcon("spark", 12)}<span>Hụt +20%/+25% Pity</span></span>
        <span class="fp-chip cyan" title="Đạt +5 mở khe Khảm 8 Sắc Tố Nguyên Tố">${renderPixelIcon("crystal", 12)}<span>+5 Khảm Hệ</span></span>
      `;
    } else if (this.tab === "craft") {
      this.principleEl.innerHTML = `
        <span class="fp-chip" title="Ghép nguyên liệu + Vàng thành trang bị mới">${renderPixelIcon("hammer", 12)}<span>Nguyên liệu</span></span>
        <span class="fp-arrow">${renderPixelIcon("arrow_right", 12)}</span>
        <span class="fp-chip gold" title="Chế tạo thành công 100%, không bao giờ hụt">${renderPixelIcon("check", 12)}<span>100% Thành Công</span></span>
      `;
    } else {
      this.principleEl.innerHTML = `
        <span class="fp-chip" title="Chọn 3 trang bị thường trong túi">${renderPixelIcon("bag", 12)}<span>3 Món</span></span>
        <span class="fp-chip gold" title="Phí rèn ngẫu nhiên">${renderPixelIcon("coin", 12)}<span>${RANDOM_FORGE_GOLD_COST}G</span></span>
        <span class="fp-arrow">${renderPixelIcon("arrow_right", 12)}</span>
        <span class="fp-chip cyan" title="Đầu ra luôn cao hơn bậc trung bình + có tỉ lệ nhảy bậc">${renderPixelIcon("dice", 12)}<span>1 Món Bậc Cao</span></span>
      `;
    }

    if (this.stageTagEl) {
      this.stageTagEl.textContent =
        this.tab === "enhance" ? "ĐE CƯỜNG HÓA" : this.tab === "craft" ? "BÀN CHẾ TẠO" : "BỆ RÈN 3→1";
    }
  }

  show(initialTab?: "enhance" | "craft" | "random") {
    const requestedTab = initialTab ?? this.game.pendingForgeTab;
    this.game.pendingForgeTab = null;
    if (requestedTab === "enhance" || requestedTab === "craft" || requestedTab === "random") {
      this.tab = requestedTab;
    }
    this.root.classList.remove("hidden");
    this.resultMsg = "";
    this.lastFlash = null;
    this.matrixPhase = "idle";
    this.matrixProgress = 0;
    this.matrixTimer = 0;
    this.strikeFlash = 0;
    this.strikeCount = 0;
    const equips = this.game.inv.getAllEquipmentInstances();
    if (!this.selectedUid && equips.length > 0) {
      this.selectedUid = equips[0].item.uid;
    }
    this.render();
    this._startFxLoop();
  }

  hide() {
    this.matrixPhase = "idle";
    this.matrixProgress = 0;
    this.strikeFlash = 0;
    this.strikeCount = 0;
    this.matrixTargetUid = null;
    this.root.classList.add("hidden");
  }

  private _spawnStrikeSpark() {
    const cx = this.fxCanvas.width / 2;
    const cy = Math.floor(this.fxCanvas.height / 2) + 8;
    const mod = PIXELFX_MODS["impacts/hit-spark"] ?? PIXELFX_MODS["lightning/zap-hit"];
    if (mod) {
      this.activeFx.push(
        createFx(mod, {
          x: cx + (Math.random() - 0.5) * 14,
          y: cy + (Math.random() - 0.5) * 8,
          palette: PAL.gold,
          seed: (Math.random() * 9999) | 0,
        })
      );
    }
  }

  private _burstSparks(success: boolean) {
    const cx = this.fxCanvas.width / 2;
    const cy = Math.floor(this.fxCanvas.height / 2) + 6;
    const primaryMod = PIXELFX_MODS[success ? "impacts/parry" : "impacts/hit-spark"];
    if (primaryMod) {
      this.activeFx.push(
        createFx(primaryMod, {
          x: cx,
          y: cy,
          palette: success ? PAL.gold : PAL.blood,
          seed: (Math.random() * 9999) | 0,
        })
      );
    }
    if (success && PIXELFX_MODS["pickups/collect-burst"]) {
      this.activeFx.push(
        createFx(PIXELFX_MODS["pickups/collect-burst"], {
          x: cx,
          y: cy,
          palette: PAL.cyber,
          seed: (Math.random() * 9999) | 0,
        })
      );
    }
    if (success && PIXELFX_MODS["holy/holy-pillar"]) {
      this.activeFx.push(
        createFx(PIXELFX_MODS["holy/holy-pillar"], {
          x: cx,
          y: cy + 16,
          palette: PAL.gold,
          seed: (Math.random() * 9999) | 0,
        })
      );
    }
    if (!success && PIXELFX_MODS["explosions/small-explosion"]) {
      this.activeFx.push(
        createFx(PIXELFX_MODS["explosions/small-explosion"], {
          x: cx,
          y: cy,
          palette: PAL.blood,
          seed: (Math.random() * 9999) | 0,
        })
      );
    }
  }

  private _formatStatDelta(before?: NormalizedEquipStats, after?: NormalizedEquipStats): string {
    if (!before || !after) return "";
    const parts: string[] = [];
    if (after.atk !== before.atk) parts.push(`ATK ${before.atk}→${after.atk}`);
    if (after.def !== before.def) parts.push(`DEF ${before.def}→${after.def}`);
    if (after.maxHp !== before.maxHp) parts.push(`HP ${before.maxHp}→${after.maxHp}`);
    if (after.crit !== before.crit) parts.push(`CRIT ${before.crit}%→${after.crit}%`);
    if (after.spd !== before.spd) parts.push(`SPD ${before.spd}→${after.spd}`);
    if (after.elementBonus !== before.elementBonus) {
      parts.push(`HỆ ${before.elementBonus}%→${after.elementBonus}%`);
    }
    return parts.join(" · ");
  }

  private _resolveChanneling() {
    const uid = this.matrixTargetUid;
    this.matrixTargetUid = null;
    if (!uid) {
      this.matrixPhase = "idle";
      this.render();
      return;
    }

    const res = this.game.forge.enhanceItem(
      uid,
      this.game.inv,
      this.game.quests,
      this.matrixUseCatalyst
    );
    this.resultMsg = res.message;
    this.resultOk = res.succeeded;

    if (res.ok) {
      const def = res.item ? ITEMS[res.item.defId] : undefined;
      this.lastFlash = {
        ok: res.succeeded,
        label: def
          ? `${def.name} ${res.item!.enhanceLevel > 0 ? `+${res.item!.enhanceLevel}` : ""}`
          : "Trang bị",
        deltaText: this._formatStatDelta(res.beforeStats, res.afterStats),
        bonusText: res.rolledBonusText,
      };
      this.matrixPhase = res.succeeded ? "success" : "fail";
      this.matrixTimer = 1.45;
      this.strikeFlash = 1;
      this._burstSparks(res.succeeded);
      if (res.succeeded) {
        sfx.playForgeSuccess();
        this.game.recalcPlayerStats(true);
        this.game.refreshHud();
        this.game.saveGame(false);
      } else {
        sfx.playMatrixShatter();
        this.game.refreshHud();
      }
    } else {
      this.matrixPhase = "idle";
      sfx.playForgeFail();
    }
    this.render();
  }

  private _startFxLoop() {
    if (this.rafId) return;
    this.lastT = performance.now();
    const tick = (now: number) => {
      if (this.root.classList.contains("hidden")) {
        this.rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastT) / 1000));
      this.lastT = now;

      if (this.strikeFlash > 0) {
        this.strikeFlash = Math.max(0, this.strikeFlash - dt * 5.2);
      }

      if (this.matrixPhase === "channeling") {
        this.matrixRot += dt * 3.8;
        this.matrixProgress = Math.min(1, this.matrixProgress + dt / CHANNEL_DURATION);

        while (
          this.strikeCount < STRIKE_MARKS.length &&
          this.matrixProgress >= STRIKE_MARKS[this.strikeCount]
        ) {
          this.strikeCount++;
          this.strikeFlash = 1;
          sfx.playForgeHammer(this.strikeCount);
          this._spawnStrikeSpark();
        }

        this._updateMatrixLegend();
        if (this.matrixProgress >= 1) {
          this._resolveChanneling();
        }
      } else {
        this.matrixRot += dt * 0.85;
        if (this.matrixTimer > 0) {
          this.matrixTimer = Math.max(0, this.matrixTimer - dt);
          if (this.matrixTimer <= 0 && this.matrixPhase !== "idle") {
            this.matrixPhase = "idle";
            this._updateMatrixLegend();
          }
        }
      }

      this._drawMatrixCanvas(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private _drawPixelHammer(
    ctx: CanvasRenderingContext2D,
    pivotX: number,
    pivotY: number,
    angleRad: number
  ) {
    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(angleRad);
    // Wooden handle
    ctx.fillStyle = "#5c361c";
    ctx.fillRect(-3, -24, 6, 26);
    ctx.fillStyle = "#945a2f";
    ctx.fillRect(-2, -23, 2, 24);
    // Iron hammer head
    ctx.fillStyle = "#161a26";
    ctx.fillRect(-15, -34, 30, 14);
    ctx.fillStyle = "#6c7a9c";
    ctx.fillRect(-14, -33, 28, 12);
    ctx.fillStyle = "#b8c7e8";
    ctx.fillRect(-13, -32, 26, 3);
    // Gold rune band on head
    ctx.fillStyle = "#ffe066";
    ctx.fillRect(-2, -33, 4, 12);
    ctx.restore();
  }

  private _drawAnvil(ctx: CanvasRenderingContext2D, cx: number, topY: number, glowCol: string) {
    // Anvil shadow
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(cx - 40, topY + 22, 80, 6);
    // Base block
    ctx.fillStyle = "#1a1d2b";
    ctx.fillRect(cx - 32, topY + 16, 64, 8);
    ctx.fillStyle = "#353c54";
    ctx.fillRect(cx - 30, topY + 17, 60, 6);
    // Waist
    ctx.fillStyle = "#252a3d";
    ctx.fillRect(cx - 16, topY + 8, 32, 9);
    // Top horn & face
    ctx.fillStyle = "#171a26";
    ctx.fillRect(cx - 34, topY, 68, 10);
    ctx.fillStyle = "#576285";
    ctx.fillRect(cx - 32, topY + 1, 64, 8);
    // Horn taper on left
    ctx.fillStyle = "#485273";
    ctx.fillRect(cx - 42, topY + 2, 10, 5);
    ctx.fillRect(cx - 46, topY + 3, 4, 3);
    // Bright top edge highlight (reflects forge heat)
    ctx.fillStyle = glowCol;
    ctx.fillRect(cx - 30, topY + 1, 60, 2);
  }

  private _drawRateMeter(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    basePct: number,
    pityPct: number,
    catPct: number
  ) {
    const barX = 12;
    const barY = h - 18;
    const barW = w - 70;
    const barH = 10;

    ctx.fillStyle = "#0b0914";
    ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
    ctx.fillStyle = "#1d1b30";
    ctx.fillRect(barX, barY, barW, barH);

    const total = Math.min(100, basePct + pityPct + catPct);
    const wBase = Math.round((Math.min(100, basePct) / 100) * barW);
    const wPity = Math.round((Math.min(100 - basePct, pityPct) / 100) * barW);
    const wCat = Math.round((Math.min(100 - basePct - pityPct, catPct) / 100) * barW);

    if (wBase > 0) {
      ctx.fillStyle = "#44ee88";
      ctx.fillRect(barX, barY, wBase, barH);
    }
    if (wPity > 0) {
      ctx.fillStyle = "#ffe066";
      ctx.fillRect(barX + wBase, barY, wPity, barH);
    }
    if (wCat > 0) {
      ctx.fillStyle = "#5ef2ff";
      ctx.fillRect(barX + wBase + wPity, barY, wCat, barH);
    }

    // Crisp pixel notch ticks every 25%
    ctx.fillStyle = "rgba(11,9,20,0.6)";
    for (let q = 1; q < 4; q++) {
      ctx.fillRect(barX + Math.round((barW * q) / 4), barY, 1, barH);
    }

    ctx.font = "bold 11px monospace";
    ctx.textBaseline = "middle";
    ctx.fillStyle = total >= 80 ? "#44ee88" : total >= 50 ? "#ffe066" : "#ff9b70";
    ctx.fillText(`${total}%`, barX + barW + 6, barY + barH / 2 + 1);
  }

  private _drawMatrixCanvas(dt: number) {
    const ctx = this.fxCtx;
    const w = this.fxCanvas.width;
    const h = this.fxCanvas.height;
    const shakeX =
      this.strikeFlash > 0.15 ? Math.round((Math.random() - 0.5) * 6 * this.strikeFlash) : 0;
    const shakeY =
      this.strikeFlash > 0.15 ? Math.round((Math.random() - 0.5) * 4 * this.strikeFlash) : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    const cx = Math.floor(w / 2);
    const anvilTopY = h - 54;

    // 16-bit dark stone smithy backdrop
    ctx.fillStyle = "#100d1c";
    ctx.fillRect(-6, -6, w + 12, h + 12);

    // Brick arch silhouette
    ctx.fillStyle = "#19152a";
    ctx.fillRect(14, 14, w - 28, h - 42);
    ctx.fillStyle = "#120f20";
    ctx.fillRect(26, 22, w - 52, h - 56);

    // Furnace fire hearth behind the anvil (glows stronger during forging!)
    const heat =
      this.matrixPhase === "channeling"
        ? 0.95
        : this.matrixPhase === "success"
          ? 1.0
          : this.matrixPhase === "fail"
            ? 0.3
            : 0.55 + Math.sin(this.matrixRot * 3) * 0.12;
    const fireH = Math.round(24 + heat * 16);
    ctx.fillStyle = this.matrixPhase === "fail" ? "#451420" : "#5e1f14";
    ctx.fillRect(cx - 44, anvilTopY - fireH + 10, 88, fireH);
    ctx.fillStyle = this.matrixPhase === "fail" ? "#8c2438" : "#d95b1e";
    ctx.fillRect(cx - 34, anvilTopY - Math.round(fireH * 0.72) + 10, 68, Math.round(fireH * 0.72));
    ctx.fillStyle = this.matrixPhase === "success" ? "#fff3a0" : "#ffae34";
    ctx.fillRect(cx - 22, anvilTopY - Math.round(fireH * 0.44) + 10, 44, Math.round(fireH * 0.44));

    // Furnace iron grate bars
    ctx.fillStyle = "#1a1728";
    for (let gx = cx - 36; gx <= cx + 36; gx += 12) {
      ctx.fillRect(gx, anvilTopY - 26, 3, 28);
    }

    // Subtle geometric rune ring behind anvil
    const glowCol =
      this.matrixPhase === "success"
        ? "#44ee88"
        : this.matrixPhase === "fail"
          ? "#ff5a70"
          : this.matrixPhase === "channeling"
            ? "#ffe066"
            : "#7aa2f7";

    ctx.save();
    ctx.translate(cx, anvilTopY - 22);
    ctx.rotate(this.matrixRot * 0.5);
    ctx.strokeStyle = glowCol;
    ctx.globalAlpha = this.matrixPhase === "channeling" ? 0.75 : 0.28;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Iron anvil
    this._drawAnvil(ctx, cx, anvilTopY, this.strikeFlash > 0.2 ? "#ffffff" : glowCol);

    // Determine item(s) to render on stage based on active tab
    const selItem = this.selectedUid ? this.game.inv.findByUid(this.selectedUid)?.item : undefined;
    const selDef = selItem ? ITEMS[selItem.defId] : undefined;

    if (this.tab === "enhance") {
      const enhInfo = selItem
        ? this.game.forge.getEnhanceInfo(selItem, this.game.inv, this.useCatalyst)
        : null;
      const tierCol = selDef ? RARITY_INFO[selDef.rarity].color : "#5ef2ff";
      const hoverY =
        this.matrixPhase === "channeling"
          ? anvilTopY - 34 + Math.round(this.strikeFlash * 4)
          : anvilTopY - 36 + Math.round(Math.sin(this.matrixRot * 2.2) * 2);

      // Left/Right material nodes feeding into the item
      const leftNodeX = cx - 72;
      const rightNodeX = cx + 72;
      const nodeY = anvilTopY - 22;
      for (const nx of [leftNodeX, rightNodeX]) {
        if (this.matrixPhase === "channeling") {
          ctx.strokeStyle = "#ffe066";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(nx, nodeY);
          ctx.lineTo(
            nx + (cx - nx) * this.matrixProgress,
            nodeY + (hoverY + 16 - nodeY) * this.matrixProgress
          );
          ctx.stroke();
        }
        ctx.fillStyle = "#1d2238";
        ctx.fillRect(nx - 8, nodeY - 8, 16, 16);
        ctx.strokeStyle = enhInfo?.canEnhance ? "#44ee88" : "#4b5478";
        ctx.lineWidth = 1;
        ctx.strokeRect(nx - 8, nodeY - 8, 16, 16);
      }

      // Draw actual first 2 material icons inside the side nodes
      if (enhInfo) {
        const m0 = enhInfo.materials[0] ? ITEMS[enhInfo.materials[0].defId] : undefined;
        const m1 = enhInfo.materials[1] ? ITEMS[enhInfo.materials[1].defId] : undefined;
        if (m0) drawItemIcon(ctx, m0, 16, leftNodeX - 8, nodeY - 8);
        if (m1) drawItemIcon(ctx, m1, 16, rightNodeX - 8, nodeY - 8);
      }

      // Top Catalyst crystal node
      if (selItem && selItem.enhanceLevel >= 3 && selItem.enhanceLevel < 10) {
        const catY = 20;
        ctx.fillStyle = this.useCatalyst ? "#194359" : "#17192b";
        ctx.fillRect(cx - 10, catY - 8, 20, 16);
        ctx.strokeStyle = this.useCatalyst ? "#5ef2ff" : "#424a6b";
        ctx.strokeRect(cx - 10, catY - 8, 20, 16);
        if (this.useCatalyst) {
          ctx.fillStyle = "#5ef2ff";
          ctx.fillRect(cx - 4, catY - 4, 8, 8);
          if (this.matrixPhase === "channeling") {
            ctx.strokeStyle = "#5ef2ff";
            ctx.beginPath();
            ctx.moveTo(cx, catY + 8);
            ctx.lineTo(cx, hoverY);
            ctx.stroke();
          }
        }
      }

      // Rarity halo & actual selected item pixel sprite on the anvil
      if (selDef) {
        ctx.fillStyle = tierCol;
        ctx.globalAlpha = this.matrixPhase === "fail" ? 0.22 : 0.3;
        ctx.fillRect(cx - 20, hoverY - 4, 40, 40);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = this.strikeFlash > 0.25 ? "#ffffff" : tierCol;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cx - 19, hoverY - 3, 38, 38);
        drawItemIcon(ctx, selDef, 32, cx - 16, hoverY);

        // +N corner badge on canvas
        ctx.fillStyle = "#100d1c";
        ctx.fillRect(cx + 6, hoverY - 3, 18, 12);
        ctx.font = "bold 10px monospace";
        ctx.fillStyle = "#ffe066";
        ctx.textBaseline = "top";
        ctx.fillText(`+${selItem!.enhanceLevel}`, cx + 7, hoverY - 2);
      }

      // Animated 16-bit Pixel Blacksmith Hammer (3 crisp strikes during channeling)
      let hammerAngle = 0.72 + Math.sin(this.matrixRot * 1.5) * 0.08;
      if (this.matrixPhase === "channeling") {
        // Map progress into 3 swing cycles [0..1]
        const cycle = (this.matrixProgress * 3) % 1;
        // Wind-up back (0..0.65), fast slam down (0.65..0.85), recoil (0.85..1)
        if (cycle < 0.65) {
          hammerAngle = 0.2 + (cycle / 0.65) * 0.95;
        } else if (cycle < 0.85) {
          const t = (cycle - 0.65) / 0.2;
          hammerAngle = 1.15 - t * 1.65;
        } else {
          const t = (cycle - 0.85) / 0.15;
          hammerAngle = -0.5 + t * 0.7;
        }
      } else if (this.matrixPhase === "success") {
        hammerAngle = 0.95;
      }
      this._drawPixelHammer(ctx, cx + 42, anvilTopY - 4, hammerAngle);

      // Fail Pity Shield Visual (+20% / +25% gold protection pulse!)
      if (this.matrixPhase === "fail") {
        const wave = 1 - Math.max(0, this.matrixTimer / 1.45);
        const failGain = selItem?.enhanceLevel === 9 ? 25 : 20;
        ctx.strokeStyle = "#ffe066";
        ctx.lineWidth = 2;
        ctx.globalAlpha = Math.max(0.15, 1 - wave * 0.7);
        ctx.strokeRect(cx - 24, hoverY - 8, 48, 48);
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#1d1609";
        ctx.fillRect(cx - 44, 14, 88, 16);
        ctx.strokeStyle = "#ffe066";
        ctx.strokeRect(cx - 44, 14, 88, 16);
        ctx.font = "bold 10px monospace";
        ctx.fillStyle = "#ffe066";
        ctx.textBaseline = "middle";
        ctx.fillText(`AN TOÀN +${failGain}%`, cx - 38, 22);
      } else if (this.matrixPhase === "success") {
        ctx.fillStyle = "#0e291b";
        ctx.fillRect(cx - 38, 14, 76, 16);
        ctx.strokeStyle = "#44ee88";
        ctx.strokeRect(cx - 38, 14, 76, 16);
        ctx.font = "bold 10px monospace";
        ctx.fillStyle = "#44ee88";
        ctx.textBaseline = "middle";
        ctx.fillText(`+1 THÀNH CÔNG`, cx - 35, 22);
      }

      // Live Probability / Pity / Catalyst Meter Bar at bottom
      if (enhInfo && selItem && selItem.enhanceLevel < 10) {
        const catBonus = this.useCatalyst && selItem.enhanceLevel >= 3 ? CATALYST_BONUS_PCT : 0;
        const pity = enhInfo.pityBonus;
        const base = Math.max(0, enhInfo.successRate - pity - catBonus);
        this._drawRateMeter(ctx, w, h, base, pity, catBonus);
      } else if (selItem && selItem.enhanceLevel >= 10) {
        this._drawRateMeter(ctx, w, h, 100, 0, 0);
      }
    } else if (this.tab === "craft") {
      const rec =
        FORGE_RECIPES.find((r) => r.id === this.selectedCraftId) ??
        FORGE_RECIPES.find((r) => !r.isHidden && !r.isHiddenRecipe);
      const recDef = rec ? ITEMS[rec.resultDefId] : undefined;
      const hoverY = anvilTopY - 36 + Math.round(Math.sin(this.matrixRot * 2) * 2);

      if (recDef) {
        const col = RARITY_INFO[recDef.rarity].color;
        ctx.strokeStyle = col;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(cx - 21, hoverY - 5, 42, 42);
        ctx.setLineDash([]);
        drawItemIcon(ctx, recDef, 32, cx - 16, hoverY);
      }
      this._drawPixelHammer(ctx, cx + 44, anvilTopY - 4, 0.72 + Math.sin(this.matrixRot * 1.4) * 0.08);
      this._drawRateMeter(ctx, w, h, 100, 0, 0);
    } else {
      // Random Forge (3 -> 1) Visual Sacrifice Altar
      const selUids = [...this.randomForgeUids];
      const slotPos = [
        { x: cx - 58, y: 34 },
        { x: cx, y: 20 },
        { x: cx + 58, y: 34 },
      ];
      for (let i = 0; i < 3; i++) {
        const sp = slotPos[i];
        const uid = selUids[i];
        const bagItem = uid ? this.game.inv.findByUid(uid)?.item : undefined;
        const bagDef = bagItem ? ITEMS[bagItem.defId] : undefined;

        if (bagDef) {
          ctx.strokeStyle = "#ffe066";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y + 14);
          ctx.lineTo(cx, anvilTopY - 18);
          ctx.stroke();
        }

        ctx.fillStyle = bagDef ? "#211d38" : "#141224";
        ctx.fillRect(sp.x - 14, sp.y - 14, 28, 28);
        ctx.strokeStyle = bagDef ? RARITY_INFO[bagDef.rarity].color : "#464d70";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sp.x - 14, sp.y - 14, 28, 28);
        if (bagDef) {
          drawItemIcon(ctx, bagDef, 24, sp.x - 12, sp.y - 12);
        } else {
          ctx.font = "bold 12px monospace";
          ctx.fillStyle = "#5c648a";
          ctx.textBaseline = "middle";
          ctx.fillText(String(i + 1), sp.x - 3, sp.y + 1);
        }
      }

      // Mystery output orb on anvil
      ctx.fillStyle = selUids.length === 3 ? "#ffe066" : "#5ef2ff";
      ctx.globalAlpha = 0.25 + (selUids.length / 3) * 0.45;
      ctx.beginPath();
      ctx.arc(cx, anvilTopY - 18, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.font = "bold 16px monospace";
      ctx.fillStyle = "#ffffff";
      ctx.textBaseline = "middle";
      ctx.fillText("?", cx - 5, anvilTopY - 17);

      // Fill meter showing 0/3..3/3
      this._drawRateMeter(ctx, w, h, Math.round((selUids.length / 3) * 100), 0, 0);
    }

    // Strike impact flash overlay
    if (this.strikeFlash > 0.1) {
      ctx.fillStyle = this.matrixPhase === "fail" ? "#ff4466" : "#fff5cc";
      ctx.globalAlpha = this.strikeFlash * 0.26;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }

    // Rising embers
    if (Math.random() < (this.matrixPhase === "channeling" ? 0.72 : 0.22)) {
      ctx.fillStyle = this.matrixPhase === "fail" ? "#ff4466" : "#ffaa33";
      ctx.fillRect(
        Math.round(cx + (Math.random() - 0.5) * 64),
        anvilTopY - 8 - Math.round(Math.random() * 28),
        2,
        2
      );
    }

    // Composite pixelfx particle layer
    if (this.activeFx.length > 0) {
      clearFrame(this.frame);
      for (let i = this.activeFx.length - 1; i >= 0; i--) {
        const fx = this.activeFx[i];
        fx.update(dt);
        fx.draw(this.frame, "back");
        fx.draw(this.frame, "front");
        if (fx.done()) this.activeFx.splice(i, 1);
      }
      this.colorU32.set(this.frame.color);
      this.colorCtx.putImageData(this.colorImg, 0, 0);
      ctx.drawImage(this.colorCanvas, 0, 0);

      this.lightU32.set(this.frame.light);
      this.lightCtx.putImageData(this.lightImg, 0, 0);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(this.lightCanvas, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  private _updateMatrixLegend() {
    const sel = this.selectedUid ? this.game.inv.findByUid(this.selectedUid)?.item : undefined;
    const def = sel ? ITEMS[sel.defId] : undefined;
    const pity = sel?.pityBonus ?? 0;

    let stateChip = `<span class="fml-state idle">${renderPixelIcon("anvil", 12)} Sẵn sàng</span>`;
    if (this.matrixPhase === "channeling") {
      const pct = Math.round(this.matrixProgress * 100);
      stateChip = `<span class="fml-state active">${renderPixelIcon("hammer", 12)} Rèn ${pct}%</span>`;
    } else if (this.lastFlash) {
      const failGainPct = sel?.enhanceLevel === 9 ? 25 : 20;
      stateChip = this.lastFlash.ok
        ? `<span class="fml-state ok">${renderPixelIcon("check", 12)} ${this.lastFlash.label}</span>`
        : `<span class="fml-state fail">${renderPixelIcon("shield", 12)} Bảo toàn · +${failGainPct}% Pity</span>`;
    }

    const deltaLine =
      this.lastFlash && this.lastFlash.deltaText
        ? `<div class="fml-delta">${this.lastFlash.deltaText}</div>`
        : "";
    const bonusLine =
      this.lastFlash && this.lastFlash.bonusText
        ? `<div class="fml-bonus">${renderPixelIcon("spark", 12)} ${this.lastFlash.bonusText}</div>`
        : "";

    this.legendEl.innerHTML = `
      <div class="fml-row">${stateChip}</div>
      ${def && this.tab === "enhance" ? `<div class="fml-item" style="color:${RARITY_INFO[def.rarity].color}">${def.name} <b>+${sel!.enhanceLevel}</b></div>` : ""}
      <div class="fml-pills">
        <span class="fml-pill gold" title="Bảo hiểm Pity: tăng tỉ lệ sau mỗi lần thất bại">${renderPixelIcon("shield", 12)} +${pity}%</span>
        <span class="fml-pill ${this.useCatalyst ? "cyan" : "dim"}" title="Xúc tác Lăng Kính (+${CATALYST_BONUS_PCT}%)">${renderPixelIcon("crystal", 12)} ${this.useCatalyst ? `+${CATALYST_BONUS_PCT}%` : "Tắt"}</span>
      </div>
      ${deltaLine}
      ${bonusLine}
    `;
  }

  render() {
    const goldEl = document.getElementById("forge-gold-val");
    if (goldEl) {
      goldEl.innerHTML = `${renderPixelIcon("coin", 13)} ${this.game.inv.gold} G`;
    }
    const forgeTabEntries: Array<["enhance" | "craft" | "random", string]> = [
      ["enhance", "forge-tab-enhance"],
      ["craft", "forge-tab-craft"],
      ["random", "forge-tab-random"],
    ];
    for (const [tabKey, btnId] of forgeTabEntries) {
      const btn = document.getElementById(btnId) as HTMLButtonElement | null;
      if (!btn) continue;
      const isActive = this.tab === tabKey;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
      if (!isActive && typeof document !== "undefined" && document.activeElement === btn) {
        btn.blur();
      }
    }
    this._renderPrincipleStrip();

    const banner = this.resultMsg
      ? `<div class="forge-msg ${this.resultOk ? "ok" : "fail"}">${this.resultMsg}</div>`
      : "";

    if (this.tab === "enhance") {
      this._renderEnhance(banner);
    } else if (this.tab === "craft") {
      this._renderCraft(banner);
    } else {
      this._renderRandomForge(banner);
    }
    this._updateMatrixLegend();
  }

  private _renderEnhance(banner: string) {
    const classId = this.game.player.classId;
    const equips = this.game.inv.getAllEquipmentInstances();
    if (!equips.some((e) => e.item.uid === this.selectedUid)) {
      this.selectedUid = equips[0]?.item.uid ?? null;
    }
    const busy = this.matrixPhase === "channeling";

    const listHtml = equips.length
      ? equips
          .map(({ item, equipped }) => {
            const def = ITEMS[item.defId];
            const col = RARITY_INFO[def.rarity].color;
            const tInfo = getTierBadge(def);
            const sel = item.uid === this.selectedUid ? "selected" : "";
            const infDot =
              item.enhanceLevel >= 5 && item.infusedElement
                ? `<span class="forge-el-dot" style="background:${ELEMENT_DISPLAY[item.infusedElement].color}" title="Hệ ${ELEMENT_DISPLAY[item.infusedElement].label}"></span>`
                : "";
            const classWarn = !canClassEquip(def, classId)
              ? `<span class="class-req-bad" title="Khác hệ hiện tại">!</span>`
              : "";
            return `
              <div class="forge-list-item rarity-${def.rarity} ${sel}" data-pick="${item.uid}" data-review-uid="${item.uid}" style="border-color:${col}">
                <canvas class="px-item-icon" width="28" height="28" data-icon-def="${def.id}" data-icon-enh="${item.enhanceLevel}"></canvas>
                <span class="tier-pill" style="color:${tInfo.color};background:${tInfo.bg}">${tInfo.badge}</span>
                <span class="forge-item-name" style="color:${col}">${def.name} ${item.enhanceLevel > 0 ? `<b>+${item.enhanceLevel}</b>` : ""}</span>
                ${infDot}
                ${classWarn}
                ${equipped ? `<span class="eq-badge" title="Đang trang bị">${renderPixelIcon("check", 11)}</span>` : ""}
              </div>
            `;
          })
          .join("")
      : `<div class="detail-empty">Chưa có trang bị</div>`;

    let rightHtml = `<div class="detail-empty">Chọn trang bị bên trái</div>`;
    if (this.selectedUid) {
      const found = this.game.inv.findByUid(this.selectedUid);
      if (found) {
        const item = found.item;
        const def = ITEMS[item.defId];
        const rCol = RARITY_INFO[def.rarity].color;
        const curSt = getItemEffectiveStats(item);
        const nextSt = getItemEffectiveStats({
          ...item,
          enhanceLevel: Math.min(10, item.enhanceLevel + 1),
        });
        const info = this.game.forge.getEnhanceInfo(item, this.game.inv, this.useCatalyst);
        const milestoneSummary = getItemMilestoneSummary(item);

        const milestonePills = [3, 5, 7, 10]
          .map((lv, idx) => {
            const done = item.enhanceLevel >= lv;
            const tip = milestoneSummary[idx] ?? `Mốc +${lv}`;
            return `<span class="forge-ms-pill ${done ? "done" : ""}" title="${tip}">+${lv}</span>`;
          })
          .join("");

        const statChips: string[] = [];
        if (curSt.atk || nextSt.atk) statChips.push(`<span class="fs-chip">ATK ${curSt.atk}→<b>${nextSt.atk}</b></span>`);
        if (curSt.def || nextSt.def) statChips.push(`<span class="fs-chip">DEF ${curSt.def}→<b>${nextSt.def}</b></span>`);
        if (curSt.maxHp || nextSt.maxHp) statChips.push(`<span class="fs-chip">HP ${curSt.maxHp}→<b>${nextSt.maxHp}</b></span>`);
        if (curSt.crit || nextSt.crit) statChips.push(`<span class="fs-chip">CRIT ${curSt.crit}%→<b>${nextSt.crit}%</b></span>`);
        if (curSt.spd || nextSt.spd) statChips.push(`<span class="fs-chip">SPD ${curSt.spd}→<b>${nextSt.spd}</b></span>`);
        if (curSt.elementBonus || nextSt.elementBonus) {
          statChips.push(`<span class="fs-chip">HỆ ${curSt.elementBonus}%→<b>${nextSt.elementBonus}%</b></span>`);
        }
        if (curSt.poiseBreakPct || nextSt.poiseBreakPct) {
          statChips.push(`<span class="fs-chip">PHÁ +${curSt.poiseBreakPct}%→<b>+${nextSt.poiseBreakPct}%</b></span>`);
        }
        if (curSt.skillCdPct || nextSt.skillCdPct) {
          const fmtCdPct = (v: number) => (v > 0 ? `+${v}%` : `${v}%`);
          statChips.push(`<span class="fs-chip">CD ${fmtCdPct(curSt.skillCdPct)}→<b>${fmtCdPct(nextSt.skillCdPct)}</b></span>`);
        }

        const matChips = info.materials
          .map((m) => {
            const have = this.game.inv.countItem(m.defId);
            const ok = have >= m.qty;
            const mName = ITEMS[m.defId]?.name ?? m.defId;
            return `
              <span class="forge-mat-chip ${ok ? "ok" : "miss"}" data-review-def="${m.defId}" title="${mName}: ${have}/${m.qty}">
                <canvas class="px-item-icon forge-mat-ico" width="18" height="18" data-icon-def="${m.defId}" data-icon-enh="0"></canvas>
                <span>${have}/${m.qty}</span>
              </span>
            `;
          })
          .join("");

        const shardHave = this.game.inv.countItem("mat_prism_shard");
        const catalystChip =
          item.enhanceLevel >= 3 && item.enhanceLevel < 10
            ? `
              <label class="forge-boost-chip ${this.useCatalyst ? "on" : ""}" title="Dùng ${CATALYST_SHARD_COST} Mảnh Lăng Kính để tăng +${CATALYST_BONUS_PCT}% tỉ lệ (Có: ${shardHave})">
                <input type="checkbox" id="chk-forge-catalyst" ${this.useCatalyst ? "checked" : ""} ${(shardHave < CATALYST_SHARD_COST && !this.useCatalyst) || busy ? "disabled" : ""} />
                ${renderPixelIcon("crystal", 13)}
                <span>+${CATALYST_BONUS_PCT}% (${shardHave}/${CATALYST_SHARD_COST})</span>
              </label>
            `
            : "";

        const bs = item.bonusStats;
        const bsParts: string[] = [];
        if (bs?.atk) bsParts.push(`+${bs.atk} ATK`);
        if (bs?.mag) bsParts.push(`+${bs.mag} MAG`);
        if (bs?.def) bsParts.push(`+${bs.def} DEF`);
        if (bs?.maxHp) bsParts.push(`+${bs.maxHp} HP`);
        if (bs?.spd) bsParts.push(`+${bs.spd} SPD`);
        if (bs?.crit) bsParts.push(`+${bs.crit}% CRIT`);
        if (bs?.aspdPct) bsParts.push(`+${bs.aspdPct}% ASPD`);
        if (bs?.critDmgPct) bsParts.push(`+${bs.critDmgPct}% CDMG`);
        const fateDieCount = this.game.inv.countItem("cs_fate_die");

        const bonusRow = `
          <div class="forge-bonus-strip">
            <span class="forge-bonus-txt" title="Dòng phụ thức tỉnh khi cường hóa +1 trở lên">
              ${renderPixelIcon("spark", 12)}
              ${bsParts.length ? `<b>${bsParts.join(" · ")}</b>` : `<span style="color:#8d96b8">Dòng phụ: mở ở +1</span>`}
            </span>
            <button class="px-btn sm ${fateDieCount > 0 && !busy ? "primary" : "disabled"}" id="btn-fate-reroll" ${fateDieCount <= 0 || busy ? "disabled" : ""} data-review-def="cs_fate_die" title="Dùng Xúc Xắc Đổi Mệnh để xoay lại dòng phụ">
              ${renderPixelIcon("dice", 12)} Đổi (${fateDieCount})
            </button>
          </div>
        `;

        let infuseHtml = "";
        if (item.enhanceLevel >= 5) {
          const curInf = item.infusedElement
            ? `<b style="color:${ELEMENT_DISPLAY[item.infusedElement].color}">${ELEMENT_DISPLAY[item.infusedElement].label}</b>`
            : `<span style="color:#8d96b8">Chưa khảm</span>`;
          const btns = INFUSABLE_ELEMENTS.map((el) => {
            const meta = ELEMENT_DISPLAY[el];
            const havePigment = this.game.inv.countItem(meta.pigmentId);
            const canInf = havePigment >= 1 && this.game.inv.gold >= INFUSE_GOLD_COST && !busy;
            return `
              <button class="px-btn sm forge-el-btn ${canInf ? "" : "disabled"}" data-infuse="${el}" data-review-def="${meta.pigmentId}" title="${meta.label} (${meta.bonusHint}) · Phí ${INFUSE_GOLD_COST}G + 1 Bột" style="border-color:${meta.color};color:${meta.color}">
                ${meta.label} (${havePigment})
              </button>
            `;
          }).join("");
          infuseHtml = `
            <div class="forge-infuse-box">
              <div class="forge-infuse-hdr">
                <span>${renderPixelIcon("crystal", 12)} KHẢM SẮC TỐ: ${curInf}</span>
                <span class="forge-infuse-cost">${renderPixelIcon("coin", 11)} ${INFUSE_GOLD_COST}G</span>
              </div>
              <div class="forge-infuse-grid">${btns}</div>
            </div>
          `;
        } else {
          infuseHtml = `
            <div class="forge-infuse-locked" title="Cường hóa đạt +5 để mở khóa khe Khảm 8 Sắc Tố Nguyên Tố">
              ${renderPixelIcon("lock", 12)} <span>+5 Mở Khảm Sắc Tố</span>
            </div>
          `;
        }

        const classReqChip =
          def.requiredClass && def.requiredClass !== "all"
            ? `<span class="${canClassEquip(def, classId) ? "class-req-ok" : "class-req-bad"}">${CLASS_DISPLAY_NAMES[def.requiredClass]}</span>`
            : "";

        rightHtml = `
          <div class="forge-detail">
            <div class="forge-flow-strip">
              <div class="forge-flow-box" style="border-color:${rCol}">
                <canvas class="px-item-icon" width="32" height="32" data-icon-def="${def.id}" data-icon-enh="${item.enhanceLevel}"></canvas>
                <span class="ffb-lv">+${item.enhanceLevel}</span>
              </div>
              <span class="forge-flow-arrow">${renderPixelIcon("arrow_right", 16)}</span>
              <div class="forge-flow-box next" style="border-color:${rCol}">
                <canvas class="px-item-icon" width="32" height="32" data-icon-def="${def.id}" data-icon-enh="${info.nextLevel}"></canvas>
                <span class="ffb-lv next">+${info.nextLevel}</span>
              </div>
              <div class="forge-flow-meta">
                <div class="forge-flow-name" style="color:${rCol}">${def.name} ${classReqChip}</div>
                <div class="forge-flow-pills">
                  <span class="ff-pill rate">${info.successRate}%</span>
                  ${info.pityBonus > 0 ? `<span class="ff-pill pity">+${info.pityBonus}% Pity</span>` : ""}
                  <span class="ff-pill safe" title="${def.slot ? SLOT_LABELS[def.slot] : ""}">${renderPixelIcon("shield", 11)} An toàn</span>
                  <span class="forge-ms-row">${milestonePills}</span>
                </div>
              </div>
            </div>

            <div class="forge-stat-chips">${statChips.join("")}</div>
            ${bonusRow}

            <div class="forge-cost-bar">
              <span class="forge-mat-chip ${this.game.inv.gold >= info.goldCost ? "ok" : "miss"}" title="Vàng cần thiết">
                ${renderPixelIcon("coin", 13)}
                <span>${this.game.inv.gold}/${info.goldCost}G</span>
              </span>
              ${matChips}
              ${catalystChip}
            </div>

            <button class="px-btn forge-cta-btn ${info.canEnhance && !busy ? "primary" : "disabled"}" id="btn-do-enhance">
              ${busy ? `${renderPixelIcon("hammer", 14)} ĐANG RÈN...` : `${renderPixelIcon("anvil", 14)} RÈN +${info.nextLevel} (${info.successRate}%)`}
            </button>
            ${info.reason ? `<div class="forge-reason">${info.reason}</div>` : ""}
            ${infuseHtml}
          </div>
        `;
      }
    }

    this.contentEl.innerHTML = `
      ${banner}
      <div class="forge-split">
        <div class="forge-list">${listHtml}</div>
        <div class="forge-panel">${rightHtml}</div>
      </div>
    `;
    this._paintIcons();

    this.contentEl.querySelectorAll("[data-pick]").forEach((el) => {
      el.addEventListener("click", () => {
        if (this.matrixPhase === "channeling") return;
        sfx.playUiClick();
        this.selectedUid = (el as HTMLElement).dataset.pick ?? null;
        this.resultMsg = "";
        this.lastFlash = null;
        this.render();
      });
    });

    this.contentEl.querySelector("#chk-forge-catalyst")?.addEventListener("change", (ev) => {
      if (this.matrixPhase === "channeling") return;
      sfx.playUiClick();
      this.useCatalyst = (ev.currentTarget as HTMLInputElement).checked;
      this.render();
    });

    this.contentEl.querySelector("#btn-do-enhance")?.addEventListener("click", () => {
      if (!this.selectedUid || this.matrixPhase === "channeling") return;
      const found = this.game.inv.findByUid(this.selectedUid);
      if (!found) return;
      const info = this.game.forge.getEnhanceInfo(found.item, this.game.inv, this.useCatalyst);
      if (!info.canEnhance) {
        this.resultMsg = info.reason ?? "Thiếu nguyên liệu hoặc vàng.";
        this.resultOk = false;
        sfx.playForgeFail();
        this.render();
        return;
      }

      this.resultMsg = "";
      this.matrixTargetUid = this.selectedUid;
      this.matrixUseCatalyst = this.useCatalyst;
      this.matrixProgress = 0;
      this.strikeCount = 0;
      this.strikeFlash = 0;
      this.matrixPhase = "channeling";
      sfx.playMatrixChannel();
      this.render();
    });

    this.contentEl.querySelector("#btn-fate-reroll")?.addEventListener("click", () => {
      if (!this.selectedUid || this.matrixPhase === "channeling") return;
      const res = this.game.forge.rerollSubstatsWithFateDie(this.selectedUid, this.game.inv);
      this.resultMsg = res.message;
      this.resultOk = res.succeeded;
      if (res.succeeded) {
        this.matrixPhase = "success";
        this.matrixTimer = 1.25;
        this._burstSparks(true);
        sfx.playFateReroll();
        this.game.recalcPlayerStats(true);
        this.game.refreshHud();
        this.game.saveGame(false);
      } else {
        sfx.playForgeFail();
      }
      this.render();
    });

    this.contentEl.querySelectorAll("[data-infuse]").forEach((el) => {
      el.addEventListener("click", () => {
        if (!this.selectedUid || this.matrixPhase === "channeling") return;
        const elem = (el as HTMLElement).dataset.infuse as InfusableElement;
        const res = this.game.forge.infuseElement(
          this.selectedUid,
          elem,
          this.game.inv,
          this.game.quests
        );
        this.resultMsg = res.message;
        this.resultOk = res.succeeded;
        if (res.succeeded) {
          this.matrixPhase = "success";
          this.matrixTimer = 1.25;
          this._burstSparks(true);
          sfx.playForgeInfuse(elem);
          this.game.recalcPlayerStats(true);
          this.game.refreshHud();
          this.game.saveGame(false);
        } else {
          sfx.playForgeFail();
        }
        this.render();
      });
    });
  }

  private _renderCraft(banner: string) {
    const classId = this.game.player.classId;
    const hiddenRecipes = FORGE_RECIPES.filter((r) => r.isHiddenRecipe || r.isHidden);
    const visibleHiddenRecipes = hiddenRecipes.filter(
      (r) => !r.isHidden || this.game.canRevealHiddenRecipe(r)
    );
    const unlockedHiddenCount = hiddenRecipes.filter((r) =>
      this.game.canRevealHiddenRecipe(r) || this.game.isHiddenItemUnlocked(r.resultDefId)
    ).length;

    const visibleAllRecipes = FORGE_RECIPES.filter(
      (r) => !r.isHidden || this.game.canRevealHiddenRecipe(r)
    );

    const filtered =
      this.craftFilter === "hidden"
        ? visibleHiddenRecipes
        : this.craftFilter === "class"
          ? visibleAllRecipes.filter((r) => canClassEquip(ITEMS[r.resultDefId], classId))
          : visibleAllRecipes;

    if (!this.selectedCraftId || !filtered.some((r) => r.id === this.selectedCraftId)) {
      this.selectedCraftId = filtered[0]?.id ?? null;
    }

    const filterBar = `
      <div class="craft-filter-bar">
        <button id="btn-craft-class" class="px-btn sm ${this.craftFilter === "class" ? "primary" : ""}">
          ${renderPixelIcon("sword", 12)} ${CLASS_DISPLAY_NAMES[classId]}
        </button>
        <button id="btn-craft-all" class="px-btn sm ${this.craftFilter === "all" ? "primary" : ""}">
          ${renderPixelIcon("bag", 12)} Tất cả (${visibleAllRecipes.length})
        </button>
        <button id="btn-craft-hidden" class="px-btn sm ${this.craftFilter === "hidden" ? "primary" : ""}" style="border-color:#ff9922;color:#ffe066">
          ${renderPixelIcon("spark", 12)} Ẩn (${unlockedHiddenCount}/${hiddenRecipes.length})
        </button>
      </div>
    `;

    const cards = filtered
      .map((rec) => {
        const def = ITEMS[rec.resultDefId];
        if (!def) return "";

        if (rec.isHidden && !this.game.canRevealHiddenRecipe(rec)) {
          return "";
        }

        if (rec.isHiddenRecipe && !this.game.canRevealHiddenRecipe(rec)) {
          const reqLv = rec.requiredLevel ?? 1;
          const lvOk = this.game.player.level >= reqLv;
          return `
            <div class="craft-card" style="border-color:#5a4d78;background:#120f1e" title="${rec.unlockHint ?? "Thu thập nguyên liệu từ Boss để giải mã"}">
              <div class="craft-head">
                <div class="craft-secret-ico">?</div>
                <span class="tier-pill" style="color:#ff9922;background:#301b3d">ẨN</span>
                <b style="color:#c2a8ff">???</b>
              </div>
              <div class="craft-mats">
                <span class="craft-mat ${lvOk ? "ok" : "miss"}">LV.${reqLv}</span>
                <span class="craft-mat miss">???</span>
              </div>
              <button class="px-btn sm disabled" disabled>${renderPixelIcon("lock", 12)} CHƯA MỞ</button>
            </div>
          `;
        }

        const rInfo = RARITY_INFO[def.rarity];
        const tInfo = getTierBadge(def);
        const isUnlocked = this.game.canRevealHiddenRecipe(rec);
        const check = this.game.forge.canCraft(rec, this.game.inv, this.game.player.level, isUnlocked);
        const usable = canClassEquip(def, classId);
        const clsTag =
          def.requiredClass && def.requiredClass !== "all"
            ? `<span class="${usable ? "class-req-ok" : "class-req-bad"}">${CLASS_DISPLAY_NAMES[def.requiredClass]}</span>`
            : "";
        const lvTag = rec.requiredLevel
          ? `<span class="forge-mat-chip ${this.game.player.level >= rec.requiredLevel ? "ok" : "miss"}">LV.${rec.requiredLevel}</span>`
          : "";

        const previewSt = getItemEffectiveStats({
          uid: `preview_${def.id}`,
          defId: def.id,
          enhanceLevel: 0,
          qty: 1,
        });
        const statPills: string[] = [];
        if (previewSt.atk) statPills.push(`ATK+${previewSt.atk}`);
        if (previewSt.def) statPills.push(`DEF+${previewSt.def}`);
        if (previewSt.maxHp) statPills.push(`HP+${previewSt.maxHp}`);
        if (previewSt.crit) statPills.push(`CRIT+${previewSt.crit}%`);

        const mats = rec.materials
          .map((m) => {
            const have = this.game.inv.countItem(m.defId);
            const mName = ITEMS[m.defId]?.name ?? m.defId;
            return `
              <span class="forge-mat-chip ${have >= m.qty ? "ok" : "miss"}" data-review-def="${m.defId}" title="${mName}: ${have}/${m.qty}">
                <canvas class="px-item-icon forge-mat-ico" width="18" height="18" data-icon-def="${m.defId}" data-icon-enh="0"></canvas>
                <span>${have}/${m.qty}</span>
              </span>
            `;
          })
          .join("");

        const cardTip = [rec.desc, def.passiveDesc].filter(Boolean).join(" · ");

        return `
          <div class="craft-card rarity-${def.rarity}" data-craft-preview="${rec.id}" data-review-def="${def.id}" style="border-color:${rInfo.color}" title="${cardTip}">
            <div class="craft-head">
              <canvas class="px-item-icon" width="32" height="32" data-icon-def="${def.id}" data-icon-enh="0"></canvas>
              <span class="tier-pill" style="color:${tInfo.color};background:${tInfo.bg}">${tInfo.badge}</span>
              <b style="color:${rInfo.color}">${def.name}</b>
              ${clsTag}
            </div>
            ${statPills.length ? `<div class="craft-stat-mini">${statPills.join(" · ")}</div>` : ""}
            <div class="craft-mats">
              ${lvTag}
              <span class="forge-mat-chip ${this.game.inv.gold >= rec.goldCost ? "ok" : "miss"}">${renderPixelIcon("coin", 12)} ${rec.goldCost}G</span>
              ${mats}
            </div>
            <button class="px-btn sm ${check.ok ? "good" : "disabled"}" data-craft="${rec.id}">
              ${renderPixelIcon("hammer", 13)} RÈN
            </button>
          </div>
        `;
      })
      .join("");

    this.contentEl.innerHTML = `${banner}${filterBar}<div class="craft-grid">${cards}</div>`;
    this._paintIcons();

    this.contentEl.querySelector("#btn-craft-class")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.craftFilter = "class";
      this.render();
    });

    this.contentEl.querySelector("#btn-craft-all")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.craftFilter = "all";
      this.render();
    });

    this.contentEl.querySelector("#btn-craft-hidden")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.craftFilter = "hidden";
      this.render();
    });

    this.contentEl.querySelectorAll<HTMLElement>("[data-craft-preview]").forEach((el) => {
      el.addEventListener("mouseenter", () => {
        this.selectedCraftId = el.dataset.craftPreview ?? null;
      });
    });

    this.contentEl.querySelectorAll("[data-craft]").forEach((el) => {
      el.addEventListener("click", () => {
        const recId = (el as HTMLElement).dataset.craft!;
        this.selectedCraftId = recId;
        const targetRec = FORGE_RECIPES.find((r) => r.id === recId);
        const isUnlocked = targetRec ? this.game.canRevealHiddenRecipe(targetRec) : false;
        const res = this.game.forge.craftRecipe(recId, this.game.inv, this.game.player.level, isUnlocked);
        this.resultMsg = res.message;
        this.resultOk = res.succeeded;
        if (res.succeeded) {
          const rec = FORGE_RECIPES.find((r) => r.id === recId);
          if (rec && ITEMS[rec.resultDefId]?.isHidden) {
            this.game.unlockHiddenItem(rec.resultDefId);
          }
          this.matrixPhase = "success";
          this.matrixTimer = 1.25;
          this.strikeFlash = 1;
          this._burstSparks(true);
          sfx.playForgeSuccess();
          this.game.refreshHud();
          this.game.saveGame(false);
        } else {
          sfx.playForgeFail();
        }
        this.render();
      });
    });
  }

  private _renderRandomForge(banner: string) {
    const eligible = this.game.inv.bag.filter((item) => {
      const def = ITEMS[item.defId];
      return Boolean(def?.category === "equipment" && !def.dropOnly && !def.isHidden && !def.seasonalBannerId);
    });
    const eligibleUids = new Set(eligible.map((item) => item.uid));
    this.randomForgeUids = new Set([...this.randomForgeUids].filter((uid) => eligibleUids.has(uid)));
    const selected = [...this.randomForgeUids];
    const info = this.game.forge.getRandomForgeInfo(selected, this.game.inv);

    const slotBoxes = [0, 1, 2]
      .map((idx) => {
        const uid = selected[idx];
        const bagItem = uid ? this.game.inv.findByUid(uid)?.item : undefined;
        const bagDef = bagItem ? ITEMS[bagItem.defId] : undefined;
        if (bagDef) {
          const col = RARITY_INFO[bagDef.rarity].color;
          return `
            <button type="button" class="forge-sac-slot filled" data-random-forge-pick="${uid}" style="border-color:${col}" title="Bỏ chọn ${bagDef.name}">
              <canvas class="px-item-icon" width="28" height="28" data-icon-def="${bagDef.id}" data-icon-enh="${bagItem!.enhanceLevel}"></canvas>
            </button>
          `;
        }
        return `<div class="forge-sac-slot empty">${idx + 1}</div>`;
      })
      .join("");

    const oddsPills = info.odds.length
      ? info.odds
          .map(({ rarity, chance }) => {
            const meta = RARITY_INFO[rarity];
            return `<span class="forge-mat-chip" style="color:${meta.color};border-color:${meta.color}">${meta.label} ${chance}%</span>`;
          })
          .join("")
      : `<span class="forge-mat-chip" style="color:#9ba4bf">Chọn 3 món</span>`;

    const cards = eligible.length
      ? eligible
          .map((item) => {
            const def = ITEMS[item.defId];
            const meta = RARITY_INFO[def.rarity];
            const isSelected = this.randomForgeUids.has(item.uid);
            return `
              <button type="button" class="craft-card rng-sacrifice-card ${isSelected ? "selected" : ""}" data-random-forge-pick="${item.uid}" style="border-color:${isSelected ? "#ffe066" : meta.color}">
                <div class="craft-head">
                  <canvas class="px-item-icon" width="28" height="28" data-icon-def="${def.id}" data-icon-enh="${item.enhanceLevel}"></canvas>
                  <span class="tier-pill" style="color:${meta.color};background:${meta.color}22">${meta.label}</span>
                  <b style="color:${meta.color}">${def.name}</b>
                  ${item.enhanceLevel > 0 ? `<span class="ff-pill">+${item.enhanceLevel}</span>` : ""}
                  ${isSelected ? `<span class="eq-badge">${renderPixelIcon("check", 11)}</span>` : ""}
                </div>
              </button>
            `;
          })
          .join("")
      : `<div class="detail-empty">Chưa có trang bị thường trong túi</div>`;

    this.contentEl.innerHTML = `
      ${banner}
      <div class="forge-sac-altar">
        <div class="forge-sac-slots">${slotBoxes}</div>
        <span class="forge-flow-arrow">${renderPixelIcon("arrow_right", 14)}</span>
        <span class="forge-mat-chip ${this.game.inv.gold >= RANDOM_FORGE_GOLD_COST ? "ok" : "miss"}">
          ${renderPixelIcon("coin", 13)} ${RANDOM_FORGE_GOLD_COST}G
        </span>
        <span class="forge-flow-arrow">${renderPixelIcon("arrow_right", 14)}</span>
        <div class="forge-sac-odds">${oddsPills}</div>
        <button id="btn-random-forge" class="px-btn ${info.canForge ? "good" : "disabled"}" ${info.canForge ? "" : "disabled"}>
          ${renderPixelIcon("dice", 14)} RÈN 3→1
        </button>
      </div>
      ${info.reason ? `<div class="forge-reason">${info.reason}</div>` : ""}
      <div class="craft-grid">${cards}</div>
    `;
    this._paintIcons();

    this.contentEl.querySelectorAll<HTMLButtonElement>("[data-random-forge-pick]").forEach((el) => {
      el.addEventListener("click", () => {
        const uid = el.dataset.randomForgePick!;
        if (this.randomForgeUids.has(uid)) {
          this.randomForgeUids.delete(uid);
        } else if (this.randomForgeUids.size < RANDOM_FORGE_SACRIFICE_COUNT) {
          this.randomForgeUids.add(uid);
        }
        sfx.playUiClick();
        this.render();
      });
    });

    this.contentEl.querySelector<HTMLButtonElement>("#btn-random-forge")?.addEventListener("click", () => {
      const result = this.game.forge.forgeRandomEquipment(
        [...this.randomForgeUids],
        this.game.inv,
        this.game.player.classId
      );
      this.resultMsg = result.message;
      this.resultOk = result.succeeded;
      if (result.succeeded) {
        this.randomForgeUids.clear();
        this.matrixPhase = "success";
        this.matrixTimer = 1.25;
        this.strikeFlash = 1;
        this._burstSparks(true);
        sfx.playForgeSuccess();
        this.game.refreshHud();
        this.game.saveGame(false);
      } else {
        sfx.playForgeFail();
      }
      this.render();
    });
  }

  private _paintIcons() {
    uiRarityFx.syncContainer(this.contentEl);
  }
}
