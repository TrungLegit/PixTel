import assert from "node:assert/strict";
import { ITEMS } from "../src/data/items";
import { LIVEOPS_CSS, LIVEOPS_STYLES_ID, ensureLiveOpsStyles } from "../src/ui/liveOpsStyles";
import {
  MAILBOX_FULL_BAG_WARNING,
  MailboxModalUI,
  type MailEntryView,
} from "../src/ui/MailboxModal";
import {
  AttendanceModalUI,
  type AttendanceDayView,
} from "../src/ui/AttendanceModal";
import {
  EventModalUI,
  type ActiveEventView,
} from "../src/ui/EventModal";

// ============================================================================
// Lightweight Standalone Mock DOM (supports innerHTML parsing + querySelector)
// ============================================================================

class MockClassList {
  private set = new Set<string>();
  constructor(private onChange?: () => void) {}

  setFromString(raw: string): void {
    this.set = new Set(raw.split(/\s+/).filter(Boolean));
  }

  add(...names: string[]): void {
    for (const n of names) {
      if (n) this.set.add(n);
    }
    this.onChange?.();
  }

  remove(...names: string[]): void {
    for (const n of names) this.set.delete(n);
    this.onChange?.();
  }

  toggle(name: string, force?: boolean): boolean {
    const shouldAdd = force !== undefined ? force : !this.set.has(name);
    if (shouldAdd) this.set.add(name);
    else this.set.delete(name);
    this.onChange?.();
    return shouldAdd;
  }

  contains(name: string): boolean {
    return this.set.has(name);
  }

  toString(): string {
    return Array.from(this.set).join(" ");
  }
}

class MockElement {
  readonly tagName: string;
  attributes = new Map<string, string>();
  children: MockElement[] = [];
  parentElement: MockElement | null = null;
  dataset: Record<string, string> = {};
  value = "";
  disabled = false;
  private _text = "";
  private listeners = new Map<string, Array<(ev: { type: string; currentTarget: MockElement; target: MockElement }) => void>>();
  readonly classList: MockClassList;

  constructor(tagName: string) {
    this.tagName = tagName.toUpperCase();
    this.classList = new MockClassList(() => {
      const cls = this.classList.toString();
      if (cls) this.attributes.set("class", cls);
      else this.attributes.delete("class");
    });
  }

  get id(): string {
    return this.attributes.get("id") ?? "";
  }

  set id(val: string) {
    if (val) this.attributes.set("id", val);
    else this.attributes.delete("id");
  }

  get className(): string {
    return this.classList.toString();
  }

  set className(val: string) {
    this.classList.setFromString(val);
    if (val.trim()) this.attributes.set("class", this.classList.toString());
    else this.attributes.delete("class");
  }

  setAttribute(name: string, value: string): void {
    const lower = name.toLowerCase();
    this.attributes.set(lower, value);
    if (lower === "class") {
      this.classList.setFromString(value);
    } else if (lower === "value") {
      this.value = value;
    } else if (lower === "disabled") {
      this.disabled = true;
    } else if (lower.startsWith("data-")) {
      const camel = lower
        .slice(5)
        .replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
      this.dataset[camel] = value;
    }
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name.toLowerCase()) ?? null;
  }

  appendChild(child: MockElement): MockElement {
    if (child.parentElement) {
      child.parentElement.removeChild(child);
    }
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  removeChild(child: MockElement): MockElement {
    const idx = this.children.indexOf(child);
    if (idx >= 0) {
      this.children.splice(idx, 1);
      child.parentElement = null;
    }
    return child;
  }

  get textContent(): string {
    if (this.children.length === 0) return this._text;
    const parts: string[] = [];
    if (this._text) parts.push(this._text);
    for (const c of this.children) {
      parts.push(c.textContent);
    }
    return parts.join(" ");
  }

  set textContent(val: string) {
    this.children = [];
    this._text = val ?? "";
  }

  set innerHTML(html: string) {
    this.children = [];
    this._text = "";
    parseHtmlInto(this, html);
  }

  get innerHTML(): string {
    return this.textContent;
  }

  addEventListener(
    type: string,
    fn: (ev: { type: string; currentTarget: MockElement; target: MockElement }) => void
  ): void {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }

  dispatchEvent(type: string): void {
    const list = this.listeners.get(type) ?? [];
    for (const fn of list) {
      fn({ type, currentTarget: this, target: this });
    }
  }

  click(): void {
    if (this.disabled) return;
    this.dispatchEvent("click");
  }

  querySelector(selector: string): MockElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  querySelectorAll(selector: string): MockElement[] {
    const selectors = selector.split(",").map((s) => s.trim()).filter(Boolean);
    const out: MockElement[] = [];
    const seen = new Set<MockElement>();
    const walk = (node: MockElement) => {
      for (const child of node.children) {
        if (selectors.some((sel) => matchesSelector(child, sel)) && !seen.has(child)) {
          seen.add(child);
          out.push(child);
        }
        walk(child);
      }
    };
    walk(this);
    return out;
  }
}

function decodeEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseAttributes(attrStr: string, el: MockElement): void {
  const regex = /([A-Za-z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(attrStr)) !== null) {
    const name = m[1];
    const rawVal = m[2] ?? m[3] ?? m[4] ?? "";
    el.setAttribute(name, decodeEntities(rawVal));
  }
}

const VOID_TAGS = new Set(["INPUT", "BR", "HR", "IMG", "META", "LINK"]);

function parseHtmlInto(root: MockElement, html: string): void {
  const stack: MockElement[] = [root];
  const tokenRegex = /<!--[\s\S]*?-->|<\/([A-Za-z0-9-]+)\s*>|<([A-Za-z0-9-]+)([^>]*?)(\/?)\s*>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRegex.exec(html)) !== null) {
    const current = stack[stack.length - 1] ?? root;
    if (m[1]) {
      const closeTag = m[1].toUpperCase();
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tagName === closeTag) {
          stack.length = i;
          break;
        }
      }
    } else if (m[2]) {
      const tag = m[2].toUpperCase();
      const el = new MockElement(tag);
      parseAttributes(m[3] ?? "", el);
      current.appendChild(el);
      const selfClosing = Boolean(m[4]) || VOID_TAGS.has(tag);
      if (!selfClosing) stack.push(el);
    } else if (m[5]) {
      const txt = decodeEntities(m[5]).replace(/\s+/g, " ").trim();
      if (txt) {
        const textNode = new MockElement("#TEXT");
        textNode.textContent = txt;
        current.appendChild(textNode);
      }
    }
  }
}

function matchesSelector(el: MockElement, selector: string): boolean {
  if (el.tagName === "#TEXT") return false;
  if (selector.startsWith("#")) {
    return el.id === selector.slice(1);
  }
  if (selector.startsWith(".")) {
    return el.classList.contains(selector.slice(1));
  }
  const attrMatch = /^\[([A-Za-z0-9_-]+)(?:="([^"]*)")?\]$/.exec(selector);
  if (attrMatch) {
    const val = el.getAttribute(attrMatch[1]);
    if (val === null) return false;
    return attrMatch[2] === undefined ? true : val === attrMatch[2];
  }
  return el.tagName === selector.toUpperCase();
}

class MockDocument {
  readonly documentElement = new MockElement("html");
  readonly head = new MockElement("head");
  readonly body = new MockElement("body");

  constructor() {
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
  }

  createElement(tag: string): MockElement {
    return new MockElement(tag);
  }

  getElementById(id: string): MockElement | null {
    return this.documentElement.querySelector(`#${id}`);
  }
}

function setupMockDocument(): MockDocument {
  const doc = new MockDocument();
  (globalThis as { document?: unknown }).document = doc;
  return doc;
}

// ============================================================================
// Test Suites
// ============================================================================

function testStylesIdempotency(results: string[]): void {
  const doc = setupMockDocument();
  const s1 = ensureLiveOpsStyles();
  const s2 = ensureLiveOpsStyles();
  const s3 = ensureLiveOpsStyles();
  assert.ok(s1, "Style element must be created");
  assert.equal(s1, s2, "Second call must return existing style element");
  assert.equal(s1, s3, "Third call must return existing style element");
  assert.equal(
    doc.head.querySelectorAll(`#${LIVEOPS_STYLES_ID}`).length,
    1,
    "Exactly one #pixtel-liveops-styles tag in <head>"
  );
  assert.equal(LIVEOPS_CSS.includes("min-height: 40px"), true, "Buttons meet >=40px touch target");
  assert.equal(LIVEOPS_CSS.includes("max-width: 960px"), true, "Includes mobile landscape responsive breakpoint");
  results.push("liveOpsStyles: idempotent injection & >=40px responsive rules");
}

function testMailboxModal(results: string[]): void {
  const doc = setupMockDocument();
  const nowMs = Date.parse("2026-12-04T07:00:00Z");

  let claimMailCalled: string | null = null;
  let claimAllCalled = 0;
  let selectedMailId: string | null = null;
  let markedReadId: string | null = null;
  let closedCount = 0;

  const modal = new MailboxModalUI({
    callbacks: {
      onClaimMail: (id) => { claimMailCalled = id; },
      onClaimAll: () => { claimAllCalled += 1; },
      onSelectMail: (id) => { selectedMailId = id; },
      onMarkRead: (id) => { markedReadId = id; },
      onClose: () => { closedCount += 1; },
    },
  });

  // 1. Empty state
  modal.show({ mails: [], nowMs, bagUsed: 10, bagCapacity: 40 });
  assert.equal(modal.isVisible(), true);
  assert.ok((modal.getRoot().textContent ?? "").includes("Hòm thư đang trống"));
  assert.equal((modal.getRoot().querySelector("#btn-mailbox-claim-all") as HTMLButtonElement).disabled, true);

  // 2. Populated mails: unread, expiry countdown, gold + items, partial claim & full bag
  const sampleMails: MailEntryView[] = [
    {
      id: "mail_1",
      sourceKind: "attendance",
      title: "Quà Điểm Danh Ngày 3",
      body: "Chúc mừng bạn đạt mốc Điểm Danh Ngày 3!",
      gold: 200,
      items: [
        { defId: "wpn_meadow_edge", qty: 1, enhanceLevel: 2 },
        { defId: "pot_hp", qty: 5 },
      ],
      claimedAttachmentIndices: [1], // pot_hp claimed, wpn_meadow_edge still in mail
      goldClaimed: true,
      readAt: null,
      claimedAt: null,
      expiresAt: "2026-12-07T07:00:00Z",
      createdAt: "2026-12-04T06:00:00Z",
    },
    {
      id: "mail_2",
      sourceKind: "giftcode",
      title: "Quà Gift Code Tân Thủ",
      body: "Phần thưởng từ mã PIXTEL2026.",
      gold: 300,
      items: [{ defId: "mat_prism_shard", qty: 4 }],
      claimedAttachmentIndices: [],
      goldClaimed: false,
      readAt: "2026-12-04T06:30:00Z",
      claimedAt: null,
      expiresAt: "2026-12-04T06:00:00Z", // expired
      createdAt: "2026-12-01T06:00:00Z",
    },
  ];

  modal.setState({
    mails: sampleMails,
    selectedMailId: "mail_1",
    nowMs,
    bagUsed: 40,
    bagCapacity: 40,
  });

  const root = modal.getRoot();
  const rootText = root.textContent ?? "";
  assert.equal(root.querySelector("#mailbox-unread-pill")?.textContent, "1 chưa đọc");
  assert.ok(rootText.includes("CHƯA ĐỌC"), "Unread badge rendered");
  assert.ok(rootText.includes("Còn 3 ngày 0 giờ"), "Expiry countdown rendered");
  assert.ok(rootText.includes(MAILBOX_FULL_BAG_WARNING), "Full-bag warning banner displayed");

  const reviewItems = Array.from(root.querySelectorAll("[data-review-def]"));
  const defIds = reviewItems.map((el) => el.getAttribute("data-review-def"));
  assert.equal(defIds.includes("wpn_meadow_edge"), true);
  assert.equal(defIds.includes("pot_hp"), true);
  assert.ok(ITEMS.wpn_meadow_edge && ITEMS.pot_hp);

  // Trigger partial claim warning explicitly and click Claim / Claim All / Select / Close
  modal.showPartialClaimWarning("Còn 1 trang bị trong thư.", "mail_1");
  assert.ok((root.querySelector("#mailbox-banner")?.textContent ?? "").includes(MAILBOX_FULL_BAG_WARNING));

  (root.querySelector('[data-claim-mail="mail_1"]') as HTMLButtonElement).click();
  assert.equal(claimMailCalled, "mail_1");

  (root.querySelector("#btn-mailbox-claim-all") as HTMLButtonElement).click();
  assert.equal(claimAllCalled, 1);

  (root.querySelector('[data-mail-select="mail_2"]') as HTMLButtonElement).click();
  assert.equal(selectedMailId, "mail_2");
  assert.equal(markedReadId, null, "Already read mail should not fire onMarkRead");
  assert.equal((root.querySelector('[data-claim-mail="mail_2"]') as HTMLButtonElement).disabled, true, "Expired mail claim disabled");

  // Select unread mail_1 -> triggers onMarkRead
  (root.querySelector('[data-mail-select="mail_1"]') as HTMLButtonElement).click();
  assert.equal(markedReadId, "mail_1");

  // Guest check
  modal.setState({ isGuest: true });
  assert.ok((root.textContent ?? "").includes("CẦN TÀI KHOẢN PIXTEL"));

  (root.querySelector("#btn-close-mailbox") as HTMLButtonElement).click();
  assert.equal(modal.isVisible(), false);
  assert.equal(closedCount, 1);

  assert.equal(doc.body.querySelectorAll("#modal-mailbox").length, 1);
  modal.destroy();
  assert.equal(doc.body.querySelectorAll("#modal-mailbox").length, 0);
  results.push("MailboxModalUI: empty, unread, expiry, full-bag/partial-claim warning, callbacks");
}

function testAttendanceModal(results: string[]): void {
  const doc = setupMockDocument();
  const claimedCalls: Array<{ dayIndex: number; kind: string }> = [];
  let redeemedCode = "";
  let openedEventFromAtt = 0;

  const days: AttendanceDayView[] = [
    {
      dayIndex: 1,
      title: "Ngày 1",
      status: "claimed",
      gold: 100,
      items: [{ defId: "pot_hp", qty: 3 }],
      claimedDateUtc7: "2026-12-02",
    },
    {
      dayIndex: 2,
      title: "Ngày 2",
      status: "catchup_available",
      gold: 150,
      items: [{ defId: "pot_stamina", qty: 3 }],
      catchupCostGold: 50,
    },
    {
      dayIndex: 3,
      title: "Ngày 3 · Vũ Khí Tân Thủ",
      status: "available",
      gold: 250,
      isMilestone: true,
      classPreviewNote: "Trượng Mầm Xanh cho Pháp Sư",
      items: [{ defId: "wpn_meadow_wand", qty: 1 }],
    },
    {
      dayIndex: 4,
      title: "Ngày 4",
      status: "locked_future",
      gold: 300,
      items: [{ defId: "mat_prism_shard", qty: 5 }],
    },
    {
      dayIndex: 5,
      title: "Ngày 5",
      status: "locked_future",
      gold: 350,
      items: [{ defId: "pot_tonic", qty: 2 }],
    },
    {
      dayIndex: 6,
      title: "Ngày 6",
      status: "locked_future",
      gold: 400,
      items: [{ defId: "mat_quartz_shard", qty: 4 }],
    },
    {
      dayIndex: 7,
      title: "Ngày 7 · Thần Binh Thạch Anh",
      status: "locked_future",
      gold: 800,
      isMilestone: true,
      classPreviewNote: "Quyền Trượng Tam Nguyên cho Pháp Sư",
      items: [{ defId: "wpn_chroma_scepter", qty: 1 }, { defId: "mat_amber_gem", qty: 2 }],
    },
  ];

  const modal = new AttendanceModalUI({
    initialState: {
      classId: "chroma_mage",
      serverDateUtc7: "2026-12-04",
      currentDayIndex: 3,
      unlockedDayIndex: 3,
      playerGold: 120,
      catchupCostGold: 50,
      days,
    },
    callbacks: {
      onClaimDay: (dayIndex, kind) => { claimedCalls.push({ dayIndex, kind }); },
      onRedeemGiftCode: (code) => { redeemedCode = code; },
      onOpenEventGiftCode: () => { openedEventFromAtt += 1; },
    },
  });

  modal.show();
  const root = modal.getRoot();
  assert.ok((root.querySelector("#att-server-date")?.textContent ?? "").includes("2026-12-04"));
  assert.equal(root.querySelectorAll("[data-att-day]").length, 7, "Renders all 7 days");
  assert.ok((root.textContent ?? "").includes("Pháp Sư Sắc Độ"), "Class-aware preview uses Chroma Mage Vietnamese name");
  assert.ok(root.querySelector('[data-review-def="wpn_meadow_wand"]'));
  assert.ok(root.querySelector('[data-review-def="wpn_chroma_scepter"]'));

  // Claim Day 3 daily
  (root.querySelector('[data-att-claim="3"]') as HTMLButtonElement).click();
  assert.deepEqual(claimedCalls[0], { dayIndex: 3, kind: "daily" });

  // Catch-up Day 2 opens confirmation prompt first
  (root.querySelector('[data-att-catchup="2"]') as HTMLButtonElement).click();
  const prompt = root.querySelector("#att-catchup-prompt");
  assert.ok(prompt, "Catch-up confirmation prompt must appear");
  assert.ok((prompt.textContent ?? "").includes("50 Vàng"));

  (root.querySelector("#btn-att-confirm-catchup") as HTMLButtonElement).click();
  assert.deepEqual(claimedCalls[1], { dayIndex: 2, kind: "catchup" });
  assert.equal(root.querySelector("#att-catchup-prompt"), null, "Prompt closes after confirmation");

  // Insufficient gold disables catchup confirm
  modal.setState({ playerGold: 10, pendingCatchupDay: 2 });
  assert.equal((root.querySelector("#btn-att-confirm-catchup") as HTMLButtonElement).disabled, true);
  (root.querySelector("#btn-att-cancel-catchup") as HTMLButtonElement).click();

  // Quick gift code + link to Event modal
  const inputEl = root.querySelector("#att-giftcode-input") as HTMLInputElement;
  inputEl.value = "  pixtel777  ";
  (root.querySelector("#btn-att-giftcode-submit") as HTMLButtonElement).click();
  assert.equal(redeemedCode, "PIXTEL777");

  (root.querySelector("#btn-att-goto-events") as HTMLButtonElement).click();
  assert.equal(openedEventFromAtt, 1);

  assert.equal(doc.body.querySelectorAll("#modal-attendance").length, 1);
  modal.destroy();
  results.push("AttendanceModalUI: 7-day UTC+7 grid, class-aware Day 3/7, catch-up prompt, quick gift code");
}

function testEventModal(results: string[]): void {
  const doc = setupMockDocument();
  const nowMs = Date.parse("2026-12-04T07:00:00Z");

  let claimedTask: { eventId: string; taskId: string } | null = null;
  let claimedMilestone: { eventId: string; milestoneId: string } | null = null;
  let boughtOffer: { eventId: string; offerId: string } | null = null;
  let redeemedCode = "";
  let openedMailbox = 0;

  const sampleEvent: ActiveEventView = {
    id: "ev_chroma_fest",
    title: "Lễ Hội Sắc Quang Rực Rỡ",
    subtitle: "Hoàn thành nhiệm vụ thực để nhận Cánh Hoa Sắc Quang!",
    bannerColor: "#4be8ff",
    startsAt: "2026-12-01T00:00:00+07:00",
    endsAt: "2026-12-10T23:59:59+07:00",
    enabled: true,
    currencyName: "Cánh Hoa Sắc Quang",
    currencyBalance: 85,
    points: 75,
    tasks: [
      {
        id: "t_kill",
        title: "Thanh Tẩy Bóng Nhiễu",
        actionKind: "kill_enemies",
        currentCount: 20,
        targetCount: 20,
        rewardCurrency: 30,
        rewardPoints: 40,
        claimed: false,
      },
      {
        id: "t_boss",
        title: "Hạ Boss Hầm Mỏ",
        actionKind: "defeat_boss",
        currentCount: 1,
        targetCount: 3,
        rewardCurrency: 60,
        rewardPoints: 80,
        claimed: false,
      },
    ],
    milestones: [
      {
        id: "ms_50",
        title: "Mốc 50 Điểm",
        pointsRequired: 50,
        rewards: { gold: 300, items: [{ defId: "pot_hp_greater", qty: 2 }] },
        claimed: false,
      },
      {
        id: "ms_150",
        title: "Mốc 150 Điểm",
        pointsRequired: 150,
        rewards: { gold: 800, items: [{ defId: "ev_prism_lantern", qty: 1, label: "Đèn Lồng Sắc Quang", rarity: "epic" }] },
        claimed: false,
      },
    ],
    shopItems: [
      {
        offerId: "shop_lantern",
        itemId: "ev_prism_lantern",
        itemName: "Đèn Lồng Sắc Quang",
        rarity: "epic",
        qty: 1,
        cost: 80,
        purchasedCount: 0,
        purchaseLimitPerUser: 1,
        globalRemainingStock: 50,
        eventOnly: true,
      },
      {
        offerId: "shop_soldout",
        itemId: "mat_prism_shard",
        qty: 5,
        cost: 20,
        purchasedCount: 2,
        purchaseLimitPerUser: 2,
      },
    ],
  };

  const modal = new EventModalUI({
    initialState: {
      playerLevel: 5,
      nowMs,
      event: sampleEvent,
    },
    callbacks: {
      onClaimTask: (eventId, taskId) => { claimedTask = { eventId, taskId }; },
      onClaimMilestone: (eventId, milestoneId) => { claimedMilestone = { eventId, milestoneId }; },
      onBuyShopOffer: (eventId, offerId) => { boughtOffer = { eventId, offerId }; },
      onRedeemGiftCode: (code) => { redeemedCode = code; },
      onOpenMailbox: () => { openedMailbox += 1; },
    },
  });

  modal.show();
  const root = modal.getRoot();
  const evText = root.textContent ?? "";
  assert.ok(evText.includes("Lễ Hội Sắc Quang Rực Rỡ"));
  assert.ok(evText.includes("Máy chủ tự đếm"));
  assert.ok((root.querySelector("#ev-countdown-pill")?.textContent ?? "").includes("Còn"));

  // Claim completed task & milestone
  (root.querySelector('[data-ev-claim-task="t_kill"]') as HTMLButtonElement).click();
  assert.deepEqual(claimedTask, { eventId: "ev_chroma_fest", taskId: "t_kill" });
  assert.equal((root.querySelector('[data-ev-claim-task="t_boss"]') as HTMLButtonElement).disabled, true);

  (root.querySelector('[data-ev-claim-milestone="ms_50"]') as HTMLButtonElement).click();
  assert.deepEqual(claimedMilestone, { eventId: "ev_chroma_fest", milestoneId: "ms_50" });
  assert.equal((root.querySelector('[data-ev-claim-milestone="ms_150"]') as HTMLButtonElement).disabled, true);

  // Buy available shop offer; sold-out offer is disabled
  (root.querySelector('[data-ev-buy-offer="shop_lantern"]') as HTMLButtonElement).click();
  assert.deepEqual(boughtOffer, { eventId: "ev_chroma_fest", offerId: "shop_lantern" });
  assert.equal((root.querySelector('[data-ev-buy-offer="shop_soldout"]') as HTMLButtonElement).disabled, true);

  // Gift code submission + rate-limit feedback + success pointing to Hòm Thư
  const codeInput = root.querySelector("#ev-giftcode-input") as HTMLInputElement;
  codeInput.value = " pixtel2026open ";
  (root.querySelector("#btn-ev-giftcode-submit") as HTMLButtonElement).click();
  assert.equal(redeemedCode, "PIXTEL2026OPEN");

  modal.setState({
    giftCodeFeedback: {
      kind: "rate_limited",
      message: "Bạn nhập sai quá nhiều lần.",
      retryAfterSec: 42,
    },
  });
  assert.ok((root.querySelector("#ev-giftcode-feedback")?.textContent ?? "").includes("42 giây"));

  modal.setState({
    giftCodeFeedback: {
      kind: "success",
      code: "PIXTEL2026OPEN",
      message: "Đổi mã PIXTEL2026OPEN thành công! Quà đã gửi vào Hòm Thư.",
      rewardsSummary: "350 Vàng + Mảnh Lăng Kính x3",
    },
  });
  assert.ok((root.querySelector("#ev-giftcode-feedback")?.textContent ?? "").includes("Hòm Thư"));
  (root.querySelector("#btn-ev-open-mailbox-code") as HTMLButtonElement).click();
  assert.equal(openedMailbox, 1);

  // Empty event still shows Gift Code panel
  modal.setState({ event: null });
  assert.ok(root.querySelector("#ev-giftcode-panel"), "Gift Code panel remains available without active event");
  assert.equal(doc.body.querySelectorAll("#modal-events").length, 1);
  modal.destroy();
  results.push("EventModalUI: banner, countdown, tasks, milestones, limited shop, gift code & rate-limit");
}


export function runPhase7UiTests(results: string[] = []): string[] {
  const prevDocument = (globalThis as { document?: unknown }).document;
  try {
    testStylesIdempotency(results);
    testMailboxModal(results);
    testAttendanceModal(results);
    testEventModal(results);
  } finally {
    if (prevDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      (globalThis as { document?: unknown }).document = prevDocument;
    }
  }
  return results;
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv.some((arg) => arg.includes("phase7UiTests"));

if (isDirectExecution) {
  const results = runPhase7UiTests();
  console.log("Phase 7 UI Tests PASSED:");
  for (const line of results) {
    console.log(` - ${line}`);
  }
}
