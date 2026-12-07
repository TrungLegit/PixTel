/**
 * PIXTEL — Shared 16-Bit Pixel UI Primitives & Crisp SVG Sprite Icons
 * Provides consistent mechanical keycaps, crisp 12x12 pixel icons, and safe
 * Vietnamese text utilities across all redesigned UI/HUD surfaces.
 */

export type PixelIconName =
  | "coin"
  | "bag"
  | "map"
  | "quest"
  | "mail"
  | "gacha"
  | "coop"
  | "guide"
  | "eye"
  | "fullscreen"
  | "touch"
  | "save"
  | "sfx"
  | "mute"
  | "pause"
  | "sword"
  | "shield"
  | "boots"
  | "heart"
  | "spark"
  | "lock"
  | "skull"
  | "anvil"
  | "compass"
  | "book"
  | "film"
  | "trophy"
  | "wiki"
  | "attendance"
  | "event"
  | "pencil"
  | "hammer"
  | "dice"
  | "flame"
  | "potion"
  | "hand"
  | "target"
  | "reload"
  | "mic"
  | "mic_off"
  | "crystal"
  | "profile"
  | "arrow_right"
  | "check";

const PIXEL_ICON_RECTS: Record<PixelIconName, string> = {
  coin:
    `<rect x="3" y="1" width="6" height="10" fill="#a86812"/>` +
    `<rect x="2" y="2" width="8" height="8" fill="#ffe066"/>` +
    `<rect x="3" y="2" width="3" height="2" fill="#fff7b8"/>` +
    `<rect x="5" y="4" width="2" height="4" fill="#c77d16"/>` +
    `<rect x="4" y="9" width="4" height="1" fill="#824d0b"/>`,
  bag:
    `<rect x="4" y="1" width="4" height="2" fill="#c78b3a"/>` +
    `<rect x="3" y="3" width="6" height="2" fill="#8a5520"/>` +
    `<rect x="2" y="4" width="8" height="7" fill="#a86a2c"/>` +
    `<rect x="3" y="5" width="6" height="2" fill="#d99a4e"/>` +
    `<rect x="5" y="6" width="2" height="2" fill="#ffe066"/>`,
  map:
    `<rect x="1" y="2" width="3" height="8" fill="#d4be86"/>` +
    `<rect x="4" y="1" width="4" height="9" fill="#f0dfb0"/>` +
    `<rect x="8" y="2" width="3" height="8" fill="#bfa770"/>` +
    `<rect x="5" y="4" width="2" height="2" fill="#ff3b5c"/>` +
    `<rect x="2" y="5" width="2" height="3" fill="#44aa66"/>` +
    `<rect x="8" y="6" width="2" height="2" fill="#38b6ff"/>`,
  quest:
    `<rect x="2" y="1" width="8" height="10" fill="#e6cfa0"/>` +
    `<rect x="2" y="1" width="2" height="10" fill="#b38849"/>` +
    `<rect x="5" y="3" width="4" height="1" fill="#4e3722"/>` +
    `<rect x="5" y="5" width="4" height="1" fill="#4e3722"/>` +
    `<rect x="5" y="7" width="3" height="1" fill="#4e3722"/>` +
    `<rect x="8" y="8" width="2" height="2" fill="#ff3b5c"/>`,
  mail:
    `<rect x="1" y="2" width="10" height="8" fill="#4be8ff"/>` +
    `<rect x="2" y="3" width="8" height="6" fill="#e9f5ff"/>` +
    `<rect x="2" y="3" width="2" height="2" fill="#9bcbe6"/>` +
    `<rect x="8" y="3" width="2" height="2" fill="#9bcbe6"/>` +
    `<rect x="4" y="5" width="4" height="2" fill="#ff476a"/>`,
  gacha:
    `<rect x="2" y="2" width="8" height="3" fill="#b567f2"/>` +
    `<rect x="1" y="5" width="10" height="6" fill="#6f36b5"/>` +
    `<rect x="1" y="4" width="10" height="2" fill="#ffe066"/>` +
    `<rect x="5" y="5" width="2" height="3" fill="#fff7b8"/>`,
  coop:
    `<rect x="2" y="2" width="3" height="3" fill="#5ef2ff"/>` +
    `<rect x="1" y="6" width="5" height="4" fill="#2c99b8"/>` +
    `<rect x="7" y="2" width="3" height="3" fill="#44ee88"/>` +
    `<rect x="6" y="6" width="5" height="4" fill="#248f56"/>`,
  guide:
    `<rect x="2" y="1" width="8" height="10" fill="#ffe066"/>` +
    `<rect x="3" y="2" width="6" height="8" fill="#293159"/>` +
    `<rect x="5" y="3" width="2" height="4" fill="#ffe066"/>` +
    `<rect x="5" y="8" width="2" height="1" fill="#ffe066"/>`,
  eye:
    `<rect x="2" y="4" width="8" height="4" fill="#dce8ff"/>` +
    `<rect x="1" y="5" width="10" height="2" fill="#dce8ff"/>` +
    `<rect x="4" y="4" width="4" height="4" fill="#38b6ff"/>` +
    `<rect x="5" y="5" width="2" height="2" fill="#080a16"/>`,
  fullscreen:
    `<rect x="1" y="1" width="4" height="2" fill="#9fc4ff"/>` +
    `<rect x="1" y="1" width="2" height="4" fill="#9fc4ff"/>` +
    `<rect x="7" y="1" width="4" height="2" fill="#9fc4ff"/>` +
    `<rect x="9" y="1" width="2" height="4" fill="#9fc4ff"/>` +
    `<rect x="1" y="9" width="4" height="2" fill="#9fc4ff"/>` +
    `<rect x="1" y="7" width="2" height="4" fill="#9fc4ff"/>` +
    `<rect x="7" y="9" width="4" height="2" fill="#9fc4ff"/>` +
    `<rect x="9" y="7" width="2" height="4" fill="#9fc4ff"/>`,
  touch:
    `<rect x="3" y="1" width="6" height="10" fill="#7080ad"/>` +
    `<rect x="4" y="2" width="4" height="7" fill="#38e8ff"/>` +
    `<rect x="5" y="9" width="2" height="1" fill="#edf2ff"/>`,
  save:
    `<rect x="1" y="1" width="10" height="10" fill="#3b78b8"/>` +
    `<rect x="3" y="1" width="6" height="4" fill="#dce6ff"/>` +
    `<rect x="6" y="2" width="2" height="2" fill="#233054"/>` +
    `<rect x="3" y="6" width="6" height="4" fill="#e8efff"/>`,
  sfx:
    `<rect x="2" y="4" width="3" height="4" fill="#9fb5eb"/>` +
    `<rect x="5" y="2" width="2" height="8" fill="#dce8ff"/>` +
    `<rect x="8" y="4" width="1" height="4" fill="#44ee88"/>` +
    `<rect x="10" y="3" width="1" height="6" fill="#44ee88"/>`,
  mute:
    `<rect x="2" y="4" width="3" height="4" fill="#8b92ab"/>` +
    `<rect x="5" y="2" width="2" height="8" fill="#8b92ab"/>` +
    `<rect x="8" y="4" width="3" height="1" fill="#ff3b5c"/>` +
    `<rect x="9" y="5" width="1" height="2" fill="#ff3b5c"/>` +
    `<rect x="8" y="7" width="3" height="1" fill="#ff3b5c"/>`,
  pause:
    `<rect x="3" y="2" width="2" height="8" fill="#dce8ff"/>` +
    `<rect x="7" y="2" width="2" height="8" fill="#dce8ff"/>`,
  sword:
    `<rect x="8" y="1" width="3" height="3" fill="#aeeeff"/>` +
    `<rect x="6" y="3" width="3" height="3" fill="#5ef2ff"/>` +
    `<rect x="4" y="5" width="3" height="3" fill="#46a6d4"/>` +
    `<rect x="2" y="6" width="4" height="2" fill="#ffe066"/>` +
    `<rect x="2" y="8" width="2" height="3" fill="#8c5426"/>`,
  shield:
    `<rect x="2" y="1" width="8" height="6" fill="#5ef2ff"/>` +
    `<rect x="3" y="7" width="6" height="2" fill="#3299c2"/>` +
    `<rect x="5" y="9" width="2" height="2" fill="#236a8a"/>` +
    `<rect x="4" y="3" width="4" height="3" fill="#ffe066"/>`,
  boots:
    `<rect x="2" y="2" width="4" height="6" fill="#44ee88"/>` +
    `<rect x="2" y="7" width="8" height="3" fill="#269e5d"/>` +
    `<rect x="7" y="4" width="3" height="2" fill="#aef7d1"/>`,
  heart:
    `<rect x="2" y="2" width="3" height="3" fill="#ff476a"/>` +
    `<rect x="7" y="2" width="3" height="3" fill="#ff476a"/>` +
    `<rect x="1" y="3" width="10" height="4" fill="#e02f52"/>` +
    `<rect x="3" y="7" width="6" height="2" fill="#c7183b"/>` +
    `<rect x="5" y="9" width="2" height="2" fill="#9e122e"/>`,
  spark:
    `<rect x="5" y="1" width="2" height="10" fill="#ffe066"/>` +
    `<rect x="1" y="5" width="10" height="2" fill="#ffe066"/>` +
    `<rect x="4" y="4" width="4" height="4" fill="#ffffff"/>`,
  lock:
    `<rect x="4" y="1" width="4" height="4" fill="#8fa0cc"/>` +
    `<rect x="5" y="2" width="2" height="3" fill="#0d0c1c"/>` +
    `<rect x="2" y="5" width="8" height="6" fill="#d9a13b"/>` +
    `<rect x="5" y="7" width="2" height="2" fill="#2b1b08"/>`,
  skull:
    `<rect x="3" y="1" width="6" height="6" fill="#edf2ff"/>` +
    `<rect x="2" y="3" width="8" height="3" fill="#d4ddf0"/>` +
    `<rect x="3" y="4" width="2" height="2" fill="#ff3b5c"/>` +
    `<rect x="7" y="4" width="2" height="2" fill="#ff3b5c"/>` +
    `<rect x="4" y="8" width="4" height="2" fill="#9fb0d4"/>`,
  anvil:
    `<rect x="1" y="3" width="10" height="3" fill="#8fa2c9"/>` +
    `<rect x="3" y="6" width="6" height="2" fill="#59688a"/>` +
    `<rect x="2" y="8" width="8" height="3" fill="#3a4561"/>` +
    `<rect x="5" y="1" width="2" height="2" fill="#ff9933"/>`,
  compass:
    `<rect x="3" y="1" width="6" height="10" fill="#8f6d2c"/>` +
    `<rect x="2" y="3" width="8" height="6" fill="#151d38"/>` +
    `<rect x="6" y="3" width="2" height="3" fill="#ff476a"/>` +
    `<rect x="4" y="6" width="2" height="3" fill="#5ef2ff"/>`,
  book:
    `<rect x="2" y="1" width="8" height="10" fill="#4b6bc2"/>` +
    `<rect x="2" y="1" width="2" height="10" fill="#2b3e78"/>` +
    `<rect x="5" y="3" width="4" height="2" fill="#ffe066"/>` +
    `<rect x="5" y="6" width="4" height="3" fill="#dce6ff"/>`,
  film:
    `<rect x="1" y="2" width="10" height="8" fill="#8f54db"/>` +
    `<rect x="3" y="3" width="6" height="6" fill="#1a1230"/>` +
    `<rect x="5" y="4" width="3" height="4" fill="#ffe066"/>`,
  trophy:
    `<rect x="3" y="1" width="6" height="5" fill="#ffe066"/>` +
    `<rect x="2" y="2" width="8" height="2" fill="#d99f26"/>` +
    `<rect x="5" y="6" width="2" height="3" fill="#d99f26"/>` +
    `<rect x="3" y="9" width="6" height="2" fill="#8f6314"/>`,
  wiki:
    `<rect x="2" y="1" width="8" height="10" fill="#2f85ad"/>` +
    `<rect x="4" y="3" width="4" height="2" fill="#ffffff"/>` +
    `<rect x="6" y="5" width="2" height="2" fill="#ffffff"/>` +
    `<rect x="5" y="8" width="2" height="2" fill="#ffe066"/>`,
  attendance:
    `<rect x="2" y="2" width="8" height="9" fill="#2a945e"/>` +
    `<rect x="3" y="1" width="2" height="2" fill="#ffe066"/>` +
    `<rect x="7" y="1" width="2" height="2" fill="#ffe066"/>` +
    `<rect x="4" y="5" width="4" height="4" fill="#b4ffd4"/>`,
  event:
    `<rect x="5" y="1" width="2" height="2" fill="#ff66c4"/>` +
    `<rect x="3" y="3" width="6" height="6" fill="#d6389c"/>` +
    `<rect x="1" y="5" width="10" height="2" fill="#ff9ee0"/>` +
    `<rect x="5" y="9" width="2" height="2" fill="#ffe066"/>`,
  pencil:
    `<rect x="8" y="1" width="3" height="3" fill="#ff8f9c"/>` +
    `<rect x="6" y="3" width="3" height="3" fill="#ffe066"/>` +
    `<rect x="4" y="5" width="3" height="3" fill="#f5b82e"/>` +
    `<rect x="2" y="7" width="3" height="3" fill="#f7dca1"/>` +
    `<rect x="1" y="9" width="2" height="2" fill="#2a2433"/>`,
  hammer:
    `<rect x="2" y="1" width="8" height="4" fill="#b8c9eb"/>` +
    `<rect x="2" y="1" width="8" height="1" fill="#edf4ff"/>` +
    `<rect x="5" y="5" width="2" height="6" fill="#a8682c"/>` +
    `<rect x="4" y="9" width="4" height="2" fill="#6b3e18"/>`,
  dice:
    `<rect x="1" y="1" width="10" height="10" fill="#d6e2ff"/>` +
    `<rect x="2" y="2" width="8" height="8" fill="#ffffff"/>` +
    `<rect x="3" y="3" width="2" height="2" fill="#7a32d9"/>` +
    `<rect x="7" y="3" width="2" height="2" fill="#7a32d9"/>` +
    `<rect x="5" y="5" width="2" height="2" fill="#ff3b82"/>` +
    `<rect x="3" y="7" width="2" height="2" fill="#7a32d9"/>` +
    `<rect x="7" y="7" width="2" height="2" fill="#7a32d9"/>`,
  flame:
    `<rect x="5" y="1" width="2" height="2" fill="#ff6622"/>` +
    `<rect x="3" y="3" width="6" height="4" fill="#ff4422"/>` +
    `<rect x="2" y="6" width="8" height="4" fill="#e6281c"/>` +
    `<rect x="4" y="5" width="4" height="5" fill="#ffaa22"/>` +
    `<rect x="5" y="7" width="2" height="3" fill="#fff288"/>`,
  potion:
    `<rect x="4" y="1" width="4" height="2" fill="#d9a15b"/>` +
    `<rect x="5" y="3" width="2" height="2" fill="#9bcbe6"/>` +
    `<rect x="3" y="5" width="6" height="6" fill="#ff3b5c"/>` +
    `<rect x="2" y="6" width="8" height="4" fill="#e02248"/>` +
    `<rect x="4" y="6" width="2" height="2" fill="#ffb8c8"/>`,
  hand:
    `<rect x="3" y="2" width="6" height="6" fill="#ffd9a6"/>` +
    `<rect x="2" y="5" width="2" height="3" fill="#f0b673"/>` +
    `<rect x="4" y="1" width="1" height="3" fill="#ffe8c4"/>` +
    `<rect x="6" y="1" width="1" height="3" fill="#ffe8c4"/>` +
    `<rect x="8" y="2" width="1" height="3" fill="#ffe8c4"/>` +
    `<rect x="4" y="8" width="4" height="3" fill="#d49553"/>`,
  target:
    `<rect x="4" y="1" width="4" height="2" fill="#5ef2ff"/>` +
    `<rect x="4" y="9" width="4" height="2" fill="#5ef2ff"/>` +
    `<rect x="1" y="4" width="2" height="4" fill="#5ef2ff"/>` +
    `<rect x="9" y="4" width="2" height="4" fill="#5ef2ff"/>` +
    `<rect x="5" y="5" width="2" height="2" fill="#ffe066"/>`,
  reload:
    `<rect x="3" y="2" width="6" height="2" fill="#ffe066"/>` +
    `<rect x="8" y="1" width="2" height="4" fill="#ffe066"/>` +
    `<rect x="2" y="4" width="2" height="4" fill="#5ef2ff"/>` +
    `<rect x="3" y="8" width="6" height="2" fill="#5ef2ff"/>` +
    `<rect x="8" y="6" width="2" height="3" fill="#5ef2ff"/>`,
  mic:
    `<rect x="4" y="1" width="4" height="6" fill="#5ef2ff"/>` +
    `<rect x="5" y="2" width="2" height="3" fill="#ffffff"/>` +
    `<rect x="3" y="6" width="6" height="2" fill="#8fa0cc"/>` +
    `<rect x="5" y="8" width="2" height="2" fill="#8fa0cc"/>` +
    `<rect x="3" y="10" width="6" height="1" fill="#8fa0cc"/>`,
  mic_off:
    `<rect x="4" y="1" width="4" height="6" fill="#6f7a99"/>` +
    `<rect x="3" y="6" width="6" height="2" fill="#58617a"/>` +
    `<rect x="5" y="8" width="2" height="2" fill="#58617a"/>` +
    `<rect x="2" y="2" width="2" height="2" fill="#ff3b5c"/>` +
    `<rect x="5" y="5" width="2" height="2" fill="#ff3b5c"/>` +
    `<rect x="8" y="8" width="2" height="2" fill="#ff3b5c"/>`,
  crystal:
    `<rect x="5" y="1" width="2" height="2" fill="#b8fbff"/>` +
    `<rect x="3" y="3" width="6" height="6" fill="#5ef2ff"/>` +
    `<rect x="4" y="4" width="2" height="3" fill="#ffffff"/>` +
    `<rect x="5" y="9" width="2" height="2" fill="#2894c8"/>`,
  profile:
    `<rect x="4" y="1" width="4" height="4" fill="#ffe066"/>` +
    `<rect x="5" y="2" width="2" height="2" fill="#fff7c4"/>` +
    `<rect x="2" y="6" width="8" height="5" fill="#d99f26"/>` +
    `<rect x="3" y="7" width="6" height="3" fill="#ffd166"/>`,
  arrow_right:
    `<rect x="1" y="5" width="7" height="2" fill="#44ee88"/>` +
    `<rect x="6" y="3" width="2" height="6" fill="#44ee88"/>` +
    `<rect x="8" y="4" width="2" height="4" fill="#b8ffd8"/>` +
    `<rect x="10" y="5" width="1" height="2" fill="#ffffff"/>`,
  check:
    `<rect x="2" y="6" width="2" height="2" fill="#44ee88"/>` +
    `<rect x="4" y="8" width="2" height="2" fill="#44ee88"/>` +
    `<rect x="6" y="6" width="2" height="2" fill="#44ee88"/>` +
    `<rect x="8" y="4" width="2" height="2" fill="#b8ffd8"/>` +
    `<rect x="9" y="2" width="2" height="2" fill="#ffffff"/>`,
};

export function renderPixelIcon(
  name: PixelIconName,
  size = 14,
  extraClass = ""
): string {
  const rects = PIXEL_ICON_RECTS[name] ?? PIXEL_ICON_RECTS.spark;
  const sizeCls = size <= 12 ? "px-ico px-ico-12" : size >= 16 ? "px-ico px-ico-16" : "px-ico";
  return `<svg class="${sizeCls}${extraClass ? " " + extraClass : ""}" viewBox="0 0 12 12" width="${size}" height="${size}" aria-hidden="true" shape-rendering="crispEdges">${rects}</svg>`;
}

export function renderKeycap(label: string, extraClass = ""): string {
  return `<kbd class="pixel-keycap${extraClass ? " " + extraClass : ""}">${escapeHtml(label)}</kbd>`;
}

export function escapeHtml(raw: string): string {
  return String(raw)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Splits overly long Boss title safely by Unicode codepoints so Vietnamese diacritics
 * stay clean and never trigger top/side bar overflow.
 */
export function compactBossTitle(name: string, maxChars = 30): {
  text: string;
  compact: boolean;
} {
  const clean = String(name || "BOSS").trim();
  const chars = Array.from(clean);
  if (chars.length <= maxChars) {
    return { text: clean, compact: chars.length > 22 };
  }
  return {
    text: chars.slice(0, maxChars - 1).join("").trimEnd() + "…",
    compact: true,
  };
}

export function renderPixelProgressBar(
  current: number,
  total: number,
  accentColor = "#44ee88"
): string {
  const safeTotal = Math.max(1, total);
  let cells = "";
  for (let i = 0; i < safeTotal; i++) {
    const filled = i < current;
    cells += `<span style="display:inline-block;flex:1;height:6px;background:${
      filled ? accentColor : "#121327"
    };border:1px solid ${filled ? "#090a14" : "#343b61"}"></span>`;
  }
  return `<div style="display:flex;gap:2px;width:100%" aria-hidden="true">${cells}</div>`;
}
