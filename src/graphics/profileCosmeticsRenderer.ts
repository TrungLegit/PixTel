import type {
  FinisherFxId,
  NameplateFxId,
  ProfileAvatarId,
  TrailFxId,
} from "../data/achievements";

interface AvatarPixelSprite {
  bgTop: string;
  bgBot: string;
  frameColor: string;
  palette: Record<string, string>;
  rows: readonly string[]; // 12x12 pixel art icon centered inside 16x16 frame
}

const AVATAR_SPRITES: Record<Exclude<ProfileAvatarId, "auto">, AvatarPixelSprite> = {
  avr_knight: {
    bgTop: "#14243b",
    bgBot: "#0b1322",
    frameColor: "#5ec8ff",
    palette: {
      ".": "",
      o: "#090d16",
      s: "#94b8d8",
      w: "#e8f6ff",
      g: "#ffd866",
      c: "#38e8ff",
      b: "#2a5c94",
    },
    rows: [
      "..oooooooo..",
      ".owwwwwwwwo.",
      "owssggggsswo",
      "owsbggggbswo",
      "owsbggggbswo",
      "owggggggggwo",
      "owsbgccgbswo",
      ".owsbccbswo.",
      ".owsbggbswo.",
      "..owsggswo..",
      "...owggwo...",
      "....oooo....",
    ],
  },
  avr_mage: {
    bgTop: "#28133b",
    bgBot: "#120920",
    frameColor: "#c97bff",
    palette: {
      ".": "",
      o: "#0d0718",
      p: "#b56bff",
      l: "#f0b8ff",
      w: "#ffffff",
      c: "#5ef2ff",
      g: "#ffd866",
    },
    rows: [
      "....g..c....",
      "...oooooo...",
      "..oolllppo..",
      ".oolwwllppo.",
      ".olwccwllpo.",
      ".olpccplppo.",
      ".oppplppppo.",
      "..oppppppo..",
      "...oooooo...",
      "..oggggggo..",
      ".ooggggggoo.",
      "............",
    ],
  },
  avr_rogue: {
    bgTop: "#0e2920",
    bgBot: "#081512",
    frameColor: "#52f296",
    palette: {
      ".": "",
      o: "#07120e",
      e: "#52f296",
      w: "#dcfff0",
      s: "#7b8fa6",
      g: "#ffd166",
      d: "#1d7a52",
    },
    rows: [
      ".oo......oo.",
      "owwo....owwo",
      ".oweo..oewo.",
      "..oweooewo..",
      "...oweewo...",
      "....oeeo....",
      "...oeddeo...",
      "..ogsoosgo..",
      ".oggo..oggo.",
      "oo.o....o.oo",
      "............",
      "....e..e....",
    ],
  },
  avr_tinker: {
    bgTop: "#2f1e0e",
    bgBot: "#170f08",
    frameColor: "#ffb84d",
    palette: {
      ".": "",
      o: "#120b05",
      g: "#ffb84d",
      y: "#ffe680",
      b: "#b86f28",
      c: "#5ef2ff",
      w: "#ffffff",
    },
    rows: [
      "....oooo....",
      ".oo.oyyo.oo.",
      "oyyooyyooyyo",
      ".oyyyyyyyyo.",
      "ooyyoooooyyo",
      "oyyocwwcoyyo",
      "oyyoccccozyo".replace("z", "y"),
      "ooygooooogyo",
      ".oggggggggo.",
      "ogbooggboogb".slice(0, 12),
      ".oo.oooo.oo.",
      "............",
    ],
  },
  avr_ranger: {
    bgTop: "#102b24",
    bgBot: "#091715",
    frameColor: "#7cf5c5",
    palette: {
      ".": "",
      o: "#071410",
      w: "#eafff7",
      m: "#6bf2c0",
      g: "#ffd875",
      b: "#8c5a32",
      f: "#38d9a9",
    },
    rows: [
      ".......ooo..",
      "....ooowwwo.",
      "..oobb..owwo",
      ".obb....omwo",
      "obb...oomo..",
      "ob..oomo..o.",
      "ob.omo...obo",
      ".oomo...obbo",
      ".offo..obb..",
      "offo.oobb...",
      "oo...oo.....",
      "............",
    ],
  },
  avr_forge_hammer: {
    bgTop: "#36170c",
    bgBot: "#1a0b07",
    frameColor: "#ff7a45",
    palette: {
      ".": "",
      o: "#140804",
      s: "#9fb1c9",
      w: "#eef6ff",
      f: "#ff6b35",
      y: "#ffe066",
      b: "#8d5524",
    },
    rows: [
      "..y......f..",
      ".oooooooooo.",
      "owwwwwssssso",
      "owwffsssssso",
      ".oooooooooo.",
      "....obbo....",
      "....obbo..y.",
      "....obbo....",
      "....obbo....",
      "...oobboo...",
      "...oyyyyo...",
      "....oooo....",
    ],
  },
  avr_campfire: {
    bgTop: "#24162b",
    bgBot: "#140d1a",
    frameColor: "#ff9f43",
    palette: {
      ".": "",
      o: "#12090d",
      r: "#ff4d4d",
      f: "#ff9f1c",
      y: "#ffe66d",
      w: "#ffffff",
      b: "#7f4f24",
    },
    rows: [
      ".....r......",
      "....oro..f..",
      "...orforo...",
      "..orfyyfro..",
      "..orywwyro..",
      "..ofywwyfo..",
      "...oyyyyo...",
      ".oobbbbbboo.",
      "obbboooobbbo",
      ".oo.oooo.oo.",
      "............",
      "............",
    ],
  },
  avr_lucky_clover: {
    bgTop: "#0f2b1d",
    bgBot: "#081710",
    frameColor: "#4be884",
    palette: {
      ".": "",
      o: "#07140d",
      l: "#7bf59b",
      g: "#2ec466",
      d: "#187a3d",
      y: "#ffe066",
    },
    rows: [
      "..ooo..ooo..",
      ".ollgoogglo.",
      ".olllgglllo.",
      "..oggggggo..",
      ".ooogdygooo.",
      "ollgdggdgllo",
      "olllgggglllo",
      ".oogdggdgoo.",
      "..ooogg.oo..",
      ".....ogo....",
      "....oggo....",
      "....oo......",
    ],
  },
  avr_music_bards: {
    bgTop: "#2e1530",
    bgBot: "#160a1c",
    frameColor: "#ff78c4",
    palette: {
      ".": "",
      o: "#140818",
      g: "#ffd166",
      y: "#fff099",
      p: "#ff78c4",
      c: "#7cf5ff",
    },
    rows: [
      "..oo....oo.p",
      ".oyyo..oyyop",
      ".oygo..ogyo.",
      ".oygccccgyo.",
      ".oygccccgyo.",
      "..oygccgyo..",
      "..oyggggyo..",
      "...oyggyo...",
      "..ooyggyoo..",
      "..oyyyyyyo..",
      "...oooooo...",
      "............",
    ],
  },
  avr_prism_cat: {
    bgTop: "#1a1836",
    bgBot: "#0d0c1d",
    frameColor: "#6be8ff",
    palette: {
      ".": "",
      o: "#0a0814",
      w: "#f4f1ff",
      s: "#c3b8e8",
      c: "#38f8ff",
      m: "#ff4db8",
      p: "#ff9ebb",
    },
    rows: [
      ".oo......oo.",
      "owwo....owwo",
      "owpwoooowpwo",
      "owwwwwwwwwwo",
      "oooooooooooo",
      "occcoooommmo",
      "occcoooommmo",
      "owwwwwwwwwwo",
      "owswwppwwswo",
      ".owwwwwwwwo.",
      "..oooooooo..",
      "............",
    ],
  },
  avr_derp_slime: {
    bgTop: "#0e292b",
    bgBot: "#081618",
    frameColor: "#5cf2c7",
    palette: {
      ".": "",
      o: "#071316",
      t: "#4ef2c9",
      l: "#a8ffea",
      d: "#1ba888",
      w: "#ffffff",
      p: "#ff8fab",
    },
    rows: [
      ".....oo.....",
      "....ollo....",
      "...oottoo...",
      "..otllltto..",
      ".otttttttto.",
      "ottowotowtto",
      "ottowtttotto",
      "otpttoottpto",
      "otddddddddto",
      ".oooooooooo.",
      "............",
      "............",
    ],
  },
  avr_teacup: {
    bgTop: "#2b2118",
    bgBot: "#17110d",
    frameColor: "#ffd166",
    palette: {
      ".": "",
      o: "#120d0a",
      s: "#d8f3ff",
      w: "#fffdf7",
      c: "#d4c5b9",
      t: "#6bc47d",
      g: "#ffd166",
    },
    rows: [
      "...s..s.....",
      "..s....s....",
      ".oooooooo...",
      "owttttttwooo",
      "owwwwwwwwwoo",
      "owwggggwwwoo",
      "owwwwwwwwwoo",
      ".owcccccwo..",
      "..oooooo....",
      "oooooooooo..",
      ".gggggggg...",
      "............",
    ],
  },
  avr_owl_scholar: {
    bgTop: "#1f1638",
    bgBot: "#100b1f",
    frameColor: "#a98bff",
    palette: {
      ".": "",
      o: "#0c0817",
      b: "#8d6e63",
      l: "#d7ccc8",
      g: "#ffd866",
      w: "#ffffff",
      y: "#ffb703",
    },
    rows: [
      ".oo......oo.",
      "obboooooobbo",
      ".obbbbbbbbo.",
      ".oggooooggo.",
      "ogwwoggoowgo".slice(0, 12),
      "ogwwoyyowwgo",
      ".oggoyyoggo.",
      ".obllllllbo.",
      ".oblblblbbo.",
      "..obllllbo..",
      "...oy..yo...",
      "............",
    ],
  },
  avr_halo_wing: {
    bgTop: "#2a2414",
    bgBot: "#14110b",
    frameColor: "#fff099",
    palette: {
      ".": "",
      o: "#141008",
      g: "#ffd866",
      y: "#fff6b3",
      w: "#ffffff",
      s: "#cfe8ff",
      c: "#5ef2ff",
    },
    rows: [
      "..oooooooo..",
      ".oyyyyyyyyo.",
      "..oooooooo..",
      "oo........oo",
      "owwo.oo.owwo",
      "owwwocccwwwo".slice(0, 12),
      ".owwsccswwo.",
      ".oswwccwwso.",
      "..oswwwwso..",
      "...os..so...",
      "............",
      "............",
    ],
  },
  avr_boss_crown: {
    bgTop: "#330e1b",
    bgBot: "#17070e",
    frameColor: "#ff5c77",
    palette: {
      ".": "",
      o: "#14050b",
      g: "#ffd166",
      y: "#fff099",
      r: "#ff3b6b",
      b: "#d99b26",
      w: "#ffffff",
    },
    rows: [
      ".....oo.....",
      ".oo..oy..oo.",
      "oyyooyyooyyo",
      "oygoyrryogyo",
      "oyggyrryggyo",
      "oyggggggggyo",
      "oygrggyggryo",
      "obbbbbbbbbbo",
      "oyyyyyyyyyyo",
      ".oooooooooo.",
      "............",
      "............",
    ],
  },
};

/**
 * Draws a crisp 16-bit pixel avatar onto any HTMLCanvasElement.
 * If `avatarId === "auto"`, delegates to `fallbackAutoBust` when provided.
 */
export function drawProfileAvatar(
  canvas: HTMLCanvasElement,
  avatarId: ProfileAvatarId | undefined,
  fallbackAutoBust?: (cv: HTMLCanvasElement) => void
): boolean {
  const id: ProfileAvatarId =
    avatarId && avatarId !== "auto" && avatarId in AVATAR_SPRITES ? avatarId : "auto";
  if (id === "auto") {
    if (fallbackAutoBust) {
      fallbackAutoBust(canvas);
      return true;
    }
    return false;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const cw = canvas.width;
  const ch = canvas.height;
  if (!Number.isFinite(cw) || !Number.isFinite(ch) || cw <= 0 || ch <= 0) return false;
  const spr = AVATAR_SPRITES[id];

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, cw, ch);

  // Crisp stepped pixel background + carved frame
  ctx.fillStyle = spr.bgBot;
  ctx.fillRect(0, 0, cw, ch);
  ctx.fillStyle = spr.bgTop;
  ctx.fillRect(0, 0, cw, Math.floor(ch * 0.56));

  // Outer pixel border
  ctx.fillStyle = "#09070f";
  ctx.fillRect(0, 0, cw, 1);
  ctx.fillRect(0, ch - 1, cw, 1);
  ctx.fillRect(0, 0, 1, ch);
  ctx.fillRect(cw - 1, 0, 1, ch);

  ctx.fillStyle = spr.frameColor;
  ctx.fillRect(1, 1, cw - 2, 1);
  ctx.fillRect(1, ch - 2, cw - 2, 1);
  ctx.fillRect(1, 1, 1, ch - 2);
  ctx.fillRect(cw - 2, 1, 1, ch - 2);

  // Scale 12x12 pixel icon cleanly in center
  const scale = Math.max(1, Math.floor(Math.min(cw - 6, ch - 6) / 12));
  const artW = 12 * scale;
  const artH = 12 * scale;
  const ox = Math.floor((cw - artW) / 2);
  const oy = Math.floor((ch - artH) / 2);

  for (let r = 0; r < spr.rows.length; r++) {
    const row = spr.rows[r];
    for (let c = 0; c < 12 && c < row.length; c++) {
      const chKey = row[c];
      const color = spr.palette[chKey];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(ox + c * scale, oy + r * scale, scale, scale);
    }
  }
  return true;
}

export interface OverheadNameplateDrawOpts {
  sx: number;
  sy: number;
  viewW: number;
  viewH: number;
  time: number;
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  classAccent: string;
  isSelf?: boolean;
  isHost?: boolean;
  isDowned?: boolean;
  isSpeaking?: boolean;
  guildTag?: string;
  tagname?: string;
  titleLabel?: string;
  nameplateFx?: NameplateFxId;
  showHpBar?: boolean;
}

const RAINBOW_HEX = [
  "#ff595e",
  "#ff924c",
  "#ffca3a",
  "#8ac926",
  "#52f296",
  "#38f8ff",
  "#8b80f9",
  "#ff70c8",
];

function drawOutlinedPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string,
  outline = "#090612"
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.fillStyle = outline;
  ctx.fillText(text, rx - 1, ry);
  ctx.fillText(text, rx + 1, ry);
  ctx.fillText(text, rx, ry - 1);
  ctx.fillText(text, rx, ry + 1);
  ctx.fillStyle = fill;
  ctx.fillText(text, rx, ry);
}

/**
 * Renders a crisp, unmistakable 16-bit overhead nameplate + HP bar + animated Nameplate FX
 * above Local & Remote Heroes on the world canvas (480x270 logical space).
 */
export function drawHeroOverheadNameplate(
  ctx: CanvasRenderingContext2D,
  opts: OverheadNameplateDrawOpts
): void {
  if (!ctx || !Number.isFinite(opts.sx) || !Number.isFinite(opts.sy)) return;
  const fx: NameplateFxId = opts.nameplateFx ?? "classic";
  const isDowned = Boolean(opts.isDowned) || opts.hp <= 0;
  const showHp = opts.showHpBar !== false;
  const topAnchorY = opts.sy - 25;

  ctx.save();
  ctx.textBaseline = "top";
  ctx.textAlign = "left";

  // 1. Optional HP Bar right above hero head
  if (showHp) {
    const barW = 22;
    const bx = Math.max(2, Math.min(opts.viewW - barW - 2, Math.round(opts.sx - barW / 2)));
    const by = Math.max(16, Math.min(opts.viewH - 6, topAnchorY));
    ctx.fillStyle = "#090612";
    ctx.fillRect(bx - 1, by - 1, barW + 2, 4);
    ctx.fillStyle = "#1b1528";
    ctx.fillRect(bx, by, barW, 2);
    const ratio = Math.max(0, Math.min(1, Math.max(0, opts.hp) / Math.max(1, opts.maxHp)));
    const fillW = isDowned ? barW : Math.max(ratio > 0 ? 1 : 0, Math.round(ratio * barW));
    ctx.fillStyle = isDowned
      ? Math.floor(opts.time * 6) % 2 === 0
        ? "#ff5268"
        : "#9e1c34"
      : opts.isSelf
        ? "#5ef2ff"
        : "#44ee88";
    if (fillW > 0) {
      ctx.fillRect(bx, by, fillW, 2);
    }
  }

  // 2. Main Nameplate Plaque
  const cleanName = (opts.name || "Lữ Khách").trim().slice(0, 20);
  const prefix = isDowned
    ? "🆘 "
    : opts.isSpeaking
      ? "🔊 "
      : opts.isHost
        ? "👑 "
        : "";
  const lvSuffix = ` · Lv.${Math.max(1, Math.floor(opts.level))}`;
  const fullLine = `${prefix}${cleanName}${lvSuffix}`;

  ctx.font = 'bold 8px "Pixelify Sans", "Be Vietnam Pro", monospace';
  const mainTextW = Math.ceil(ctx.measureText(fullLine).width);
  const padX = 4;
  const boxW = mainTextW + padX * 2;
  const boxH = 11;
  const boxX = Math.max(2, Math.min(opts.viewW - boxW - 2, Math.round(opts.sx - boxW / 2)));
  const boxY = Math.max(3, Math.min(opts.viewH - boxH - 5, topAnchorY - (showHp ? 13 : 9)));

  // Styled Background + Frame per NameplateFxId
  let bgFill = "rgba(10, 8, 20, 0.86)";
  let borderCol = opts.isSelf ? "#5ef2ff" : opts.classAccent;
  let textCol = isDowned ? "#ff8fa3" : opts.isSelf ? "#f0fcff" : "#fff7e6";
  let lvCol = opts.isSelf ? "#8ceeff" : "#ffd875";

  switch (fx) {
    case "emerald_wind":
      bgFill = "rgba(8, 28, 20, 0.9)";
      borderCol = "#52f296";
      textCol = "#d8ffea";
      lvCol = "#7cf5c5";
      break;
    case "chroma_wave":
      bgFill = "rgba(15, 10, 28, 0.9)";
      borderCol = RAINBOW_HEX[Math.floor(opts.time * 7) % RAINBOW_HEX.length];
      lvCol = "#ffe066";
      break;
    case "frost_crystal":
      bgFill = "rgba(9, 24, 40, 0.9)";
      borderCol = "#6be8ff";
      textCol = "#e4fbff";
      lvCol = "#90e0ef";
      break;
    case "solar_forge":
      bgFill = "rgba(34, 15, 7, 0.92)";
      borderCol = Math.floor(opts.time * 5) % 2 === 0 ? "#ffb703" : "#fb8500";
      textCol = "#fff1b8";
      lvCol = "#ffb703";
      break;
    case "glitch_neon":
      bgFill = "rgba(11, 7, 24, 0.92)";
      borderCol = "#00f5d4";
      textCol = "#e0fbfc";
      lvCol = "#ff4db8";
      break;
    case "void_eclipse":
      bgFill = "rgba(18, 8, 34, 0.92)";
      borderCol = "#c77dff";
      textCol = "#f3d9fa";
      lvCol = "#e0aaff";
      break;
    case "crimson_monarch":
      bgFill = "rgba(36, 8, 17, 0.92)";
      borderCol = "#ff4d6d";
      textCol = "#ffe5ec";
      lvCol = "#ffd166";
      break;
    default:
      break;
  }

  // Glitch Neon dual-offset frame
  if (fx === "glitch_neon") {
    const jitter = Math.floor(opts.time * 9) % 5 === 0 ? 1 : 0;
    ctx.fillStyle = "#ff2a85";
    ctx.fillRect(boxX + 1 + jitter, boxY + 1, boxW, boxH);
    ctx.fillStyle = "#00f5d4";
    ctx.fillRect(boxX - 1 - jitter, boxY - 1, boxW, boxH);
  }

  // Outer 1px silhouette + inner plaque + colored border
  ctx.fillStyle = "#07050e";
  ctx.fillRect(boxX - 1, boxY - 1, boxW + 2, boxH + 2);
  ctx.fillStyle = bgFill;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.fillStyle = isDowned ? "#ff5268" : borderCol;
  ctx.fillRect(boxX, boxY, boxW, 1);
  ctx.fillRect(boxX, boxY + boxH - 1, boxW, 1);
  ctx.fillRect(boxX, boxY, 1, boxH);
  ctx.fillRect(boxX + boxW - 1, boxY, 1, boxH);

  // Decorative animated pixel accents around plaque
  if (fx === "emerald_wind") {
    const lx = boxX - 2 + Math.round(Math.sin(opts.time * 3.5) * 2);
    const rx = boxX + boxW + 1 + Math.round(Math.cos(opts.time * 3.5) * 2);
    ctx.fillStyle = "#52f296";
    ctx.fillRect(lx, boxY + 2, 2, 1);
    ctx.fillRect(lx + 1, boxY + 3, 1, 1);
    ctx.fillRect(rx, boxY + boxH - 4, 2, 1);
  } else if (fx === "frost_crystal") {
    ctx.fillStyle = "#ffffff";
    const blink = Math.floor(opts.time * 4) % 2 === 0;
    ctx.fillRect(boxX - 1, boxY - 1, 2, 2);
    ctx.fillRect(boxX + boxW - 1, boxY + boxH - 1, 2, 2);
    if (blink) {
      ctx.fillStyle = "#6be8ff";
      ctx.fillRect(boxX - 2, boxY, 1, 1);
      ctx.fillRect(boxX + boxW + 1, boxY + boxH - 2, 1, 1);
    }
  } else if (fx === "solar_forge") {
    ctx.fillStyle = "#ffe066";
    ctx.fillRect(boxX, boxY, 2, 2);
    ctx.fillRect(boxX + boxW - 2, boxY, 2, 2);
    for (let i = 0; i < 3; i++) {
      const phase = (opts.time * 2.4 + i * 0.37) % 1;
      const ex = boxX + Math.round(((i + 0.5) / 3) * boxW + Math.sin(opts.time * 5 + i) * 2);
      const ey = boxY - Math.round(phase * 6);
      ctx.fillStyle = phase < 0.5 ? "#ffe066" : "#ff6b35";
      ctx.fillRect(ex, ey, 1, 1);
    }
  } else if (fx === "void_eclipse") {
    const orbitX = Math.round(Math.cos(opts.time * 3.2) * (boxW * 0.5 + 3));
    const orbitY = Math.round(Math.sin(opts.time * 3.2) * 3);
    const cx = Math.round(boxX + boxW / 2);
    const cy = Math.round(boxY + boxH / 2);
    ctx.fillStyle = "#e0aaff";
    ctx.fillRect(cx + orbitX, cy + orbitY, 2, 2);
    ctx.fillStyle = "#7b2cbf";
    ctx.fillRect(cx - orbitX, cy - orbitY, 2, 2);
  } else if (fx === "crimson_monarch") {
    ctx.fillStyle = "#ffd166";
    ctx.fillRect(boxX - 2, boxY + 3, 2, boxH - 6);
    ctx.fillRect(boxX + boxW, boxY + 3, 2, boxH - 6);
    ctx.fillRect(boxX - 1, boxY - 1, 2, 2);
    ctx.fillRect(boxX + boxW - 1, boxY - 1, 2, 2);
  }

  // Render Text inside Plaque
  let curX = boxX + padX;
  const textY = boxY + 1;
  if (prefix) {
    drawOutlinedPixelText(ctx, prefix, curX, textY, isDowned ? "#ff5268" : "#ffe066");
    curX += Math.ceil(ctx.measureText(prefix).width);
  }

  if (fx === "chroma_wave" && !isDowned) {
    const chars = Array.from(cleanName);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const colIdx = (Math.floor(opts.time * 8) + i) % RAINBOW_HEX.length;
      drawOutlinedPixelText(ctx, ch, curX, textY, RAINBOW_HEX[colIdx]);
      curX += Math.ceil(ctx.measureText(ch).width);
    }
  } else {
    drawOutlinedPixelText(ctx, cleanName, curX, textY, textCol);
    curX += Math.ceil(ctx.measureText(cleanName).width);
  }

  drawOutlinedPixelText(ctx, lvSuffix, curX, textY, lvCol);

  // 3. Sub-tag above main plaque: [GUILD] + #Tagname or Title
  const subParts: string[] = [];
  if (opts.guildTag) subParts.push(`[${opts.guildTag.slice(0, 5)}]`);
  if (opts.tagname) subParts.push(`#${opts.tagname.slice(0, 14)}`);
  else if (opts.titleLabel && opts.titleLabel !== "Lữ Khách") {
    subParts.push(`«${opts.titleLabel.slice(0, 14)}»`);
  }

  if (subParts.length > 0 && boxY >= 11) {
    const subText = subParts.join(" ");
    ctx.font = 'bold 7px "Pixelify Sans", "Be Vietnam Pro", monospace';
    const subW = Math.ceil(ctx.measureText(subText).width);
    const subX = Math.max(2, Math.min(opts.viewW - subW - 2, Math.round(opts.sx - subW / 2)));
    const subY = boxY - 9;
    drawOutlinedPixelText(
      ctx,
      subText,
      subX,
      subY,
      opts.tagname ? "#7cf5ff" : "#ffd875"
    );
  }

  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
// HERO TRAIL SYSTEM (World-Space Running Color Ribbons, Footsteps & Honor Bursts)
// ─────────────────────────────────────────────────────────────────────────────

interface RibbonNode {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

interface TrailParticle {
  kind: "spark" | "mirage" | "note" | "footprint" | "petal" | "bolt" | "butterfly";
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  color: string;
  secondaryColor?: string;
  facing: number;
  variant: number;
}

interface ActorTrailTrack {
  lastX: number;
  lastY: number;
  distAccum: number;
  stepSide: number;
  fx: TrailFxId;
  ribbon: RibbonNode[];
}

interface HonorBurstInstance {
  x: number;
  y: number;
  fxId: FinisherFxId;
  label: string;
  age: number;
  maxAge: number;
}

const RIBBON_BANDS = ["#ff595e", "#ffca3a", "#52f296", "#38f8ff", "#c77dff"];

const PIXEL_NOTE_SINGLE = [
  "..111",
  "..1.1",
  "..1..",
  "111..",
  "111..",
];

const PIXEL_NOTE_DOUBLE = [
  ".1111",
  ".1..1",
  ".1..1",
  "11..1",
  "11.11",
];

export class HeroTrailSystem {
  private tracks = new Map<string, ActorTrailTrack>();
  private particles: TrailParticle[] = [];
  private bursts: HonorBurstInstance[] = [];

  clear(): void {
    this.tracks.clear();
    this.particles.length = 0;
    this.bursts.length = 0;
  }

  removeActor(actorId: string): void {
    this.tracks.delete(actorId);
  }

  getActiveParticleCount(): number {
    let ribbonCount = 0;
    for (const tr of this.tracks.values()) ribbonCount += tr.ribbon.length;
    return this.particles.length + ribbonCount;
  }

  recordActorPosition(
    actorId: string,
    x: number,
    y: number,
    trailFx: TrailFxId | undefined,
    opts?: { facing?: number; dashing?: boolean; classAccent?: string; sprinting?: boolean; biomeDustColor?: string }
  ): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const fx: TrailFxId = trailFx ?? "none";
    if (fx === "none" && !opts?.sprinting) {
      const existing = this.tracks.get(actorId);
      if (existing && existing.ribbon.length === 0) {
        this.tracks.delete(actorId);
      }
      return;
    }

    let tr = this.tracks.get(actorId);
    if (!tr) {
      tr = {
        lastX: x,
        lastY: y,
        distAccum: 0,
        stepSide: 1,
        fx,
        ribbon: [],
      };
      this.tracks.set(actorId, tr);
      return;
    }

    tr.fx = fx;
    const dx = x - tr.lastX;
    const dy = y - tr.lastY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    tr.lastX = x;
    tr.lastY = y;

    // Ignore teleports > 90px
    if (dist > 90) {
      tr.ribbon.length = 0;
      tr.distAccum = 0;
      return;
    }
    if (dist < 0.35) return;

    const facing = opts?.facing ?? (dx < 0 ? -1 : 1);
    const isDash = Boolean(opts?.dashing);

    if (fx === "none") {
      // Sprint-only biome-tinted footstep dust puffs when no cosmetic trail is equipped
      tr.distAccum += dist;
      if (tr.distAccum >= 11) {
        tr.distAccum = 0;
        tr.stepSide *= -1;
        this.spawnFootstepDust(x, y, opts?.biomeDustColor ?? "#cbd5e1", facing);
      }
      return;
    }

    if (fx === "prism_ribbon" || fx === "pixel_lightning") {
      tr.distAccum += dist;
      const spacing = isDash ? 3 : 4.5;
      if (tr.distAccum >= spacing) {
        tr.distAccum = 0;
        tr.ribbon.push({
          x,
          y: y - 3,
          age: 0,
          maxAge: fx === "prism_ribbon" ? 0.56 : 0.36,
        });
        if (tr.ribbon.length > 22) tr.ribbon.shift();
        if (fx === "pixel_lightning" && this.particles.length < 160 && Math.random() < 0.55) {
          this.particles.push({
            kind: "spark",
            x: x + (Math.random() - 0.5) * 6,
            y: y - 3 + (Math.random() - 0.5) * 4,
            vx: (Math.random() - 0.5) * 18,
            vy: -8 - Math.random() * 14,
            age: 0,
            maxAge: 0.28,
            color: Math.random() < 0.5 ? "#5ef2ff" : "#ffe066",
            facing,
            variant: 0,
          });
        }
      }
      return;
    }

    tr.distAccum += dist;
    const emitEvery =
      fx === "afterimage_mirage"
        ? isDash
          ? 6
          : 11
        : fx === "magma_footprints"
          ? 10
          : isDash
            ? 5
            : 8;

    if (tr.distAccum < emitEvery) return;
    tr.distAccum = 0;
    tr.stepSide *= -1;

    if (this.particles.length >= 160) {
      this.particles.shift();
    }

    switch (fx) {
      case "prism_shimmer": {
        const colors = ["#5ef2ff", "#ffe066", "#ff85d8", "#7cf5c5"];
        this.particles.push({
          kind: "spark",
          x: x + (Math.random() - 0.5) * 7,
          y: y - 1 + (Math.random() - 0.5) * 3,
          vx: (Math.random() - 0.5) * 8,
          vy: -10 - Math.random() * 8,
          age: 0,
          maxAge: 0.45,
          color: colors[Math.floor(Math.random() * colors.length)],
          facing,
          variant: Math.floor(Math.random() * 2),
        });
        break;
      }
      case "afterimage_mirage": {
        this.particles.push({
          kind: "mirage",
          x,
          y,
          vx: 0,
          vy: 0,
          age: 0,
          maxAge: isDash ? 0.36 : 0.28,
          color: isDash ? "#38f8ff" : opts?.classAccent ?? "#5ef2ff",
          secondaryColor: "#a855f7",
          facing,
          variant: tr.stepSide > 0 ? 1 : 0,
        });
        break;
      }
      case "starlight_notes": {
        const isNote = Math.random() < 0.65;
        const noteColors = ["#ffe066", "#ff85d8", "#7cf5ff"];
        this.particles.push({
          kind: isNote ? "note" : "spark",
          x: x + (Math.random() - 0.5) * 6,
          y: y - 5,
          vx: (Math.random() - 0.5) * 10,
          vy: -14 - Math.random() * 8,
          age: 0,
          maxAge: 0.62,
          color: noteColors[Math.floor(Math.random() * noteColors.length)],
          facing,
          variant: Math.random() < 0.5 ? 0 : 1,
        });
        break;
      }
      case "magma_footprints": {
        const perpX = dist > 0.01 ? (-dy / dist) * 2.5 * tr.stepSide : tr.stepSide * 2;
        const perpY = dist > 0.01 ? (dx / dist) * 2.5 * tr.stepSide : 0;
        this.particles.push({
          kind: "footprint",
          x: x + perpX,
          y: y + perpY,
          vx: 0,
          vy: 0,
          age: 0,
          maxAge: 0.85,
          color: "#ff6b00",
          secondaryColor: "#ffe066",
          facing,
          variant: 0,
        });
        this.particles.push({
          kind: "spark",
          x: x + perpX,
          y: y + perpY - 1,
          vx: (Math.random() - 0.5) * 6,
          vy: -12 - Math.random() * 10,
          age: 0,
          maxAge: 0.38,
          color: "#ff9e00",
          facing,
          variant: 0,
        });
        break;
      }
      case "sakura_petals": {
        const pinks = ["#ff85c0", "#ffb3d9", "#ffe5f1"];
        this.particles.push({
          kind: "petal",
          x: x + (Math.random() - 0.5) * 8,
          y: y - 6 + (Math.random() - 0.5) * 4,
          vx: -dx * 2 + (Math.random() - 0.5) * 10,
          vy: 4 + Math.random() * 6,
          age: 0,
          maxAge: 0.78,
          color: pinks[Math.floor(Math.random() * pinks.length)],
          secondaryColor: "#ff5c9e",
          facing,
          variant: Math.random() * Math.PI * 2,
        });
        break;
      }
      case "void_butterflies": {
        this.particles.push({
          kind: "butterfly",
          x: x + (Math.random() - 0.5) * 8,
          y: y - 4,
          vx: (Math.random() - 0.5) * 16,
          vy: -12 - Math.random() * 10,
          age: 0,
          maxAge: 0.72,
          color: Math.random() < 0.5 ? "#c77dff" : "#ff70a6",
          secondaryColor: "#f3d9fa",
          facing,
          variant: Math.random() * 10,
        });
        break;
      }
      default:
        break;
    }
  }

  /** Emits a crisp 2-pixel biome-tinted footstep dust puff during sprint/locomotion. */
  spawnFootstepDust(x: number, y: number, color = "#cbd5e1", facing = 1): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (this.particles.length >= 160) this.particles.shift();
    this.particles.push({
      kind: "footprint",
      x: x - facing * 2,
      y: y - 1,
      vx: -facing * 9,
      vy: -5,
      age: 0,
      maxAge: 0.34,
      color,
      secondaryColor: "#ffffff",
      facing,
      variant: 1,
    });
  }

  spawnHonorBurst(x: number, y: number, fxId: FinisherFxId, label = ""): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const resolved: FinisherFxId = fxId === "none" ? "crest_prism_firework" : fxId;
    this.bursts.push({
      x,
      y,
      fxId: resolved,
      label: label.slice(0, 28),
      age: 0,
      maxAge: 1.35,
    });
    if (this.bursts.length > 8) this.bursts.shift();
  }

  update(dt: number): void {
    if (!Number.isFinite(dt)) return;
    const step = Math.min(0.1, Math.max(0, dt));
    for (const tr of this.tracks.values()) {
      for (let i = tr.ribbon.length - 1; i >= 0; i--) {
        tr.ribbon[i].age += step;
        if (tr.ribbon[i].age >= tr.ribbon[i].maxAge) {
          tr.ribbon.splice(i, 1);
        }
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += step;
      if (p.age >= p.maxAge) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * step;
      p.y += p.vy * step;
      if (p.kind === "petal") {
        p.x += Math.sin(p.age * 8 + p.variant) * 14 * step;
      } else if (p.kind === "butterfly") {
        p.x += Math.cos(p.age * 11 + p.variant) * 18 * step;
      }
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      this.bursts[i].age += step;
      if (this.bursts[i].age >= this.bursts[i].maxAge) {
        this.bursts.splice(i, 1);
      }
    }
  }

  drawWorldTrails(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number
  ): void {
    if (!ctx) return;
    ctx.save();

    // 1. Connected Ribbons & Pixel-Stepped Lightning Chains
    for (const tr of this.tracks.values()) {
      const pts = tr.ribbon;
      if (pts.length < 2) continue;

      if (tr.fx === "prism_ribbon") {
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];
          const sxA = a.x - camX;
          const syA = a.y - camY;
          const sxB = b.x - camX;
          const syB = b.y - camY;
          if (sxB < -20 || syB < -20 || sxB > viewW + 20 || syB > viewH + 20) continue;

          const lifeRatio = 1 - b.age / b.maxAge;
          const segDx = sxB - sxA;
          const segDy = syB - syA;
          const segLen = Math.max(1, Math.ceil(Math.sqrt(segDx * segDx + segDy * segDy)));
          const flutter = Math.sin(time * 12 + i * 0.65) * 1.4 * (1 - lifeRatio * 0.4);
          const bandCount = lifeRatio > 0.45 ? 5 : 3;

          ctx.globalAlpha = Math.max(0.15, lifeRatio * 0.85);
          for (let s = 0; s <= segLen; s += 1) {
            const t = s / segLen;
            const px = Math.round(sxA + segDx * t);
            const py = Math.round(syA + segDy * t + flutter);
            for (let band = 0; band < bandCount; band++) {
              ctx.fillStyle = RIBBON_BANDS[band % RIBBON_BANDS.length];
              ctx.fillRect(px, py + band - Math.floor(bandCount / 2), 2, 1);
            }
          }
        }
      } else if (tr.fx === "pixel_lightning") {
        const plotSeg = (x0: number, y0: number, x1: number, y1: number) => {
          const dxS = x1 - x0;
          const dyS = y1 - y0;
          const steps = Math.max(2, Math.ceil(Math.sqrt(dxS * dxS + dyS * dyS)));
          ctx.fillStyle = "#38f8ff";
          for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            ctx.fillRect(Math.round(x0 + dxS * t) - 1, Math.round(y0 + dyS * t), 2, 2);
          }
          ctx.fillStyle = "#ffffff";
          for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            ctx.fillRect(Math.round(x0 + dxS * t), Math.round(y0 + dyS * t), 1, 1);
          }
        };
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];
          const sxA = Math.round(a.x - camX);
          const syA = Math.round(a.y - camY);
          const sxB = Math.round(b.x - camX);
          const syB = Math.round(b.y - camY);
          if (sxB < -20 || syB < -20 || sxB > viewW + 20 || syB > viewH + 20) continue;
          const lifeRatio = 1 - b.age / b.maxAge;
          const midX = Math.round((sxA + sxB) / 2 + Math.sin(time * 28 + i * 2.1) * 3);
          const midY = Math.round((syA + syB) / 2 + Math.cos(time * 26 + i * 1.7) * 3);
          ctx.globalAlpha = Math.max(0.2, lifeRatio * 0.9);
          plotSeg(sxA, syA, midX, midY);
          plotSeg(midX, midY, sxB, syB);
        }
      }
    }

    // 2. Discrete Footstep, Dust Puff & Aura Trail Particles
    for (const p of this.particles) {
      const sx = Math.round(p.x - camX);
      const sy = Math.round(p.y - camY);
      if (sx < -16 || sy < -16 || sx > viewW + 16 || sy > viewH + 16) continue;
      const life = Math.max(0, 1 - p.age / p.maxAge);

      if (p.kind === "footprint") {
        if (p.variant === 1) {
          // Crisp 2-pixel biome-tinted sprint dust puff
          ctx.globalAlpha = life * 0.78;
          ctx.fillStyle = life > 0.65 ? (p.secondaryColor ?? "#ffffff") : p.color;
          ctx.fillRect(sx - 1, sy - 1, life > 0.4 ? 2 : 1, life > 0.4 ? 2 : 1);
          ctx.fillStyle = p.color;
          ctx.fillRect(sx + 1, sy, 1, 1);
        } else {
          ctx.globalAlpha = life * 0.9;
          ctx.fillStyle = life > 0.55 ? (p.secondaryColor ?? "#ffe066") : p.color;
          ctx.fillRect(sx - 1, sy - 1, 3, 2);
          ctx.fillStyle = "#3b0d00";
          ctx.fillRect(sx - 2, sy, 1, 1);
          ctx.fillRect(sx + 2, sy, 1, 1);
        }
      } else if (p.kind === "mirage") {
        ctx.globalAlpha = life * 0.52;
        ctx.fillStyle = life > 0.5 ? p.color : (p.secondaryColor ?? p.color);
        // Crisp 16-bit silhouette echo (head + shoulders/cape + boots)
        ctx.fillRect(sx - 3, sy - 16, 6, 5);
        ctx.fillRect(sx - 4, sy - 10, 8, 6);
        const stride = p.variant === 1 ? 2 : -2;
        ctx.fillRect(sx - 3 + stride, sy - 4, 2, 4);
        ctx.fillRect(sx + 1 - stride, sy - 4, 2, 4);
      } else if (p.kind === "note") {
        ctx.globalAlpha = life * 0.95;
        const bmp = p.variant === 0 ? PIXEL_NOTE_SINGLE : PIXEL_NOTE_DOUBLE;
        ctx.fillStyle = "#090612";
        for (let r = 0; r < bmp.length; r++) {
          for (let c = 0; c < bmp[r].length; c++) {
            if (bmp[r][c] === "1") ctx.fillRect(sx + c - 1, sy + r - 3, 2, 2);
          }
        }
        ctx.fillStyle = p.color;
        for (let r = 0; r < bmp.length; r++) {
          for (let c = 0; c < bmp[r].length; c++) {
            if (bmp[r][c] === "1") ctx.fillRect(sx + c - 1, sy + r - 3, 1, 1);
          }
        }
      } else if (p.kind === "petal") {
        ctx.globalAlpha = life * 0.92;
        ctx.fillStyle = p.color;
        ctx.fillRect(sx - 1, sy - 1, 3, 2);
        ctx.fillStyle = p.secondaryColor ?? "#ff5c9e";
        ctx.fillRect(sx, sy, 1, 1);
      } else if (p.kind === "butterfly") {
        ctx.globalAlpha = life * 0.92;
        const wingOpen = Math.floor((time + p.variant) * 14) % 2 === 0;
        ctx.fillStyle = p.color;
        if (wingOpen) {
          ctx.fillRect(sx - 3, sy - 2, 2, 3);
          ctx.fillRect(sx + 2, sy - 2, 2, 3);
        } else {
          ctx.fillRect(sx - 1, sy - 2, 1, 3);
          ctx.fillRect(sx + 1, sy - 2, 1, 3);
        }
        ctx.fillStyle = p.secondaryColor ?? "#ffffff";
        ctx.fillRect(sx, sy - 1, 1, 2);
      } else {
        // 4-point pixel sparkle
        ctx.globalAlpha = life * 0.95;
        ctx.fillStyle = p.color;
        if (life > 0.5 && p.variant === 0) {
          ctx.fillRect(sx - 1, sy, 3, 1);
          ctx.fillRect(sx, sy - 1, 1, 3);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(sx, sy, 1, 1);
        } else {
          ctx.fillRect(sx, sy, 2, 2);
        }
      }
    }

    ctx.restore();
  }

  drawHonorBursts(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number
  ): void {
    if (!ctx || this.bursts.length === 0) return;
    ctx.save();
    for (const b of this.bursts) {
      const sx = Math.round(b.x - camX);
      const sy = Math.round(b.y - camY - 12);
      if (sx < -40 || sy < -40 || sx > viewW + 40 || sy > viewH + 40) continue;

      const t = b.age / b.maxAge;
      const alpha = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);
      ctx.globalAlpha = alpha;

      if (b.fxId === "crest_solar_sword") {
        const pillarW = Math.max(2, Math.round((1 - t) * 10));
        ctx.fillStyle = "rgba(255, 92, 119, 0.45)";
        ctx.fillRect(sx - pillarW, sy - 44, pillarW * 2, 52);
        ctx.fillStyle = "#ffe066";
        ctx.fillRect(sx - 1, sy - 46, 2, 50);
        ctx.fillRect(sx - 6, sy - 28, 12, 2);
      } else if (b.fxId === "crest_guardian_halo") {
        const rad = Math.round(8 + t * 18);
        const segs = 20;
        ctx.fillStyle = "#ffe066";
        for (let i = 0; i < segs; i++) {
          const ang = (i / segs) * Math.PI * 2;
          ctx.fillRect(Math.round(sx + Math.cos(ang) * rad), Math.round(sy - 6 + Math.sin(ang) * rad), 2, 2);
        }
        ctx.fillStyle = "#7cf5ff";
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 + t * 4;
          ctx.fillRect(
            Math.round(sx + Math.cos(ang) * rad) - 1,
            Math.round(sy - 6 + Math.sin(ang) * rad) - 1,
            2,
            2
          );
        }
      } else {
        // Prismatic firework rays
        const rad = 6 + t * 24;
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2 + t * 1.6;
          const px = Math.round(sx + Math.cos(ang) * rad);
          const py = Math.round(sy - 8 + Math.sin(ang) * rad);
          ctx.fillStyle = RAINBOW_HEX[i % RAINBOW_HEX.length];
          ctx.fillRect(px - 1, py - 1, 3, 3);
        }
      }

      if (b.label) {
        ctx.font = 'bold 8px "Pixelify Sans", "Be Vietnam Pro", monospace';
        const tw = Math.ceil(ctx.measureText(b.label).width);
        const lx = Math.max(2, Math.min(viewW - tw - 2, Math.round(sx - tw / 2)));
        const ly = Math.max(4, Math.round(sy - 26 - t * 10));
        drawOutlinedPixelText(ctx, b.label, lx, ly, "#ffe066");
      }
    }
    ctx.restore();
  }
}
