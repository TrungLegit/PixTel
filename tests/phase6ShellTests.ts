import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildWikiHash,
  getWikiSidebarMeta,
  isValidWikiSection,
  parseWikiHash,
  WIKI_SIDEBAR_ITEMS,
} from "../src/wiki/wikiRouter";
import {
  buildWikiSearchIndex,
  normalizeSearchText,
  searchWikiEntries,
  WIKI_SPOILER_STORAGE_KEY,
} from "../src/wiki/wikiSearch";
import { ensureWikiStyles, WIKI_STYLE_ELEMENT_ID } from "../src/wiki/wikiStyles";
import {
  createWikiApp,
  escapeWikiHtml,
  loadSpoilerPreference,
  saveSpoilerPreference,
} from "../src/wiki/wikiApp";
import type { WikiCatalogData, WikiGuideDoc } from "../src/wiki/wikiTypes";

// =============================================================================
// Lightweight Headless Mock DOM (Zero external dependencies, runs under `tsx`)
// =============================================================================

class MockClassList {
  private readonly tokens = new Set<string>();
  constructor(private readonly el: MockElement) {}

  syncFromAttr(raw: string): void {
    this.tokens.clear();
    for (const part of raw.split(/\s+/)) {
      if (part) this.tokens.add(part);
    }
  }

  private writeBack(): void {
    const val = Array.from(this.tokens).join(" ");
    if (val) this.el._attrs.set("class", val);
    else this.el._attrs.delete("class");
  }

  add(...cls: string[]): void {
    for (const c of cls) if (c) this.tokens.add(c);
    this.writeBack();
  }

  remove(...cls: string[]): void {
    for (const c of cls) this.tokens.delete(c);
    this.writeBack();
  }

  toggle(cls: string, force?: boolean): boolean {
    const has = this.tokens.has(cls);
    const next = force !== undefined ? force : !has;
    if (next) this.tokens.add(cls);
    else this.tokens.delete(cls);
    this.writeBack();
    return next;
  }

  contains(cls: string): boolean {
    return this.tokens.has(cls);
  }
}

class MockEvent {
  defaultPrevented = false;
  cancelBubble = false;
  target: MockElement | null = null;
  currentTarget: MockElement | null = null;
  key = "";
  ctrlKey = false;
  metaKey = false;
  altKey = false;

  constructor(public readonly type: string, init: Partial<MockEvent> = {}) {
    Object.assign(this, init);
  }

  preventDefault(): void {
    this.defaultPrevented = true;
  }

  stopPropagation(): void {
    this.cancelBubble = true;
  }
}

const VOID_TAGS = new Set(["input", "meta", "link", "br", "hr", "img"]);

function decodeBasicEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function parseAttributes(attrStr: string): [string, string][] {
  const out: [string, string][] = [];
  const re = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(attrStr)) !== null) {
    const name = match[1];
    const val = match[2] ?? match[3] ?? match[4] ?? "";
    out.push([name, decodeBasicEntities(val)]);
  }
  return out;
}

function serializeElement(el: MockElement): string {
  const tag = el.tagName.toLowerCase();
  const attrs = Array.from(el._attrs.entries())
    .map(([k, v]) => ` ${k}="${escapeWikiHtml(v)}"`)
    .join("");
  if (VOID_TAGS.has(tag)) {
    return `<${tag}${attrs} />`;
  }
  const inner =
    el._children.length > 0
      ? el._children.map(serializeElement).join("")
      : tag === "style" || tag === "script"
        ? el._text
        : el._text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<${tag}${attrs}>${inner}</${tag}>`;
}

function matchesSingleSelector(el: MockElement, selector: string): boolean {
  const trimmed = selector.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("#")) return el.id === trimmed.slice(1);
  if (trimmed.startsWith(".")) return el.classList.contains(trimmed.slice(1));
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    const body = trimmed.slice(1, -1);
    const eq = body.indexOf("=");
    if (eq === -1) return el._attrs.has(body.trim());
    const attrName = body.slice(0, eq).trim();
    const expected = body.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    return el._attrs.get(attrName) === expected;
  }
  return el.tagName.toLowerCase() === trimmed.toLowerCase();
}

class MockElement {
  readonly tagName: string;
  readonly _attrs = new Map<string, string>();
  readonly _children: MockElement[] = [];
  readonly classList: MockClassList;
  parentElement: MockElement | null = null;
  _text = "";
  value = "";
  private readonly listeners = new Map<string, ((ev: MockEvent) => void)[]>();

  constructor(tagName: string, private readonly ownerDoc: MockDocument) {
    this.tagName = tagName.toUpperCase();
    this.classList = new MockClassList(this);
  }

  get id(): string {
    return this._attrs.get("id") ?? "";
  }
  set id(v: string) {
    this._attrs.set("id", v);
  }

  get textContent(): string {
    if (this._children.length === 0) return this._text;
    return this._children.map((c) => c.textContent).join("");
  }
  set textContent(v: string) {
    this._children.length = 0;
    this._text = String(v ?? "");
  }

  get innerHTML(): string {
    if (this._children.length === 0) return this._text;
    return this._children.map(serializeElement).join("");
  }
  set innerHTML(html: string) {
    this._children.length = 0;
    this._text = "";
    const parsed = parseHtmlIntoChildren(String(html ?? ""), this, this.ownerDoc);
    this._children.push(...parsed.children);
    if (parsed.children.length === 0) this._text = parsed.text;
  }

  setAttribute(name: string, value: string): void {
    const str = String(value);
    this._attrs.set(name, str);
    if (name === "class") this.classList.syncFromAttr(str);
    if (name === "value") this.value = str;
  }

  getAttribute(name: string): string | null {
    return this._attrs.has(name) ? this._attrs.get(name)! : null;
  }

  appendChild(child: MockElement): MockElement {
    child.parentElement = this;
    this._children.push(child);
    return child;
  }

  contains(other: MockElement | null): boolean {
    let cur: MockElement | null = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  closest(selector: string): MockElement | null {
    let cur: MockElement | null = this;
    while (cur) {
      if (matchesSingleSelector(cur, selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelector(selector: string): MockElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  querySelectorAll(selector: string): MockElement[] {
    const out: MockElement[] = [];
    const visit = (node: MockElement) => {
      for (const child of node._children) {
        if (matchesSingleSelector(child, selector)) out.push(child);
        visit(child);
      }
    };
    visit(this);
    return out;
  }

  addEventListener(type: string, fn: (ev: MockEvent) => void): void {
    const arr = this.listeners.get(type) ?? [];
    arr.push(fn);
    this.listeners.set(type, arr);
  }

  removeEventListener(type: string, fn: (ev: MockEvent) => void): void {
    const arr = this.listeners.get(type);
    if (!arr) return;
    const idx = arr.indexOf(fn);
    if (idx >= 0) arr.splice(idx, 1);
  }

  dispatchEvent(ev: MockEvent): void {
    if (!ev.target) ev.target = this;
    let cur: MockElement | null = this;
    while (cur && !ev.cancelBubble) {
      ev.currentTarget = cur;
      for (const fn of [...(cur.listeners.get(ev.type) ?? [])]) {
        fn(ev);
      }
      cur = cur.parentElement;
    }
  }

  click(): void {
    this.dispatchEvent(new MockEvent("click", { target: this }));
  }

  focus(): void {
    this.ownerDoc.activeElement = this;
  }

  select(): void {
    // no-op in mock DOM
  }
}

function parseHtmlIntoChildren(
  html: string,
  parent: MockElement,
  doc: MockDocument
): { children: MockElement[]; text: string } {
  const children: MockElement[] = [];
  const stack: MockElement[] = [parent];
  let topText = "";

  const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z][a-zA-Z0-9-]*)\s*>|<([a-zA-Z][a-zA-Z0-9-]*)([^>]*?)(\/?)>|([^<]+)/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(html)) !== null) {
    const [, closeTag, openTag, rawAttrs, selfClosing, textChunk] = match;
    if (closeTag) {
      if (stack.length > 1) stack.pop();
    } else if (openTag) {
      const el = doc.createElement(openTag);
      for (const [k, v] of parseAttributes(rawAttrs ?? "")) {
        el.setAttribute(k, v);
      }
      const curParent = stack[stack.length - 1];
      el.parentElement = curParent;
      if (curParent === parent) children.push(el);
      else curParent._children.push(el);

      if (!selfClosing && !VOID_TAGS.has(openTag.toLowerCase())) {
        stack.push(el);
      }
    } else if (textChunk) {
      const decoded = decodeBasicEntities(textChunk);
      const curParent = stack[stack.length - 1];
      if (curParent === parent) {
        topText += decoded;
      } else {
        curParent._text += decoded;
      }
    }
  }

  return { children, text: topText };
}

class MockDocument {
  title = "";
  readyState = "complete";
  head: MockElement;
  body: MockElement;
  documentElement: MockElement;
  activeElement: MockElement | null = null;
  private readonly listeners = new Map<string, ((ev: MockEvent) => void)[]>();

  constructor() {
    this.documentElement = new MockElement("html", this);
    this.head = new MockElement("head", this);
    this.body = new MockElement("body", this);
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
  }

  createElement(tag: string): MockElement {
    return new MockElement(tag, this);
  }

  getElementById(id: string): MockElement | null {
    const walk = (node: MockElement): MockElement | null => {
      if (node.id === id) return node;
      for (const child of node._children) {
        const hit = walk(child);
        if (hit) return hit;
      }
      return null;
    };
    return walk(this.documentElement);
  }

  querySelector(selector: string): MockElement | null {
    return this.documentElement.querySelector(selector);
  }

  querySelectorAll(selector: string): MockElement[] {
    return this.documentElement.querySelectorAll(selector);
  }

  addEventListener(type: string, fn: (ev: MockEvent) => void): void {
    const arr = this.listeners.get(type) ?? [];
    arr.push(fn);
    this.listeners.set(type, arr);
  }

  removeEventListener(type: string, fn: (ev: MockEvent) => void): void {
    const arr = this.listeners.get(type);
    if (!arr) return;
    const idx = arr.indexOf(fn);
    if (idx >= 0) arr.splice(idx, 1);
  }

  dispatchEvent(ev: MockEvent): void {
    for (const fn of [...(this.listeners.get(ev.type) ?? [])]) {
      fn(ev);
    }
  }
}

class MockStorage implements Pick<Storage, "getItem" | "setItem"> {
  private readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

export function createMockDomEnv(initialHash = "#home") {
  const doc = new MockDocument();
  const root = doc.createElement("div");
  root.id = "wiki-app";
  doc.body.appendChild(root);

  const storage = new MockStorage();
  const winListeners = new Map<string, ((ev: MockEvent) => void)[]>();
  const win = {
    location: { hash: initialHash },
    localStorage: storage,
    addEventListener(type: string, fn: (ev: MockEvent) => void) {
      const arr = winListeners.get(type) ?? [];
      arr.push(fn);
      winListeners.set(type, arr);
    },
    removeEventListener(type: string, fn: (ev: MockEvent) => void) {
      const arr = winListeners.get(type);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatchHashChange(newHash: string) {
      this.location.hash = newHash;
      const ev = new MockEvent("hashchange");
      for (const fn of [...(winListeners.get("hashchange") ?? [])]) {
        fn(ev);
      }
    },
  };

  return {
    doc: doc as unknown as Document,
    mockDoc: doc,
    win: win as unknown as Window,
    mockWin: win,
    root: root as unknown as HTMLElement,
    mockRoot: root,
    storage,
  };
}

// =============================================================================
// Sample Fixture Catalog & Guides
// =============================================================================

function createSampleCatalog(): WikiCatalogData {
  return {
    version: 1,
    items: [
      {
        id: "wpn_starter",
        name: "Kiếm Thép Sơ Khai",
        category: "equipment",
        rarity: "common",
        tier: 1,
        slot: "weapon",
        requiredClass: "prism_knight",
        desc: "Vũ khí khởi đầu cho Vệ Binh Lăng Kính.",
        baseStats: { atk: 12, def: 2 },
      },
      {
        id: "hid_craft_prism_blade",
        name: "Kiếm Thất Sắc Nguyên Thủy",
        category: "equipment",
        rarity: "legendary",
        tier: 5,
        slot: "weapon",
        requiredClass: "prism_knight",
        isHidden: true,
        hiddenHint: "Giải mã từ Ngôi Sao Khởi Nguyên sau khi hạ The Eraser.",
        desc: "[Cổ Vật Ẩn] Thanh thánh kiếm bảy sắc.",
        baseStats: { atk: 54, critRate: 20 },
      },
      {
        id: "xss_item",
        name: "Đoản Kiếm <img src=x onerror=alert(1)>",
        category: "equipment",
        rarity: "rare",
        desc: "Kiểm tra thoát chuỗi HTML <script>alert(2)</script>.",
      },
    ],
    enemies: [
      {
        id: "null_slime",
        name: "Slime Rêu",
        biome: "meadow",
        level: 1,
        maxHp: 74,
        atk: 14,
        def: 3,
        spd: 46,
      },
      {
        id: "boss_the_eraser",
        name: "THE ERASER — THỰC THỂ XÓA SẮC",
        biome: "ruins",
        level: 19,
        maxHp: 13500,
        atk: 148,
        def: 40,
        spd: 68,
        isBoss: true,
        isWorldBoss: true,
        weaknessHint: "Dùng Sắc Độ & Lăng Kính phá 4 trụ cộng hưởng.",
      },
    ],
    maps: [
      {
        id: "town",
        name: "THỊ TRẤN KHỞI NGUYÊN",
        subtitle: "Khu An Toàn — Thành Trì Sắc Màu",
        biome: "town",
        minLevel: 0,
        recommendedLevel: 1,
        safeZone: true,
      },
      {
        id: "beach",
        name: "BÃI BIỂN LĂNG KÍNH",
        subtitle: "Vùng mở rộng ven biển",
        biome: "beach",
        minLevel: 4,
        recommendedLevel: 6,
        safeZone: false,
      },
    ],
    classes: [
      {
        id: "prism_knight",
        name: "PRISM KNIGHT",
        vnName: "Vệ Binh Lăng Kính",
        role: "Tank / Phản Đòn",
        weaponType: "Kiếm & Khiên",
      },
    ],
    weaponSkills: [
      {
        id: "ws_shield_bash",
        name: "Khiên Phản Đòn",
        element: "prism",
        cooldown: 5.0,
        shortDesc: "Giơ Khiên Lăng Kính 1s & phản tia ánh sáng",
      },
    ],
    elements: [
      {
        id: "fire",
        name: "Hỏa",
        shortLabel: "HỎA",
        color: "#ff5533",
        role: "Sát thương nổ / đốt",
      },
    ],
    reactions: [
      {
        key: "fire+ice",
        elements: ["fire", "ice"],
        vnName: "Sốc Nhiệt",
        enName: "Thermal Shatter",
        color: "#ff9944",
        atkMult: 1.85,
        summary: "Nổ tức thời 1.85× ATK, giảm 25% DEF mục tiêu.",
      },
    ],
    forge: {
      recipes: [
        {
          id: "rec_quartz_visor",
          resultDefId: "hlm_quartz_visor",
          resultName: "Mũ Kính Thạch Anh",
          goldCost: 95,
          materials: [{ defId: "mat_iron_ore", qty: 4 }],
          desc: "Đúc Mũ Kính Thạch Anh phẩm Lam.",
        },
        {
          id: "rec_wp_starfall_blade",
          resultDefId: "wp_starfall_blade",
          resultName: "Thánh Kiếm Sao Rơi",
          goldCost: 520,
          materials: [{ defId: "wp_vanguard_chipped", qty: 1 }],
          isHidden: true,
          isHiddenRecipe: true,
          desc: "Công thức ẩn từ Kiếm Sứt Mẻ Vệ Binh.",
        },
      ],
    },
    quests: [
      {
        id: "q_intro_slime",
        title: "Khởi Đầu Tay Không",
        chapter: "HỒI I · NGỌN ĐÈN CUỐI CÙNG",
        isMain: true,
        recommendedLevel: 1,
        summary: "Thanh tẩy 5 Slime Rêu ở Đồng Cỏ Xám.",
      },
      {
        id: "q_final_eraser",
        title: "Ánh Sáng Cho Aethel-16",
        chapter: "HỒI V · BẢN CÁO TRẠNG VÔ SẮC",
        isMain: true,
        recommendedLevel: 18,
        summary: "Đánh bại Thực Thể Xóa Sắc tại Thánh Địa.",
      },
    ],
    lore: {
      tablets: [
        {
          id: "lore_town_prism",
          chapter: "HỒI I · NGỌN ĐÈN CUỐI CÙNG",
          title: "Khúc Ca Của Lăng Kính Đầu Tiên",
          biome: "town",
          excerpt: "Khúc ca mở đầu tại quảng trường thị trấn.",
        },
        {
          id: "lore_ruins_vaelor",
          chapter: "HỒI V · BẢN CÁO TRẠNG VÔ SẮC",
          title: "Nhật Ký Cuối Cùng Của Kiến Trúc Sư Vaelor",
          biome: "ruins",
          excerpt: "Bí mật nguồn gốc The Eraser.",
        },
      ],
      trialShrines: [
        {
          id: "trial_meadow",
          title: "Bệ Thử Thách Gió Xám",
          biome: "meadow",
          mode: "survive",
          description: "Sống sót 35 giây không mất HP.",
        },
        {
          id: "trial_eraser_echo",
          title: "Tàn Ảnh Thực Thể Xóa Sắc",
          biome: "ruins",
          mode: "boss",
          description: "Đánh bại Boss hậu kỳ trong 60 giây.",
        },
      ],
    },
  };
}

const SAMPLE_GUIDES: WikiGuideDoc[] = [
  {
    slug: "first-7-days",
    title: "Lộ Trình 7 Ngày Đầu Cho Tân Thủ",
    summary: "Hướng dẫn Rương Tân Thủ, Thị Trấn, Quest Hồi I–II và Điểm danh UTC+7.",
    category: "Tân Thủ",
    tags: ["tan thu", "7 ngay", "quest"],
    html: "<p>Mở Rương Tân Thủ cạnh quảng trường Thị Trấn Khởi Nguyên.</p>",
  },
];

// =============================================================================
// Test Suites
// =============================================================================

function testHashRouter(): void {
  assert.equal(parseWikiHash("").normalizedHash, "#home");
  assert.equal(parseWikiHash("#").normalizedHash, "#home");
  assert.equal(parseWikiHash("#/").normalizedHash, "#home");
  assert.equal(parseWikiHash("#nonexistent_section").section, "home");

  // All 14 sidebar categories map cleanly
  assert.equal(WIKI_SIDEBAR_ITEMS.length, 14);
  const expectedLabels = [
    "Trang Chủ",
    "Vật Phẩm",
    "Quái & Boss",
    "Bản Đồ & Drop",
    "Class & Kỹ Năng",
    "Nguyên Tố & Phản Ứng",
    "Ma Trận Lò Rèn",
    "Nhiệm Vụ",
    "Bia Ký (Lore)",
    "Hướng Dẫn",
    "Gift Code",
    "Sự Kiện",
    "Bảng Xếp Hạng",
    "Changelog",
  ];
  assert.deepEqual(
    WIKI_SIDEBAR_ITEMS.map((item) => item.label),
    expectedLabels
  );

  for (const item of WIKI_SIDEBAR_ITEMS) {
    const parsed = parseWikiHash(item.hash);
    assert.equal(parsed.section, item.id);
    assert.equal(parsed.navCategory, item.id);
    assert.equal(parsed.normalizedHash, item.hash);
    assert.equal(getWikiSidebarMeta(item.id).label, item.label);
  }

  // Detail routes + plural alias normalization + query parsing
  const itemRoute = parseWikiHash("#item/wpn_starter");
  assert.equal(itemRoute.section, "item");
  assert.equal(itemRoute.navCategory, "items");
  assert.equal(itemRoute.id, "wpn_starter");
  assert.equal(itemRoute.normalizedHash, "#item/wpn_starter");

  const pluralAlias = parseWikiHash("items/wpn_starter/?rarity=common");
  assert.equal(pluralAlias.section, "item");
  assert.equal(pluralAlias.navCategory, "items");
  assert.equal(pluralAlias.id, "wpn_starter");
  assert.equal(pluralAlias.query.rarity, "common");
  assert.equal(pluralAlias.normalizedHash, "#item/wpn_starter?rarity=common");

  const enemyRoute = parseWikiHash("#enemy/boss_the_eraser");
  assert.equal(enemyRoute.section, "enemy");
  assert.equal(enemyRoute.navCategory, "enemies");
  assert.equal(enemyRoute.id, "boss_the_eraser");

  const mapRoute = parseWikiHash("#map/beach");
  assert.equal(mapRoute.section, "map");
  assert.equal(mapRoute.navCategory, "maps");
  assert.equal(mapRoute.id, "beach");

  const guideRoute = parseWikiHash("#guide/first-7-days");
  assert.equal(guideRoute.section, "guide");
  assert.equal(guideRoute.navCategory, "guides");
  assert.equal(guideRoute.slug, "first-7-days");

  // Missing detail ID falls back cleanly to category list
  const emptyDetail = parseWikiHash("#item");
  assert.equal(emptyDetail.section, "items");
  assert.equal(emptyDetail.normalizedHash, "#items");

  assert.equal(buildWikiHash("item", "wpn_starter"), "#item/wpn_starter");
  assert.equal(buildWikiHash("guide", "first-7-days"), "#guide/first-7-days");
  assert.equal(buildWikiHash("maps", { tier: "2" }), "#maps?tier=2");
  assert.equal(isValidWikiSection("leaderboard"), true);
  assert.equal(isValidWikiSection("invalid_nope"), false);
}

function testSearchAndSpoilerMasking(): void {
  assert.equal(normalizeSearchText("Kiếm Thất Sắc Nguyên Thủy"), "kiem that sac nguyen thuy");
  assert.equal(normalizeSearchText("ĐỒNG CỎ XÁM"), "dong co xam");

  const catalog = createSampleCatalog();
  const index = buildWikiSearchIndex(catalog, SAMPLE_GUIDES);
  assert.ok(index.length >= 13, "Expected search index to cover all catalog + guide entries");

  // Diacritic-folded search finds starter sword
  const starterHits = searchWikiEntries(index, "kiem thep", { showSpoilers: false });
  assert.equal(starterHits.length, 1);
  assert.equal(starterHits[0].entry.id, "wpn_starter");
  assert.equal(starterHits[0].masked, false);
  assert.equal(starterHits[0].displayTitle, "Kiếm Thép Sơ Khai");

  // Cross-category filtering
  const guideHits = searchWikiEntries(index, "tan thu", {
    category: "guides",
    showSpoilers: false,
  });
  assert.equal(guideHits.length, 1);
  assert.equal(guideHits[0].entry.route, "#guide/first-7-days");

  const reactionHits = searchWikiEntries(index, "soc nhiet", {
    category: "elements",
    showSpoilers: false,
  });
  assert.equal(reactionHits.length, 1);
  assert.equal(reactionHits[0].entry.kind, "reaction");

  // Spoiler masking when showSpoilers = false (default)
  const hiddenItemHit = searchWikiEntries(index, "hid_craft_prism_blade", {
    showSpoilers: false,
  });
  assert.equal(hiddenItemHit.length, 1);
  assert.equal(hiddenItemHit[0].masked, true);
  assert.ok(!hiddenItemHit[0].displayTitle.includes("Kiếm Thất Sắc Nguyên Thủy"));
  assert.ok(!hiddenItemHit[0].displaySubtitle.includes("Ngôi Sao Khởi Nguyên"));
  assert.ok(hiddenItemHit[0].displayTitle.includes("Spoiler Ẩn"));

  const eraserHit = searchWikiEntries(index, "boss_the_eraser", { showSpoilers: false });
  assert.equal(eraserHit.length, 1);
  assert.equal(eraserHit[0].masked, true);
  assert.ok(!eraserHit[0].displayTitle.includes("THE ERASER"));

  // Per-entry reveal unlocks only that entry in search
  const revealedOne = searchWikiEntries(index, "hid_craft_prism_blade", {
    showSpoilers: false,
    revealedIds: new Set(["item:hid_craft_prism_blade"]),
  });
  assert.equal(revealedOne[0].masked, false);
  assert.equal(revealedOne[0].displayTitle, "Kiếm Thất Sắc Nguyên Thủy");

  // Global showSpoilers = true unmasks all spoiler entries
  const unmaskedAll = searchWikiEntries(index, "boss_the_eraser", { showSpoilers: true });
  assert.equal(unmaskedAll[0].masked, false);
  assert.ok(unmaskedAll[0].displayTitle.includes("THE ERASER"));
}

async function testWikiHtmlAndStyles(): Promise<void> {
  const htmlPath = path.resolve(process.cwd(), "wiki", "index.html");
  assert.ok(fs.existsSync(htmlPath), "wiki/index.html must exist");
  const rawHtml = fs.readFileSync(htmlPath, "utf8");
  assert.ok(rawHtml.includes('lang="vi"'));
  assert.ok(rawHtml.includes("#0e1320"));
  assert.ok(rawHtml.includes("../icon.svg"));
  assert.ok(rawHtml.includes('id="wiki-app"'));
  assert.ok(rawHtml.includes("../src/wiki/wikiApp.ts"));

  const { doc, mockDoc } = createMockDomEnv();
  const s1 = ensureWikiStyles(doc);
  const s2 = ensureWikiStyles(doc);
  assert.equal(s1, s2);
  assert.equal(s1.id, WIKI_STYLE_ELEMENT_ID);
  assert.equal(mockDoc.head.querySelectorAll(`#${WIKI_STYLE_ELEMENT_ID}`).length, 1);
  assert.ok((s1.textContent ?? "").includes("--wiki-bg: #0e1320"));
  assert.ok((s1.textContent ?? "").includes("@media (max-width: 960px)"));
  assert.ok((s1.textContent ?? "").includes("min-height: 40px"));
}

async function testWikiShellDomAndInteractions(): Promise<void> {
  const { doc, mockDoc, win, mockWin, root, mockRoot, storage } = createMockDomEnv("#home");
  assert.equal(loadSpoilerPreference(storage), false, "Default Ẩn Spoiler must be ON (showSpoilers=false)");

  const seoCalls: { hash: string; title: string }[] = [];
  const app = createWikiApp(root, {
    catalog: createSampleCatalog(),
    guides: SAMPLE_GUIDES,
    doc,
    win,
    storage,
    apiBase: "",
    onRouteMeta: (route, title) => {
      seoCalls.push({ hash: route.normalizedHash, title });
    },
  });
  await app.render();

  // Verify sidebar links & ← Quay lại Game link
  const backLink = mockRoot.querySelector("#wiki-back-to-game");
  assert.ok(backLink);
  assert.equal(backLink.getAttribute("href"), "../");
  assert.ok(backLink.textContent.includes("Quay lại Game"));

  const navLinks = mockRoot.querySelectorAll(".wiki-nav-link");
  assert.equal(navLinks.length, 14);
  assert.equal(mockRoot.querySelector("#wiki-spoiler-toggle")?.textContent, "🛡 Ẩn Spoiler: BẬT");

  // Responsive mobile drawer toggle & backdrop close
  const shellEl = mockRoot.querySelector("#wiki-shell")!;
  const menuBtn = mockRoot.querySelector("#wiki-menu-toggle")!;
  const backdropEl = mockRoot.querySelector("#wiki-sidebar-backdrop")!;
  assert.equal(shellEl.classList.contains("nav-open"), false);
  menuBtn.click();
  assert.equal(shellEl.classList.contains("nav-open"), true);
  assert.equal(menuBtn.getAttribute("aria-expanded"), "true");
  backdropEl.click();
  assert.equal(shellEl.classList.contains("nav-open"), false);

  // Navigate to #items -> spoiler item masked, normal item shown, XSS escaped
  await app.navigate("#items");
  assert.equal(mockWin.location.hash, "#items");
  const contentEl = mockRoot.querySelector("#wiki-content")!;
  assert.ok(contentEl.innerHTML.includes("Kiếm Thép Sơ Khai"));
  assert.ok(!contentEl.innerHTML.includes("Kiếm Thất Sắc Nguyên Thủy"), "Hidden item title must stay masked");
  assert.ok(!contentEl.innerHTML.includes("<img src=x onerror"), "XSS markup must be escaped");
  assert.ok(contentEl.innerHTML.includes("&lt;img src=x onerror=alert(1)&gt;"));
  assert.equal(contentEl.querySelectorAll("img").length, 0);
  assert.equal(contentEl.querySelectorAll("script").length, 0);

  // Per-card click-to-reveal unlocks ONLY the clicked hidden item
  const revealBtn = mockRoot.querySelector('[data-reveal-spoiler="item:hid_craft_prism_blade"]');
  assert.ok(revealBtn, "Per-card reveal button should render on hidden item");
  revealBtn.click();
  await Promise.resolve();
  assert.ok(contentEl.innerHTML.includes("Kiếm Thất Sắc Nguyên Thủy"));
  assert.equal(app.getState().showSpoilers, false, "Global spoiler toggle stays OFF after single reveal");

  // Other spoiler sections stay masked while global showSpoilers = false
  await app.navigate("#enemies");
  assert.ok(!contentEl.innerHTML.includes("THE ERASER — THỰC THỂ XÓA SẮC"));
  await app.navigate("#forge");
  assert.ok(!contentEl.innerHTML.includes("Thánh Kiếm Sao Rơi"));
  await app.navigate("#quests");
  assert.ok(!contentEl.innerHTML.includes("Ánh Sáng Cho Aethel-16"));
  await app.navigate("#lore");
  assert.ok(!contentEl.innerHTML.includes("Nhật Ký Cuối Cùng Của Kiến Trúc Sư Vaelor"));
  assert.ok(!contentEl.innerHTML.includes("Tàn Ảnh Thực Thể Xóa Sắc"));

  // Global spoiler toggle persists to localStorage & reveals all spoiler sections
  mockRoot.querySelector("#wiki-spoiler-toggle")!.click();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(app.getState().showSpoilers, true);
  assert.equal(storage.getItem(WIKI_SPOILER_STORAGE_KEY), "true");
  assert.equal(mockRoot.querySelector("#wiki-spoiler-toggle")?.textContent, "👁 Ẩn Spoiler: TẮT");
  assert.ok(contentEl.innerHTML.includes("Nhật Ký Cuối Cùng Của Kiến Trúc Sư Vaelor"));
  assert.ok(contentEl.innerHTML.includes("Tàn Ảnh Thực Thể Xóa Sắc"));

  // Keyboard shortcuts (`/` and `Ctrl+K` focus search, `Escape` closes dropdown/drawer)
  const searchInput = mockRoot.querySelector("#wiki-search-input")!;
  mockDoc.activeElement = null;
  mockDoc.dispatchEvent(new MockEvent("keydown", { key: "/" }));
  assert.equal(mockDoc.activeElement, searchInput);

  mockDoc.activeElement = null;
  mockDoc.dispatchEvent(new MockEvent("keydown", { key: "k", ctrlKey: true }));
  assert.equal(mockDoc.activeElement, searchInput);

  searchInput.value = "slime";
  searchInput.dispatchEvent(new MockEvent("input"));
  const resultsEl = mockRoot.querySelector("#wiki-search-results")!;
  assert.equal(resultsEl.classList.contains("hidden"), false);
  const firstHit = resultsEl.querySelector('[data-wiki-route="#enemy/null_slime"]');
  assert.ok(firstHit, "Search for 'slime' should list #enemy/null_slime");
  firstHit.click();
  await Promise.resolve();
  assert.equal(mockWin.location.hash, "#enemy/null_slime");
  assert.ok(contentEl.innerHTML.includes("Slime Rêu"));

  // Browser hashchange event updates route cleanly
  mockWin.dispatchHashChange("#guide/first-7-days");
  await Promise.resolve();
  assert.equal(app.getState().route.section, "guide");
  assert.ok(contentEl.innerHTML.includes("Lộ Trình 7 Ngày Đầu Cho Tân Thủ"));

  // Escape closes mobile nav & search
  app.setMobileNavOpen(true);
  mockDoc.dispatchEvent(new MockEvent("keydown", { key: "Escape" }));
  assert.equal(app.getState().mobileNavOpen, false);
  assert.equal(resultsEl.classList.contains("hidden"), true);

  // SEO hook fired and persisted spoiler state survives remount
  assert.ok(seoCalls.some((c) => c.hash === "#enemy/null_slime"));
  app.destroy();

  const secondEnv = createMockDomEnv("#enemies");
  saveSpoilerPreference(true, secondEnv.storage);
  const secondApp = createWikiApp(secondEnv.root, {
    catalog: createSampleCatalog(),
    doc: secondEnv.doc,
    win: secondEnv.win,
    storage: secondEnv.storage,
    catalogRenderer: {
      renderSection: (section, ctx) => `<div id="custom-catalog">${ctx.escapeHtml(section)}</div>`,
    },
    liveAdapters: {
      renderEvents: () => `<div id="custom-events">Live Events Adapter</div>`,
    },
  });
  await secondApp.render();
  assert.equal(secondApp.getState().showSpoilers, true);
  assert.ok(secondEnv.mockRoot.querySelector("#wiki-content")!.innerHTML.includes("custom-catalog"));
  await secondApp.navigate("#events");
  assert.ok(secondEnv.mockRoot.querySelector("#wiki-content")!.innerHTML.includes("Live Events Adapter"));
  secondApp.destroy();
}

export async function runPhase6ShellTests(results?: string[]): Promise<void> {
  testHashRouter();
  testSearchAndSpoilerMasking();
  await testWikiHtmlAndStyles();
  await testWikiShellDomAndInteractions();
  const msg = "PASS · Phase 6.1–6.2 Wiki Architecture, Router, Search, Spoiler & Shell (4/4 suites)";
  if (results) results.push(msg);
  else console.log(msg);
}

const normalizeFsPath = (p: string): string =>
  process.platform === "win32" ? path.resolve(p).toLowerCase() : path.resolve(p);
const selfFilePath = fileURLToPath(import.meta.url);
const isDirectExecution =
  Boolean(process.argv[1]) &&
  normalizeFsPath(process.argv[1]) === normalizeFsPath(selfFilePath) &&
  path.basename(selfFilePath).startsWith("phase6ShellTests");

if (isDirectExecution) {
  runPhase6ShellTests().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
