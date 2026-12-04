import assert from "node:assert/strict";

import type { ItemInstance } from "../src/data/types";
import {
  GuildModalUI,
  type GuildDetailView,
  type GuildModalViewState,
  type GuildRole,
} from "../src/ui/GuildModal";
import {
  TradeModalUI,
  type TradeModalViewState,
  type TradeSessionView,
} from "../src/ui/TradeModal";
import {
  TRADE_GUILD_STYLE_ID,
  ensureTradeGuildStyles,
} from "../src/ui/tradeGuildStyles";

// ============================================================================
// Lightweight Mock DOM (standalone, zero external DOM dependencies)
// ============================================================================

type MockListener = (ev: MockEvent) => void;

interface MockEvent {
  type: string;
  target: MockElement;
  currentTarget: MockElement | null;
  propagationStopped: boolean;
  defaultPrevented: boolean;
  stopPropagation(): void;
  preventDefault(): void;
}

class MockClassList {
  private readonly set = new Set<string>();
  private readonly owner: MockElement;

  constructor(owner: MockElement) {
    this.owner = owner;
  }

  setFromString(raw: string): void {
    this.set.clear();
    for (const part of raw.split(/\s+/)) {
      if (part) this.set.add(part);
    }
  }

  toString(): string {
    return Array.from(this.set).join(" ");
  }

  add(...tokens: string[]): void {
    for (const t of tokens) {
      if (t) this.set.add(t);
    }
    this.owner.syncClassAttr();
  }

  remove(...tokens: string[]): void {
    for (const t of tokens) {
      this.set.delete(t);
    }
    this.owner.syncClassAttr();
  }

  toggle(token: string, force?: boolean): boolean {
    if (force === true) {
      this.set.add(token);
    } else if (force === false) {
      this.set.delete(token);
    } else if (this.set.has(token)) {
      this.set.delete(token);
    } else {
      this.set.add(token);
    }
    this.owner.syncClassAttr();
    return this.set.has(token);
  }

  contains(token: string): boolean {
    return this.set.has(token);
  }
}

class MockTextNode {
  nodeType = 3;
  textContent: string;
  parentNode: MockElement | null = null;

  constructor(text: string) {
    this.textContent = text;
  }
}

function camelToDataAttr(key: string): string {
  return `data-${key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;
}

function dataAttrToCamel(attr: string): string {
  return attr
    .slice(5)
    .replace(/-([a-z])/g, (_m, ch: string) => ch.toUpperCase());
}

class MockElement {
  nodeType = 1;
  tagName: string;
  ownerDocument: MockDocument;
  parentNode: MockElement | null = null;
  children: MockElement[] = [];
  childNodes: (MockElement | MockTextNode)[] = [];
  attributes = new Map<string, string>();
  style: Record<string, string> = {};
  classList: MockClassList;
  dataset: Record<string, string>;
  listeners = new Map<string, MockListener[]>();

  value = "";
  type = "";
  placeholder = "";
  disabled = false;
  private ownText = "";

  constructor(tagName: string, ownerDocument: MockDocument) {
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDocument;
    this.classList = new MockClassList(this);
    this.dataset = new Proxy<Record<string, string>>(
      {},
      {
        get: (_t, prop) => {
          if (typeof prop !== "string") return undefined;
          return this.attributes.get(camelToDataAttr(prop));
        },
        set: (_t, prop, val) => {
          if (typeof prop === "string") {
            this.attributes.set(camelToDataAttr(prop), String(val));
          }
          return true;
        },
        ownKeys: () =>
          Array.from(this.attributes.keys())
            .filter((k) => k.startsWith("data-"))
            .map(dataAttrToCamel),
        getOwnPropertyDescriptor: (_t, prop) => {
          if (typeof prop !== "string") return undefined;
          const attr = camelToDataAttr(prop);
          if (!this.attributes.has(attr)) return undefined;
          return {
            enumerable: true,
            configurable: true,
            value: this.attributes.get(attr),
          };
        },
      }
    );
  }

  get id(): string {
    return this.attributes.get("id") ?? "";
  }

  set id(val: string) {
    if (val) {
      this.attributes.set("id", val);
    } else {
      this.attributes.delete("id");
    }
  }

  get className(): string {
    return this.classList.toString();
  }

  set className(val: string) {
    this.classList.setFromString(val);
    this.syncClassAttr();
  }

  syncClassAttr(): void {
    const str = this.classList.toString();
    if (str) {
      this.attributes.set("class", str);
    } else {
      this.attributes.delete("class");
    }
  }

  get textContent(): string {
    if (this.childNodes.length === 0) return this.ownText;
    return this.childNodes
      .map((n) => (n instanceof MockTextNode ? n.textContent : n.textContent))
      .join("");
  }

  set textContent(val: string) {
    this.children = [];
    this.childNodes = [];
    this.ownText = String(val ?? "");
  }

  setAttribute(name: string, val: string): void {
    const str = String(val);
    this.attributes.set(name, str);
    if (name === "class") {
      this.classList.setFromString(str);
    } else if (name === "value") {
      this.value = str;
    } else if (name === "disabled") {
      this.disabled = true;
    } else if (name === "type") {
      this.type = str;
    } else if (name === "placeholder") {
      this.placeholder = str;
    }
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }

  appendChild(node: MockElement | MockTextNode): MockElement | MockTextNode {
    if (node.parentNode && node.parentNode !== this) {
      const idx = node.parentNode.childNodes.indexOf(node);
      if (idx >= 0) node.parentNode.childNodes.splice(idx, 1);
      if (node instanceof MockElement) {
        const cIdx = node.parentNode.children.indexOf(node);
        if (cIdx >= 0) node.parentNode.children.splice(cIdx, 1);
      }
    }
    node.parentNode = this;
    this.childNodes.push(node);
    if (node instanceof MockElement) {
      this.children.push(node);
    }
    this.ownText = "";
    return node;
  }

  replaceChildren(...nodes: (MockElement | MockTextNode)[]): void {
    this.children = [];
    this.childNodes = [];
    this.ownText = "";
    for (const n of nodes) {
      this.appendChild(n);
    }
  }

  addEventListener(type: string, fn: MockListener): void {
    const arr = this.listeners.get(type) ?? [];
    arr.push(fn);
    this.listeners.set(type, arr);
  }

  dispatchEvent(type: string): boolean {
    const ev: MockEvent = {
      type,
      target: this,
      currentTarget: this,
      propagationStopped: false,
      defaultPrevented: false,
      stopPropagation() {
        this.propagationStopped = true;
      },
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    let cur: MockElement | null = this;
    while (cur && !ev.propagationStopped) {
      ev.currentTarget = cur;
      for (const fn of cur.listeners.get(type) ?? []) {
        fn(ev);
      }
      if (type === "mouseenter" || type === "focus") break;
      cur = cur.parentNode;
    }
    return !ev.defaultPrevented;
  }

  click(): void {
    if (this.disabled) return;
    this.dispatchEvent("click");
  }

  matchesSingle(selector: string): boolean {
    let rest = selector.trim();
    if (!rest) return false;

    const attrMatches: [string, string | null][] = [];
    rest = rest.replace(/\[([^=\]]+)(?:="([^"]*)")?\]/g, (_m, k: string, v?: string) => {
      attrMatches.push([k.trim(), v ?? null]);
      return "";
    });

    const idMatches: string[] = [];
    rest = rest.replace(/#([A-Za-z0-9_-]+)/g, (_m, id: string) => {
      idMatches.push(id);
      return "";
    });

    const classMatches: string[] = [];
    rest = rest.replace(/\.([A-Za-z0-9_-]+)/g, (_m, cls: string) => {
      classMatches.push(cls);
      return "";
    });

    const tag = rest.trim().toUpperCase();
    if (tag && tag !== "*" && this.tagName !== tag) return false;
    for (const id of idMatches) {
      if (this.id !== id) return false;
    }
    for (const cls of classMatches) {
      if (!this.classList.contains(cls)) return false;
    }
    for (const [k, v] of attrMatches) {
      if (!this.attributes.has(k)) return false;
      if (v !== null && this.attributes.get(k) !== v) return false;
    }
    return true;
  }

  matches(selectorList: string): boolean {
    return selectorList.split(",").some((s) => this.matchesSingle(s));
  }

  querySelectorAll(selectorList: string): MockElement[] {
    const out: MockElement[] = [];
    const walk = (el: MockElement) => {
      for (const child of el.children) {
        if (child.matches(selectorList)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }

  querySelector(selectorList: string): MockElement | null {
    return this.querySelectorAll(selectorList)[0] ?? null;
  }
}

class MockDocument {
  documentElement: MockElement;
  head: MockElement;
  body: MockElement;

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

  createTextNode(text: string): MockTextNode {
    return new MockTextNode(text);
  }

  getElementById(id: string): MockElement | null {
    const walk = (el: MockElement): MockElement | null => {
      if (el.id === id) return el;
      for (const child of el.children) {
        const found = walk(child);
        if (found) return found;
      }
      return null;
    };
    return walk(this.documentElement);
  }

  querySelectorAll(selector: string): MockElement[] {
    return this.documentElement.querySelectorAll(selector);
  }

  querySelector(selector: string): MockElement | null {
    return this.documentElement.querySelector(selector);
  }
}

function asDoc(mock: MockDocument): Document {
  return mock as unknown as Document;
}

// ============================================================================
// Sample Items & Fixtures
// ============================================================================

const ITEM_TRADABLE_SWORD: ItemInstance = {
  uid: "eq_meadow_1",
  defId: "wpn_meadow_edge",
  qty: 1,
  enhanceLevel: 3,
};

const ITEM_STACK_ORE: ItemInstance = {
  uid: "mat_ore_1",
  defId: "mat_iron_ore",
  qty: 10,
  enhanceLevel: 0,
};

const ITEM_EXOTIC_DROPONLY: ItemInstance = {
  uid: "exo_1",
  defId: "exo_wpn_blood_greatsword",
  qty: 1,
  enhanceLevel: 0,
};

const ITEM_HIDDEN_RELIC: ItemInstance = {
  uid: "hid_1",
  defId: "hid_craft_prism_blade",
  qty: 1,
  enhanceLevel: 0,
};

const ITEM_SEASONAL_KATANA: ItemInstance = {
  uid: "sea_1",
  defId: "sea_wpn_spring_katana",
  qty: 1,
  enhanceLevel: 0,
};

const ITEM_GACHA_KEY: ItemInstance = {
  uid: "key_1",
  defId: "key_season_spring",
  qty: 2,
  enhanceLevel: 0,
};

const ITEM_STARTER_SWORD: ItemInstance = {
  uid: "starter_1",
  defId: "wpn_starter",
  qty: 1,
  enhanceLevel: 0,
};

const ITEM_PARTNER_INFUSED: ItemInstance = {
  uid: "partner_wpn_99",
  defId: "wpn_chroma_sovereign",
  qty: 1,
  enhanceLevel: 7,
  infusedElement: "fire",
  bonusStats: { atk: 19, crit: 7, maxHp: 45 },
};

const ITEM_VAULT_GEMMED: ItemInstance = {
  uid: "vault_arm_1",
  defId: "arm_quartz_plate",
  qty: 1,
  enhanceLevel: 6,
  infusedElement: "ice",
  bonusStats: { def: 11, maxHp: 60 },
};

function makeBaseTradeSession(overrides?: Partial<TradeSessionView>): TradeSessionView {
  return {
    tradeId: "tr_1001",
    status: "negotiating",
    offerRevision: 1,
    escrowStatus: "none",
    mySide: {
      userId: "u_me",
      username: "Aetherion",
      level: 12,
      items: [],
      gold: 0,
      locked: false,
      confirmed: false,
    },
    partnerSide: {
      userId: "u_partner",
      username: "Kaelen",
      level: 14,
      items: [
        {
          uid: ITEM_PARTNER_INFUSED.uid,
          defId: ITEM_PARTNER_INFUSED.defId,
          qty: 1,
          item: ITEM_PARTNER_INFUSED,
        },
      ],
      gold: 350,
      locked: false,
      confirmed: false,
    },
    ...overrides,
  };
}

function makeGuildDetail(role: GuildRole = "leader"): GuildDetailView {
  return {
    id: "g_100",
    name: "Quang Phổ Hội",
    tag: "PXT",
    level: 4,
    xp: 1250,
    xpNext: 2000,
    goldTreasury: 45_000,
    vaultCapacity: 40,
    vaultItems: [ITEM_VAULT_GEMMED, { uid: "vault_ore_2", defId: "mat_quartz_shard", qty: 12, enhanceLevel: 0 }],
    joinMode: "approval",
    minLevel: 5,
    motd: "Săn Boss The Eraser lúc 20:00 mỗi tối!",
    maxMembers: 26,
    buffs: { xpBonusPct: 8, goldBonusPct: 8, luckBonusPct: 4 },
    myRole: role,
    members: [
      {
        userId: "u_leader",
        username: "Aetherion",
        role: "leader",
        level: 20,
        contributionXp: 900,
        contributionGold: 5000,
        online: true,
      },
      {
        userId: "u_officer",
        username: "Lyra",
        role: "officer",
        level: 16,
        contributionXp: 540,
        contributionGold: 1200,
        online: true,
      },
      {
        userId: "u_member",
        username: "BinhMinh",
        role: "member",
        level: 9,
        contributionXp: 120,
        contributionGold: 200,
        online: false,
      },
    ],
    applications: [
      {
        id: "app_1",
        guildId: "g_100",
        userId: "u_applicant",
        username: "TanBinh",
        level: 8,
        kind: "application",
        createdAt: 1_760_000_000_000,
      },
    ],
    vaultQuota:
      role === "officer"
        ? {
            role: "officer",
            usedItemsToday: 3,
            maxItemsPerDay: 10,
            usedGoldToday: 15_000,
            maxGoldPerDay: 50_000,
          }
        : role === "member"
          ? {
              role: "member",
              usedItemsToday: 0,
              maxItemsPerDay: 0,
              usedGoldToday: 0,
              maxGoldPerDay: 0,
            }
          : {
              role: "leader",
              usedItemsToday: 2,
              maxItemsPerDay: 50,
              usedGoldToday: 10_000,
              maxGoldPerDay: 100_000_000,
            },
    missions: [
      {
        id: "m_daily_1",
        missionDefId: "kill_enemies_daily",
        period: "daily",
        periodKey: "2026-12-04",
        title: "Thanh Tẩy Nhiễu Trắng",
        description: "Hạ 50 quái vật cùng thành viên bang",
        progress: 50,
        target: 50,
        rewardXp: 300,
        rewardGold: 1500,
        completed: true,
        claimed: false,
      },
      {
        id: "m_weekly_1",
        missionDefId: "defeat_boss_weekly",
        period: "weekly",
        periodKey: "2026-W49",
        title: "Chinh Phạt Boss Vùng Đất",
        description: "Đánh bại 5 Boss cùng bang hội",
        progress: 3,
        target: 5,
        rewardXp: 1200,
        rewardGold: 6000,
        completed: false,
        claimed: false,
      },
    ],
    logs: [
      {
        id: "log_1",
        action: "JOIN",
        actorName: "BinhMinh",
        summary: "Gia nhập bang hội",
        createdAt: 1_760_000_000_000,
      },
      {
        id: "log_2",
        action: "VAULT_DEPOSIT",
        actorName: "Lyra",
        summary: "Gửi Giáp Tấm Thạch Anh +6 vào Kho Bang",
        createdAt: 1_760_000_060_000,
      },
    ],
  };
}

// ============================================================================
// Suite Runner
// ============================================================================

export function runPhase3UiTests(results?: string[]): void {
  const passed: string[] = [];
  const runCase = (name: string, fn: () => void) => {
    fn();
    passed.push(name);
    console.log(`[PASS] ${name}`);
  };

  // 1. Style injection idempotency & responsive CSS
  runCase("Phase 3 UI Styles: idempotent injection & 16-bit responsive rules", () => {
    const doc = new MockDocument();
    const s1 = ensureTradeGuildStyles(asDoc(doc));
    const s2 = ensureTradeGuildStyles(asDoc(doc));
    assert.ok(s1, "Style element created");
    assert.equal(s1, s2, "Second call returns existing style element");
    assert.equal(doc.head.querySelectorAll(`#${TRADE_GUILD_STYLE_ID}`).length, 1);
    const css = s1.textContent ?? "";
    assert.ok(css.includes("#0e1320"), "Uses PixTel dark slate background");
    assert.ok(css.includes("min-height: 40px"), "Touch-friendly 40px button minimum");
    assert.ok(css.includes("@media (max-width: 960px)"), "Mobile landscape breakpoint present");
    assert.ok(css.includes(".ptg-banner.error"), "Error banner style present");
  });

  // 2. TradeModal Invite Toast (Accept / Decline + timer + level/name)
  runCase("TradeModalUI: incoming invite card with timer, level/name & callbacks", () => {
    const doc = new MockDocument();
    const accepted: string[] = [];
    const declined: string[] = [];

    const modal = new TradeModalUI({
      doc: asDoc(doc),
      callbacks: {
        onAcceptInvite: (id) => accepted.push(id),
        onDeclineInvite: (id) => declined.push(id),
      },
      initialState: {
        connected: true,
        isGuest: false,
        playerGold: 1000,
        bag: [],
        pendingInvite: {
          tradeId: "inv_77",
          fromUserId: "u_kaelen",
          fromUsername: "Kaelen",
          fromLevel: 14,
          fromClassId: "chroma_mage",
          expiresAt: 100_000,
          remainingSec: 25,
        },
      },
    });

    assert.equal(modal.isVisible(), false, "Main modal stays closed when only invite toast arrives");
    const inviteEl = modal.getInviteRoot() as unknown as MockElement;
    assert.equal(inviteEl.classList.contains("hidden"), false, "Invite toast is visible");
    assert.ok(inviteEl.textContent.includes("Kaelen"));
    assert.ok(inviteEl.textContent.includes("Cấp 14"));
    assert.ok(inviteEl.textContent.includes("25s"));

    inviteEl.querySelector('[data-action="accept-invite"]')!.click();
    inviteEl.querySelector('[data-action="decline-invite"]')!.click();
    assert.deepEqual(accepted, ["inv_77"]);
    assert.deepEqual(declined, ["inv_77"]);
  });

  // 3. TradeModal Bag untradable filtering, stackable picker, negotiating -> locked -> confirmed
  runCase("TradeModalUI: untradable labels/filtering, stack qty picker & lock/confirm/cancel flow", () => {
    const doc = new MockDocument();
    const setOffers: { items: { uid: string; qty: number }[]; gold: number; rev: number }[] = [];
    const locks: { locked: boolean; rev: number }[] = [];
    const confirms: number[] = [];
    const cancels: string[] = [];

    const bag = [
      ITEM_TRADABLE_SWORD,
      ITEM_STACK_ORE,
      ITEM_EXOTIC_DROPONLY,
      ITEM_HIDDEN_RELIC,
      ITEM_SEASONAL_KATANA,
      ITEM_GACHA_KEY,
      ITEM_STARTER_SWORD,
    ];

    const modal = new TradeModalUI({
      doc: asDoc(doc),
      callbacks: {
        onSetOffer: (_id, items, gold, rev) => setOffers.push({ items, gold, rev }),
        onLockOffer: (_id, locked, rev) => locks.push({ locked, rev }),
        onConfirmTrade: (_id, rev) => confirms.push(rev),
        onCancelTrade: (id) => cancels.push(id),
      },
    });

    const baseState: TradeModalViewState = {
      connected: true,
      isGuest: false,
      playerLevel: 12,
      playerGold: 1500,
      bagCapacity: 40,
      bag,
      session: makeBaseTradeSession(),
    };
    modal.show(baseState);
    const root = modal.getRoot() as unknown as MockElement;

    // Verify untradable labels and dimming
    const bagGrid = root.querySelector('[data-trade-bag-grid="true"]')!;
    const bagText = bagGrid.textContent;
    for (const label of ["Độc Lạ", "Ẩn", "Theo Mùa", "Chìa Khóa", "Khởi Đầu"]) {
      assert.ok(bagText.includes(label), `Untradable badge '${label}' is displayed`);
    }
    assert.equal(bagGrid.querySelectorAll(".is-untradable").length, 5);

    // Clicking an untradable item inspects it but does NOT emit onSetOffer
    const exoticSlot = bagGrid.querySelector(`[data-review-uid="${ITEM_EXOTIC_DROPONLY.uid}"]`)!;
    exoticSlot.click();
    assert.equal(setOffers.length, 0, "Clicking untradable item must not add to offer");

    // Filter to tradable only
    root.querySelector('[data-trade-bag-filter="tradable"]')!.click();
    const filteredBagGrid = root.querySelector('[data-trade-bag-grid="true"]')!;
    assert.equal(filteredBagGrid.querySelectorAll(".is-untradable").length, 0);
    assert.equal(filteredBagGrid.querySelectorAll(".ptg-item-slot").length, 2);

    // Click stackable item -> open qty picker, set qty=4 -> submit
    filteredBagGrid.querySelector(`[data-review-uid="${ITEM_STACK_ORE.uid}"]`)!.click();
    const qtyInput = root.querySelector('[data-trade-qty-input="true"]')!;
    qtyInput.value = "4";
    qtyInput.dispatchEvent("input");
    root.querySelector('[data-action="add-offered-qty"]')!.click();
    assert.equal(setOffers.length, 1);
    assert.deepEqual(setOffers[0].items, [{ uid: ITEM_STACK_ORE.uid, qty: 4 }]);

    // Gold input update
    const goldInp = root.querySelector('[data-trade-gold-input="true"]')!;
    goldInp.value = "250";
    goldInp.dispatchEvent("change");
    assert.equal(setOffers.length, 2);
    assert.equal(setOffers[1].gold, 250);

    // Confirm button disabled while unlocked; Lock emits onLockOffer
    const confirmBeforeLock = root.querySelector('[data-action="confirm"]')!;
    assert.equal(confirmBeforeLock.disabled, true);
    root.querySelector('[data-action="lock"]')!.click();
    assert.deepEqual(locks, [{ locked: true, rev: 1 }]);

    // Both sides locked -> Unlock fires unlock callback, then Confirm enabled -> click confirms
    modal.setState({
      ...baseState,
      session: makeBaseTradeSession({
        status: "locked",
        escrowStatus: "holding",
        mySide: {
          userId: "u_me",
          username: "Aetherion",
          items: [{ uid: ITEM_STACK_ORE.uid, defId: ITEM_STACK_ORE.defId, qty: 4, item: ITEM_STACK_ORE }],
          gold: 250,
          locked: true,
          confirmed: false,
        },
        partnerSide: {
          userId: "u_partner",
          username: "Kaelen",
          items: [{ uid: ITEM_PARTNER_INFUSED.uid, defId: ITEM_PARTNER_INFUSED.defId, qty: 1, item: ITEM_PARTNER_INFUSED }],
          gold: 350,
          locked: true,
          confirmed: false,
        },
      }),
    });

    root.querySelector('[data-action="unlock"]')!.click();
    assert.deepEqual(locks, [
      { locked: true, rev: 1 },
      { locked: false, rev: 1 },
    ]);

    const confirmWhenLocked = root.querySelector('[data-action="confirm"]')!;
    assert.equal(confirmWhenLocked.disabled, false);
    confirmWhenLocked.click();
    assert.deepEqual(confirms, [1]);

    // Remove offered item while negotiating
    modal.setState({
      ...baseState,
      session: makeBaseTradeSession({
        mySide: {
          userId: "u_me",
          username: "Aetherion",
          items: [{ uid: ITEM_STACK_ORE.uid, defId: ITEM_STACK_ORE.defId, qty: 4, item: ITEM_STACK_ORE }],
          gold: 250,
          locked: false,
          confirmed: false,
        },
      }),
    });
    root.querySelector('[data-action="remove-offer-item"]')!.click();
    assert.equal(setOffers.length, 3);
    assert.deepEqual(setOffers[2].items, []);

    // Confirmed state -> Cancel still fires if not terminal, or check confirmed badge
    modal.setState({
      ...baseState,
      session: makeBaseTradeSession({
        status: "confirmed",
        mySide: {
          userId: "u_me",
          username: "Aetherion",
          items: [],
          gold: 250,
          locked: true,
          confirmed: true,
        },
      }),
    });
    assert.ok(root.textContent.includes("Đã xác nhận"));
    root.querySelector('[data-action="cancel"]')!.click();
    assert.deepEqual(cancels, ["tr_1001"]);
  });

  // 4. TradeModal Complete Item Inspection (data-review-def, data-review-uid, partner stats never hidden)
  runCase("TradeModalUI: full item inspection on partner slots (data-review-*, +enhance, element, bonusStats)", () => {
    const doc = new MockDocument();
    const partnerHiddenBonus: ItemInstance = {
      uid: "partner_hid_88",
      defId: "hid_craft_prism_blade",
      qty: 1,
      enhanceLevel: 9,
      infusedElement: "void",
      bonusStats: { atk: 24, skillCdPct: -8 },
    };

    const modal = new TradeModalUI({
      doc: asDoc(doc),
      initialState: {
        connected: true,
        isGuest: false,
        playerGold: 500,
        bag: [ITEM_TRADABLE_SWORD],
        session: makeBaseTradeSession({
          partnerSide: {
            userId: "u_partner",
            username: "Kaelen",
            items: [
              { uid: ITEM_PARTNER_INFUSED.uid, defId: ITEM_PARTNER_INFUSED.defId, qty: 1, item: ITEM_PARTNER_INFUSED },
              { uid: partnerHiddenBonus.uid, defId: partnerHiddenBonus.defId, qty: 1, item: partnerHiddenBonus },
            ],
            gold: 100,
            locked: false,
            confirmed: false,
          },
        }),
      },
    });
    modal.show();
    const root = modal.getRoot() as unknown as MockElement;

    const partnerSlot = root.querySelector(`[data-review-uid="${ITEM_PARTNER_INFUSED.uid}"]`)!;
    assert.equal(partnerSlot.getAttribute("data-review-def"), ITEM_PARTNER_INFUSED.defId);
    assert.equal(partnerSlot.getAttribute("data-review-uid"), ITEM_PARTNER_INFUSED.uid);
    assert.equal(partnerSlot.dataset.reviewDef, ITEM_PARTNER_INFUSED.defId);
    assert.equal(partnerSlot.dataset.reviewUid, ITEM_PARTNER_INFUSED.uid);

    partnerSlot.dispatchEvent("mouseenter");
    const inspector = root.querySelector('[data-trade-inspector="true"]')!;
    assert.ok(inspector.textContent.includes("+7"), "Inspector shows +7 enhanceLevel");
    assert.ok(inspector.textContent.includes("Hỏa"), "Inspector shows infusedElement");
    assert.ok(inspector.textContent.includes("bonusStats"), "Inspector labels bonusStats");
    assert.ok(inspector.textContent.includes("+19"), "Inspector shows bonusStats atk value");

    // Verify partner hidden item still shows full stats (never masked!)
    const hiddenPartnerSlot = root.querySelector(`[data-review-uid="${partnerHiddenBonus.uid}"]`)!;
    hiddenPartnerSlot.click();
    assert.ok(inspector.textContent.includes("+9"));
    assert.ok(inspector.textContent.includes("Hư Không"));
    assert.ok(inspector.textContent.includes("+24"));
    assert.ok(!inspector.textContent.includes("??? — Cổ Vật Chưa Mở Khóa"));
  });

  // 5. TradeModal Edge States: offerRevision change unlock flash, partner disconnect 30s, error banner
  runCase("TradeModalUI: offerRevision unlock flash, partner disconnect countdown & error banner", () => {
    const doc = new MockDocument();
    let dismissed = false;
    const modal = new TradeModalUI({
      doc: asDoc(doc),
      callbacks: { onDismissError: () => { dismissed = true; } },
      initialState: {
        connected: true,
        isGuest: false,
        playerGold: 500,
        bag: [],
        session: makeBaseTradeSession({
          offerRevision: 1,
          status: "locked",
          mySide: { userId: "u_me", username: "Aetherion", items: [], gold: 100, locked: true, confirmed: false },
          partnerSide: { userId: "u_partner", username: "Kaelen", items: [], gold: 200, locked: true, confirmed: false },
        }),
      },
    });
    modal.show();
    const root = modal.getRoot() as unknown as MockElement;

    // Bump offerRevision & unlock -> triggers revision flash banner
    modal.setState({
      connected: true,
      isGuest: false,
      playerGold: 500,
      bag: [],
      session: makeBaseTradeSession({
        offerRevision: 2,
        status: "negotiating",
        mySide: { userId: "u_me", username: "Aetherion", items: [], gold: 100, locked: false, confirmed: false },
        partnerSide: { userId: "u_partner", username: "Kaelen", items: [], gold: 250, locked: false, confirmed: false },
      }),
    });
    const revBanner = root.querySelector('[data-trade-revision-banner="true"]')!;
    assert.ok(revBanner.textContent.includes("Đề nghị đã thay đổi — cần khóa lại!"));
    assert.ok(root.querySelector('[data-trade-pane="mine"]')!.classList.contains("ptg-revision-flash"));

    // Partner disconnected + error banner
    modal.setState({
      connected: true,
      isGuest: false,
      playerGold: 500,
      bag: [],
      errorMessage: "Túi đồ đối phương không đủ chỗ trống.",
      session: makeBaseTradeSession({
        offerRevision: 2,
        partnerDisconnected: true,
        disconnectRemainingSec: 30,
        mySide: { userId: "u_me", username: "Aetherion", items: [], gold: 100, locked: true, confirmed: false },
        partnerSide: { userId: "u_partner", username: "Kaelen", items: [], gold: 250, locked: true, confirmed: false, disconnectedAt: 1000 },
      }),
    });

    assert.ok(
      root.querySelector('[data-trade-disconnect="true"]')!.textContent.includes("Đối phương mất kết nối — giữ escrow 30s...")
    );
    assert.equal(root.querySelector('[data-action="confirm"]')!.disabled, true);
    assert.ok(root.querySelector('[data-trade-error="true"]')!.textContent.includes("Túi đồ đối phương không đủ chỗ trống."));
    root.querySelector('[data-action="dismiss-trade-error"]')!.click();
    assert.equal(dismissed, true);
  });

  // 6. GuildModal Guest view + Rankings preview
  runCase("GuildModalUI: Guest/Offline view explains Gateway requirement & renders rankings preview", () => {
    const doc = new MockDocument();
    let refreshed = false;
    const guildModal = new GuildModalUI({
      doc: asDoc(doc),
      callbacks: { onRefreshRankings: () => { refreshed = true; } },
      initialState: {
        mode: "guest",
        connected: false,
        isGuest: true,
        playerLevel: 1,
        playerGold: 0,
        bag: [],
        rankings: [
          { rank: 1, guildId: "g1", name: "Quang Phổ Hội", tag: "PXT", level: 6, xp: 4500, weeklyContribution: 900, memberCount: 22 },
        ],
      },
    });
    guildModal.show();
    const root = guildModal.getRoot() as unknown as MockElement;
    assert.ok(root.querySelector('[data-guild-view="guest"]'));
    assert.ok(root.textContent.includes("Khách (Guest)"));
    assert.ok(root.textContent.includes("Gateway"));
    assert.ok(root.textContent.includes("[PXT]"));
    assert.ok(root.textContent.includes("Quang Phổ Hội"));
    root.querySelector('[data-action="refresh-rankings"]')!.click();
    assert.equal(refreshed, true);
  });

  // 7. GuildModal Guildless Search, Invites & Create Form
  runCase("GuildModalUI: Guildless search filter, apply, invite accept & create form validation", () => {
    const doc = new MockDocument();
    const applied: string[] = [];
    const inviteResponses: [string, boolean][] = [];
    const created: { name: string; tag: string; joinMode: string; minLevel: number }[] = [];

    const guildModal = new GuildModalUI({
      doc: asDoc(doc),
      callbacks: {
        onApplyGuild: (id) => applied.push(id),
        onRespondInvite: (id, ok) => inviteResponses.push([id, ok]),
        onCreateGuild: (payload) => created.push(payload),
      },
      initialState: {
        mode: "guildless",
        connected: true,
        isGuest: false,
        playerLevel: 10,
        playerGold: 1200,
        bag: [],
        pendingInvites: [
          {
            id: "gi_1",
            guildId: "g_2",
            guildName: "Hỏa Long",
            guildTag: "DRG",
            userId: "u_me",
            username: "Aetherion",
            kind: "invite",
            createdAt: 1000,
          },
        ],
        searchResults: [
          { id: "g_1", name: "Tinh Vân", tag: "NOVA", level: 3, memberCount: 10, maxMembers: 24, joinMode: "open", minLevel: 5 },
          { id: "g_2", name: "Hỏa Long", tag: "DRG", level: 5, memberCount: 20, maxMembers: 28, joinMode: "approval", minLevel: 8 },
        ],
      },
    });
    guildModal.show();
    const root = guildModal.getRoot() as unknown as MockElement;

    // Check create requirements display
    assert.ok(root.textContent.includes("Cấp >= 5"));
    assert.ok(root.textContent.includes("500 Vàng"));

    // Filter search by tag
    const searchInp = root.querySelector('[data-guild-search-input="true"]')!;
    searchInp.value = "nova";
    searchInp.dispatchEvent("input");
    const resultsBox = root.querySelector('[data-guild-search-results="true"]')!;
    assert.ok(resultsBox.textContent.includes("Tinh Vân"));
    assert.ok(!resultsBox.textContent.includes("Hỏa Long"));

    resultsBox.querySelector('[data-action="apply-guild"]')!.click();
    assert.deepEqual(applied, ["g_1"]);

    // Accept pending guild invite
    root.querySelector('[data-action="accept-guild-invite"]')!.click();
    assert.deepEqual(inviteResponses, [["gi_1", true]]);

    // Fill Create Guild form (tag auto-uppercased)
    const nameInp = root.querySelector('[data-guild-create-name="true"]')!;
    const tagInp = root.querySelector('[data-guild-create-tag="true"]')!;
    const modeSel = root.querySelector('[data-guild-create-join-mode="true"]')!;
    const minLvlInp = root.querySelector('[data-guild-create-min-level="true"]')!;
    nameInp.value = "Ánh Sáng Mới";
    nameInp.dispatchEvent("input");
    tagInp.value = "asm";
    tagInp.dispatchEvent("input");
    assert.equal(tagInp.value, "ASM", "Tag auto-uppercases");
    modeSel.value = "open";
    modeSel.dispatchEvent("change");
    minLvlInp.value = "6";
    minLvlInp.dispatchEvent("input");

    root.querySelector('[data-action="create-guild"]')!.click();
    assert.deepEqual(created, [{ name: "Ánh Sáng Mới", tag: "ASM", joinMode: "open", minLevel: 6 }]);
  });

  // 8. GuildModal Member View: all 5 tabs + callbacks + role gating
  runCase("GuildModalUI: switches all 5 tabs (Thành Viên/Kho Bang/Nhiệm Vụ/Nhật Ký/Cài Đặt) & enforces role gates", () => {
    const doc = new MockDocument();
    const events: string[] = [];

    const memberState = (role: GuildRole, tab: GuildModalViewState["activeTab"] = "members"): GuildModalViewState => ({
      mode: "member",
      connected: true,
      isGuest: false,
      currentUserId: role === "leader" ? "u_leader" : role === "officer" ? "u_officer" : "u_member",
      playerLevel: 20,
      playerGold: 8000,
      bag: [ITEM_TRADABLE_SWORD, ITEM_STACK_ORE, ITEM_EXOTIC_DROPONLY],
      activeTab: tab,
      nowMs: Date.UTC(2026, 11, 4, 10, 0, 0),
      guild: makeGuildDetail(role),
      rankings: [
        { rank: 1, guildId: "g_100", name: "Quang Phổ Hội", tag: "PXT", level: 4, xp: 1250, weeklyContribution: 800, memberCount: 3 },
      ],
    });

    const guildModal = new GuildModalUI({
      doc: asDoc(doc),
      callbacks: {
        onTabChange: (t) => events.push(`tab:${t}`),
        onInvitePlayer: (u) => events.push(`invite:${u}`),
        onReviewApplication: (id, ok) => events.push(`app:${id}:${ok}`),
        onPromoteDemote: (u, r) => events.push(`role:${u}:${r}`),
        onTransferLeader: (u) => events.push(`transfer:${u}`),
        onKickMember: (u) => events.push(`kick:${u}`),
        onLeaveGuild: () => events.push("leave"),
        onDismissError: () => events.push("dismissErr"),
        onDepositGold: (amt) => events.push(`depGold:${amt}`),
        onWithdrawGold: (amt) => events.push(`wdGold:${amt}`),
        onDepositVaultItem: (uid, qty) => events.push(`depItem:${uid}:${qty}`),
        onWithdrawVaultItem: (uid, qty) => events.push(`wdItem:${uid}:${qty}`),
        onClaimMission: (id) => events.push(`claim:${id}`),
        onUpdateSettings: (s) => events.push(`settings:${s.joinMode}:${s.minLevel}:${s.motd}`),
        onDisbandGuild: () => events.push("disband"),
      },
      initialState: memberState("leader", "members"),
    });
    guildModal.show();
    const root = guildModal.getRoot() as unknown as MockElement;

    // Verify exact 5 tab labels
    const tabBtns = root.querySelectorAll("[data-guild-tab]");
    assert.deepEqual(
      tabBtns.map((b) => b.textContent),
      ["Thành Viên", "Kho Bang", "Nhiệm Vụ", "Nhật Ký", "Cài Đặt"]
    );

    // Tab 1: Thành Viên (leader actions)
    assert.ok(root.querySelector('[data-guild-tab-panel="members"]'));
    const invInp = root.querySelector('[data-guild-invite-input="true"]')!;
    invInp.value = "NewHero";
    invInp.dispatchEvent("input");
    root.querySelector('[data-action="guild-invite"]')!.click();
    root.querySelector('[data-action="approve-application"]')!.click();
    root.querySelector('[data-action="promote-member"]')!.click();
    root.querySelector('[data-action="transfer-leader"]')!.click();
    root.querySelector('[data-action="kick-member"]')!.click();
    assert.equal(root.querySelector('[data-action="leave-guild"]')!.disabled, true, "Leader cannot leave with members");

    // Tab 2: Kho Bang
    root.querySelector('[data-guild-tab="vault"]')!.click();
    assert.ok(root.querySelector('[data-guild-tab-panel="vault"]'));
    assert.ok(root.querySelector('[data-guild-vault-quota="true"]')!.textContent.includes("Còn 48/50 món"));

    // Inspect vault item + data-review-* attributes
    const vaultSlot = root.querySelector(`[data-review-uid="${ITEM_VAULT_GEMMED.uid}"]`)!;
    assert.equal(vaultSlot.getAttribute("data-review-def"), ITEM_VAULT_GEMMED.defId);
    assert.equal(vaultSlot.getAttribute("data-review-uid"), ITEM_VAULT_GEMMED.uid);
    vaultSlot.click();
    assert.ok(root.querySelector('[data-guild-vault-inspector="true"]')!.textContent.includes("+6"));
    assert.ok(root.querySelector('[data-guild-vault-inspector="true"]')!.textContent.includes("Băng"));
    root.querySelector('[data-action="vault-withdraw-item"]')!.click();

    // Deposit stackable ore from bag & verify untradable exotic is dimmed/blocked
    const bagGrid = root.querySelector('[data-guild-bag-grid="true"]')!;
    assert.equal(bagGrid.querySelectorAll(".is-untradable").length, 1);
    bagGrid.querySelector(`[data-review-uid="${ITEM_STACK_ORE.uid}"]`)!.click();
    const depQty = root.querySelector('[data-guild-deposit-qty-input="true"]')!;
    depQty.value = "5";
    depQty.dispatchEvent("input");
    root.querySelector('[data-action="vault-deposit-item"]')!.click();

    root.querySelector('[data-action="vault-deposit-gold"]')!.click();
    root.querySelector('[data-action="vault-withdraw-gold"]')!.click();

    // Tab 3: Nhiệm Vụ + Bảng Xếp Hạng + UTC+7 countdown
    root.querySelector('[data-guild-tab="missions"]')!.click();
    assert.ok(root.querySelector('[data-guild-tab-panel="missions"]'));
    assert.ok(root.querySelector('[data-guild-reset-countdown="true"]')!.textContent.includes("UTC+7"));
    assert.ok(root.querySelector('[data-guild-rankings-panel="true"]')!.textContent.includes("Quang Phổ Hội"));
    root.querySelector('[data-action="claim-mission"]')!.click();

    // Tab 4: Nhật Ký
    root.querySelector('[data-guild-tab="logs"]')!.click();
    assert.ok(root.querySelector('[data-guild-tab-panel="logs"]'));
    assert.ok(root.textContent.includes("VAULT_DEPOSIT"));
    assert.ok(root.textContent.includes("Gửi Giáp Tấm Thạch Anh +6 vào Kho Bang"));

    // Tab 5: Cài Đặt + Disband 2-step confirm (leader)
    root.querySelector('[data-guild-tab="settings"]')!.click();
    assert.ok(root.querySelector('[data-guild-tab-panel="settings"]'));
    assert.ok(root.textContent.includes("+8% XP Quái"));
    const motdInp = root.querySelector('[data-guild-settings-motd="true"]')!;
    motdInp.value = "MOTD mới 21:00";
    motdInp.dispatchEvent("input");
    root.querySelector('[data-action="save-guild-settings"]')!.click();

    root.querySelector('[data-action="disband-request"]')!.click();
    root.querySelector('[data-action="disband-confirm"]')!.click();

    assert.ok(events.includes("invite:NewHero"));
    assert.ok(events.includes("app:app_1:true"));
    assert.ok(events.includes("role:u_member:veteran"));
    assert.ok(events.includes("transfer:u_officer"));
    assert.ok(events.includes("kick:u_officer"));
    assert.ok(events.includes(`wdItem:${ITEM_VAULT_GEMMED.uid}:1`));
    assert.ok(events.includes(`depItem:${ITEM_STACK_ORE.uid}:5`));
    assert.ok(events.includes("depGold:100"));
    assert.ok(events.includes("wdGold:100"));
    assert.ok(events.includes("claim:m_daily_1"));
    assert.ok(events.includes("settings:approval:5:MOTD mới 21:00"));
    assert.ok(events.includes("disband"));

    // Verify role-gating for regular member & officer
    guildModal.setState({ ...memberState("member", "members"), errorMessage: "Không đủ quyền thực hiện." });
    assert.ok(root.querySelector('[data-guild-error="true"]')!.textContent.includes("Không đủ quyền thực hiện."));
    root.querySelector('[data-action="dismiss-guild-error"]')!.click();
    assert.ok(events.includes("dismissErr"));
    assert.equal(root.querySelector('[data-action="guild-invite"]')!.disabled, true);
    assert.equal(root.querySelector('[data-action="kick-member"]'), null);
    assert.equal(root.querySelector('[data-action="transfer-leader"]'), null);
    const leaveMemberBtn = root.querySelector('[data-action="leave-guild"]')!;
    assert.equal(leaveMemberBtn.disabled, false, "Regular member can leave guild");
    leaveMemberBtn.click();
    assert.ok(events.includes("leave"));

    guildModal.setTab("vault");
    assert.ok(root.querySelector('[data-guild-vault-quota="true"]')!.textContent.includes("Còn 0/0 món"));
    assert.equal(root.querySelector('[data-action="vault-withdraw-gold"]')!.disabled, true);

    guildModal.setState(memberState("officer", "settings"));
    assert.equal(root.querySelector('[data-action="disband-request"]'), null, "Officer cannot disband guild");
    assert.equal(root.querySelector('[data-action="save-guild-settings"]')!.disabled, false, "Officer can edit settings");

    guildModal.setTab("vault");
    assert.ok(root.querySelector('[data-guild-vault-quota="true"]')!.textContent.includes("Còn 7/10 món"));
    assert.ok(root.querySelector('[data-guild-vault-quota="true"]')!.textContent.includes("35,000/50,000 Vàng"));
  });

  if (results) {
    results.push(...passed);
  }
  console.log(`\nPhase 3 UI Tests: ${passed.length}/${passed.length} suites passed.`);
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv.some((arg) => arg.includes("phase3UiTests"));

if (isDirectExecution) {
  runPhase3UiTests();
}
