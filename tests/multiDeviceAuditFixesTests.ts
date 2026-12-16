import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import WebSocket from "ws";
import {
  getQueryApiOverride,
  getQueryWsOverride,
  setRuntimeApiOverride,
  validateApiOverrideUrl,
  validateWsOverrideUrl,
} from "../src/config/api";
import { GACHA_BANNERS } from "../src/data/gacha";
import { STARTER_WEAPON_BY_CLASS } from "../src/data/equipments";
import { createItemInstance } from "../src/data/items";
import type { SaveDataV2 } from "../src/data/types";
import { PixTelOpenWorldGame } from "../src/game";
import { AccountClient } from "../src/net/accountClient";
import { CoopClient, type WebSocketLike } from "../src/net/coopClient";
import { WS_PROTOCOL_VERSION, type PlayerNetSnapshot, type WsServerToClientMsg } from "../src/net/protocol";
import { VoiceChatManager } from "../src/net/voiceChatManager";
import { GachaSystem } from "../src/systems/gachaSystem";
import { MAX_STASH_SLOTS } from "../src/systems/inventorySystem";
import { sanitizeSaveData } from "../src/systems/saveSystem";
import {
  loadLiveWikiPage,
  renderChangelogHtml,
  type WikiChangelogPayload,
} from "../src/wiki/livePages";
import { mountWikiApp, escapeWikiHtml } from "../src/wiki/wikiApp";
import { startCoopServer } from "../server/coopServer";
import { InMemoryPlayerDataRepository } from "../server/inMemoryRepository";

// =============================================================================
// Suite 63: PIXTEL v4.6.3 Multi-Device Audit Regression Suite
// Covers Security Allowlist, Dual-Auth Bridge, Co-op Server & Client Resilience,
// Gacha/Altar/Save Data Safety, Skill CD/Forge Math, game.ts Guards,
// Responsive CSS Invariants, Wiki Changelog/Search/API, PWA & SEO v4.6.3.
// =============================================================================

async function waitUntil(pred: () => boolean, timeoutMs = 4000, label = "condition"): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (pred()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for ${label}`);
}

function makeRichMockCanvas(w = 480, h = 270): HTMLCanvasElement {
  return {
    width: w,
    height: h,
    style: {},
    addEventListener: () => {},
    removeEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }),
    getContext: () => ({
      fillStyle: "",
      strokeStyle: "",
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      imageSmoothingEnabled: false,
      lineWidth: 1,
      font: "",
      textAlign: "left",
      textBaseline: "alphabetic",
      shadowColor: "",
      shadowBlur: 0,
      fillRect: () => {},
      clearRect: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      arc: () => {},
      ellipse: () => {},
      fill: () => {},
      stroke: () => {},
      moveTo: () => {},
      lineTo: () => {},
      closePath: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
      rotate: () => {},
      drawImage: () => {},
      fillText: () => {},
      strokeText: () => {},
      measureText: (t: string) => ({ width: t.length * 6 }),
      createImageData: (iw: number, ih: number) => ({
        data: new Uint8ClampedArray(iw * ih * 4),
      }),
      getImageData: (_x: number, _y: number, iw: number, ih: number) => ({
        data: new Uint8ClampedArray(iw * ih * 4),
      }),
      putImageData: () => {},
    }),
  } as unknown as HTMLCanvasElement;
}

function makePeerSnap(over: Partial<PlayerNetSnapshot>): PlayerNetSnapshot {
  return {
    id: "p_peer",
    name: "PeerHero",
    isHost: false,
    classId: "chroma_mage",
    level: 10,
    x: 100,
    y: 100,
    aimAngle: 0,
    facing: 1,
    facingDir: "right",
    hp: 100,
    maxHp: 100,
    animState: "idle",
    attackKind: "slash_1",
    attackProgress: 0,
    shieldGuard: false,
    aegisActive: false,
    buffActive: false,
    chargePct: 0,
    walkTime: 0,
    equip: { helmet: null, armor: null, weapon: null, accessory: null },
    mapId: "town",
    ...over,
  };
}

// Lightweight headless DOM for behavioral Wiki tests (changelog post-render binder & sticky search)
const MINI_VOID_TAGS = new Set(["input", "meta", "link", "br", "hr", "img"]);

function decodeEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function parseTagAttrs(attrStr: string): [string, string][] {
  const out: [string, string][] = [];
  const re = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(attrStr)) !== null) {
    out.push([m[1], decodeEntities(m[2] ?? m[3] ?? m[4] ?? "")]);
  }
  return out;
}

class MiniEvent {
  defaultPrevented = false;
  cancelBubble = false;
  target: MiniEl | null = null;
  currentTarget: MiniEl | null = null;
  key = "";
  constructor(public readonly type: string, init: Partial<MiniEvent> = {}) {
    Object.assign(this, init);
  }
  preventDefault(): void {
    this.defaultPrevented = true;
  }
  stopPropagation(): void {
    this.cancelBubble = true;
  }
}

class MiniClassList {
  private readonly set = new Set<string>();
  constructor(private readonly el: MiniEl) {}
  sync(raw: string): void {
    this.set.clear();
    for (const part of raw.split(/\s+/)) if (part) this.set.add(part);
  }
  private flush(): void {
    const joined = Array.from(this.set).join(" ");
    if (joined) this.el._attrs.set("class", joined);
    else this.el._attrs.delete("class");
  }
  add(...names: string[]): void {
    for (const n of names) if (n) this.set.add(n);
    this.flush();
  }
  remove(...names: string[]): void {
    for (const n of names) this.set.delete(n);
    this.flush();
  }
  toggle(name: string, force?: boolean): boolean {
    const next = force !== undefined ? force : !this.set.has(name);
    if (next) this.set.add(name);
    else this.set.delete(name);
    this.flush();
    return next;
  }
  contains(name: string): boolean {
    return this.set.has(name);
  }
}

function matchesMiniSel(el: MiniEl, selector: string): boolean {
  const s = selector.trim();
  if (!s) return false;
  if (s.startsWith("#")) return el.id === s.slice(1);
  if (s.startsWith(".")) return el.classList.contains(s.slice(1));
  if (s.startsWith("[") && s.endsWith("]")) {
    const body = s.slice(1, -1);
    const eq = body.indexOf("=");
    if (eq === -1) return el._attrs.has(body.trim());
    const k = body.slice(0, eq).trim();
    const v = body.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    return el._attrs.get(k) === v;
  }
  return el.tagName.toLowerCase() === s.toLowerCase();
}

function serializeMiniEl(el: MiniEl): string {
  const tag = el.tagName.toLowerCase();
  const attrs = Array.from(el._attrs.entries())
    .map(([k, v]) => ` ${k}="${escapeWikiHtml(v)}"`)
    .join("");
  if (MINI_VOID_TAGS.has(tag)) return `<${tag}${attrs} />`;
  const inner =
    el._children.length > 0
      ? el._children.map(serializeMiniEl).join("")
      : tag === "style" || tag === "script"
        ? el._text
        : el._text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<${tag}${attrs}>${inner}</${tag}>`;
}

class MiniEl {
  readonly tagName: string;
  readonly _attrs = new Map<string, string>();
  readonly _children: MiniEl[] = [];
  readonly classList: MiniClassList;
  parentElement: MiniEl | null = null;
  _text = "";
  value = "";
  style: Record<string, string> = {};
  private readonly listeners = new Map<string, ((ev: MiniEvent) => void)[]>();

  constructor(tagName: string, private readonly doc: MiniDoc) {
    this.tagName = tagName.toUpperCase();
    this.classList = new MiniClassList(this);
  }
  get id(): string {
    return this._attrs.get("id") ?? "";
  }
  set id(v: string) {
    this._attrs.set("id", v);
  }
  get textContent(): string {
    return this._children.length === 0
      ? this._text
      : this._children.map((c) => c.textContent).join("");
  }
  set textContent(v: string) {
    this._children.length = 0;
    this._text = String(v ?? "");
  }
  get innerHTML(): string {
    return this._children.length === 0 ? this._text : this._children.map(serializeMiniEl).join("");
  }
  set innerHTML(html: string) {
    this._children.length = 0;
    this._text = "";
    const parsed = parseMiniHtml(String(html ?? ""), this, this.doc);
    this._children.push(...parsed.children);
    if (parsed.children.length === 0) this._text = parsed.text;
  }
  setAttribute(name: string, value: string): void {
    const str = String(value);
    this._attrs.set(name, str);
    if (name === "class") this.classList.sync(str);
    if (name === "value") this.value = str;
  }
  getAttribute(name: string): string | null {
    return this._attrs.has(name) ? this._attrs.get(name)! : null;
  }
  appendChild(child: MiniEl): MiniEl {
    child.parentElement = this;
    this._children.push(child);
    return child;
  }
  contains(other: MiniEl | null): boolean {
    let cur: MiniEl | null = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }
  closest(sel: string): MiniEl | null {
    let cur: MiniEl | null = this;
    while (cur) {
      if (matchesMiniSel(cur, sel)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelector(sel: string): MiniEl | null {
    return this.querySelectorAll(sel)[0] ?? null;
  }
  querySelectorAll(sel: string): MiniEl[] {
    const out: MiniEl[] = [];
    const walk = (n: MiniEl) => {
      for (const ch of n._children) {
        if (matchesMiniSel(ch, sel)) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out;
  }
  addEventListener(type: string, fn: (ev: MiniEvent) => void): void {
    const arr = this.listeners.get(type) ?? [];
    arr.push(fn);
    this.listeners.set(type, arr);
  }
  removeEventListener(type: string, fn: (ev: MiniEvent) => void): void {
    const arr = this.listeners.get(type);
    if (!arr) return;
    const idx = arr.indexOf(fn);
    if (idx >= 0) arr.splice(idx, 1);
  }
  dispatchEvent(ev: MiniEvent): void {
    if (!ev.target) ev.target = this;
    let cur: MiniEl | null = this;
    while (cur && !ev.cancelBubble) {
      ev.currentTarget = cur;
      for (const fn of [...(cur.listeners.get(ev.type) ?? [])]) fn(ev);
      cur = cur.parentElement;
    }
  }
  click(): void {
    this.dispatchEvent(new MiniEvent("click", { target: this }));
  }
  focus(): void {
    this.doc.activeElement = this;
  }
  select(): void {}
}

function parseMiniHtml(html: string, parent: MiniEl, doc: MiniDoc): { children: MiniEl[]; text: string } {
  const children: MiniEl[] = [];
  const stack: MiniEl[] = [parent];
  let topText = "";
  const tokenRe =
    /<!--[\s\S]*?-->|<\/([a-zA-Z][a-zA-Z0-9-]*)\s*>|<([a-zA-Z][a-zA-Z0-9-]*)([^>]*?)(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(html)) !== null) {
    const [, closeTag, openTag, rawAttrs, selfClose, textChunk] = m;
    if (closeTag) {
      if (stack.length > 1) stack.pop();
    } else if (openTag) {
      const el = doc.createElement(openTag);
      for (const [k, v] of parseTagAttrs(rawAttrs ?? "")) el.setAttribute(k, v);
      const curParent = stack[stack.length - 1]!;
      el.parentElement = curParent;
      if (curParent === parent) children.push(el);
      else curParent._children.push(el);
      if (!selfClose && !MINI_VOID_TAGS.has(openTag.toLowerCase())) stack.push(el);
    } else if (textChunk) {
      const decoded = decodeEntities(textChunk);
      const curParent = stack[stack.length - 1]!;
      if (curParent === parent) topText += decoded;
      else curParent._text += decoded;
    }
  }
  return { children, text: topText };
}

class MiniDoc {
  title = "";
  readyState = "complete";
  head: MiniEl;
  body: MiniEl;
  documentElement: MiniEl;
  activeElement: MiniEl | null = null;
  private readonly listeners = new Map<string, ((ev: MiniEvent) => void)[]>();
  constructor() {
    this.documentElement = new MiniEl("html", this);
    this.head = new MiniEl("head", this);
    this.body = new MiniEl("body", this);
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
  }
  createElement(tag: string): MiniEl {
    return new MiniEl(tag, this);
  }
  getElementById(id: string): MiniEl | null {
    return this.documentElement.querySelector(`#${id}`);
  }
  querySelector(sel: string): MiniEl | null {
    return this.documentElement.querySelector(sel);
  }
  querySelectorAll(sel: string): MiniEl[] {
    return this.documentElement.querySelectorAll(sel);
  }
  addEventListener(type: string, fn: (ev: MiniEvent) => void): void {
    const arr = this.listeners.get(type) ?? [];
    arr.push(fn);
    this.listeners.set(type, arr);
  }
  removeEventListener(type: string, fn: (ev: MiniEvent) => void): void {
    const arr = this.listeners.get(type);
    if (!arr) return;
    const idx = arr.indexOf(fn);
    if (idx >= 0) arr.splice(idx, 1);
  }
}

export async function runMultiDeviceAuditFixesTests(
  makeMockCanvas: () => unknown
): Promise<string> {
  // =========================================================================
  // 1. ?api= / ?ws= Host Allowlist Security (src/config/api.ts & src/main.ts)
  // =========================================================================
  {
    const publicHttpsCtx = {
      pageProtocol: "https:",
      pageHostname: "pixtel.pages.dev",
      pageOrigin: "https://pixtel.pages.dev",
    };
    const loopbackCtx = {
      pageProtocol: "http:",
      pageHostname: "127.0.0.1",
      pageOrigin: "http://127.0.0.1:4173",
    };

    // Reject arbitrary external hosts on both public HTTPS and loopback
    assert.equal(validateApiOverrideUrl("https://evil.tld", publicHttpsCtx), "", "Rejects https://evil.tld on public HTTPS");
    assert.equal(validateApiOverrideUrl("https://evil.tld/api", publicHttpsCtx), "", "Rejects https://evil.tld/api on public HTTPS");
    assert.equal(validateApiOverrideUrl("https://evil.tld", loopbackCtx), "", "Rejects https://evil.tld on loopback");
    assert.equal(validateWsOverrideUrl("wss://evil.tld", publicHttpsCtx), "", "Rejects wss://evil.tld on public HTTPS");
    assert.equal(validateWsOverrideUrl("wss://evil.tld/ws", loopbackCtx), "", "Rejects wss://evil.tld on loopback");

    // Reject loopback targets when served from public HTTPS
    assert.equal(validateApiOverrideUrl("https://127.0.0.1", publicHttpsCtx), "", "Rejects https://127.0.0.1 on public HTTPS");
    assert.equal(validateApiOverrideUrl("http://127.0.0.1:8787", publicHttpsCtx), "", "Rejects http://127.0.0.1:8787 on public HTTPS");
    assert.equal(validateWsOverrideUrl("wss://127.0.0.1:8787", publicHttpsCtx), "", "Rejects wss://127.0.0.1:8787 on public HTTPS");
    assert.equal(validateWsOverrideUrl("ws://localhost:8787", publicHttpsCtx), "", "Rejects ws://localhost:8787 on public HTTPS");

    // Reject userinfo, protocol-relative, control chars, and wildcard allowlist entries
    assert.equal(
      validateApiOverrideUrl("https://user:pass@pixtel.pages.dev", publicHttpsCtx),
      "",
      "Rejects userinfo credentials in ?api="
    );
    assert.equal(validateApiOverrideUrl("//evil.tld", publicHttpsCtx), "", "Rejects protocol-relative //evil.tld");
    assert.equal(
      validateApiOverrideUrl("https://sub.evil.tld", { ...publicHttpsCtx, allowedHosts: ["*.evil.tld", "*"] }),
      "",
      "Rejects wildcard allowedHosts entries"
    );

    // Permit loopback overrides strictly on loopback pages
    assert.equal(
      validateApiOverrideUrl("http://127.0.0.1:8787/", loopbackCtx),
      "http://127.0.0.1:8787",
      "Permits http://127.0.0.1:8787 on loopback page"
    );
    assert.equal(
      validateApiOverrideUrl("http://localhost:8787/api", loopbackCtx),
      "http://localhost:8787",
      "Permits http://localhost:8787 on loopback page"
    );
    assert.equal(
      validateWsOverrideUrl("ws://127.0.0.1:8787/", loopbackCtx),
      "ws://127.0.0.1:8787",
      "Permits ws://127.0.0.1:8787 on loopback page"
    );
    assert.equal(
      validateWsOverrideUrl("ws://[::1]:8787", loopbackCtx),
      "ws://[::1]:8787",
      "Permits ws://[::1]:8787 on loopback page"
    );

    // Permit same-origin & relative paths on public HTTPS
    assert.equal(
      validateApiOverrideUrl("https://pixtel.pages.dev/backend", publicHttpsCtx),
      "https://pixtel.pages.dev/backend",
      "Permits same-origin HTTPS ?api= override"
    );
    assert.equal(
      validateApiOverrideUrl("/proxy/api", publicHttpsCtx),
      "https://pixtel.pages.dev/proxy",
      "Permits same-origin relative ?api= path"
    );
    assert.equal(
      validateWsOverrideUrl("wss://pixtel.pages.dev/ws", publicHttpsCtx),
      "wss://pixtel.pages.dev/ws",
      "Permits same-origin WSS ?ws= override"
    );
    assert.equal(
      validateWsOverrideUrl("/coop", publicHttpsCtx),
      "wss://pixtel.pages.dev/coop",
      "Permits same-origin relative ?ws= path"
    );

    // Permit explicit non-wildcard allowedHosts
    assert.equal(
      validateApiOverrideUrl("https://staging.pixtel.example", {
        ...publicHttpsCtx,
        allowedHosts: ["staging.pixtel.example"],
      }),
      "https://staging.pixtel.example",
      "Permits explicit non-wildcard allowedHosts API target"
    );
    assert.equal(
      validateWsOverrideUrl("wss://staging.pixtel.example/ws", {
        ...publicHttpsCtx,
        allowedHosts: ["staging.pixtel.example"],
      }),
      "wss://staging.pixtel.example/ws",
      "Permits explicit non-wildcard allowedHosts WS target"
    );

    // Query helper enforcement
    assert.equal(
      getQueryApiOverride("?api=https://evil.tld", publicHttpsCtx),
      "",
      "getQueryApiOverride blocks https://evil.tld"
    );
    assert.equal(
      getQueryWsOverride("?ws=wss://evil.tld", publicHttpsCtx),
      "",
      "getQueryWsOverride blocks wss://evil.tld"
    );
    assert.equal(
      getQueryApiOverride("?api=http://127.0.0.1:9999", loopbackCtx),
      "http://127.0.0.1:9999",
      "getQueryApiOverride permits loopback on loopback"
    );
    assert.equal(
      getQueryWsOverride("?ws=ws://127.0.0.1:9999", loopbackCtx),
      "ws://127.0.0.1:9999",
      "getQueryWsOverride permits loopback WS on loopback"
    );

    const mainSrc = fs.readFileSync(path.resolve("src/main.ts"), "utf8");
    assert.ok(
      mainSrc.includes('validateWsOverrideUrl(params.get("ws"))'),
      "src/main.ts routes ?ws= through validateWsOverrideUrl"
    );
    assert.ok(
      mainSrc.includes("remoteTokenProvider") && mainSrc.includes("remoteActive"),
      "src/main.ts bridges remote onboarding tokens to Gateway & Cloud subsystems"
    );
  }

  // =========================================================================
  // 2 & 3. AccountClient ?api= Routing, Dual-Auth Bridge, Co-op Server Security,
  // Idempotent join_room, Grace hostName, & /api/health Alias
  // =========================================================================
  {
    const prevNpmVer = process.env.npm_package_version;
    delete process.env.npm_package_version;
    const repo = new InMemoryPlayerDataRepository();
    const srv = await startCoopServer(0, "127.0.0.1", {
      repository: repo,
      onboardingAuthMemoryOnly: true,
      coopRejoinGraceMs: 25_000,
    });
    if (prevNpmVer !== undefined) process.env.npm_package_version = prevNpmVer;

    const apiBase = `http://127.0.0.1:${srv.port}`;
    const wsUrl = `ws://127.0.0.1:${srv.port}`;
    const prevWin = globalThis.window;
    const prevOverride = setRuntimeApiOverride("");
    const socketsToClose: WebSocket[] = [];

    const openWs = async (): Promise<{ ws: WebSocket; msgs: WsServerToClientMsg[] }> => {
      const ws = new WebSocket(wsUrl);
      socketsToClose.push(ws);
      const msgs: WsServerToClientMsg[] = [];
      ws.on("message", (d) => {
        try {
          msgs.push(JSON.parse(String(d)) as WsServerToClientMsg);
        } catch {
          // ignore
        }
      });
      await new Promise<void>((res, rej) => {
        ws.once("open", () => res());
        ws.once("error", rej);
      });
      return { ws, msgs };
    };

    try {
      // 3a. /api/health alias + v4.6.3 fallback version when npm_package_version unset
      const apiHealthRes = await fetch(`${apiBase}/api/health`);
      assert.equal(apiHealthRes.status, 200, "GET /api/health returns HTTP 200");
      const apiHealthJson = (await apiHealthRes.json()) as {
        service: string;
        status: string;
        version: string;
      };
      assert.equal(apiHealthJson.service, "pixtel-game-server", "/api/health returns service name");
      assert.equal(apiHealthJson.status, "ok", "/api/health returns status ok");
      assert.equal(apiHealthJson.version, "4.6.3", "/api/health falls back to version 4.6.3 when npm_package_version unset");

      const healthzJson = (await (await fetch(`${apiBase}/healthz`)).json()) as {
        service: string;
        status: string;
        version: string;
      };
      assert.deepEqual(apiHealthJson, healthzJson, "/api/health matches /healthz payload");

      // 2a. AccountClient dedicated ?api= override routing
      (globalThis as Record<string, unknown>).window = {
        ...(typeof prevWin === "object" && prevWin ? prevWin : {}),
        location: {
          href: `http://127.0.0.1:4173/?api=${encodeURIComponent(apiBase)}`,
          origin: "http://127.0.0.1:4173",
          protocol: "http:",
          hostname: "127.0.0.1",
          pathname: "/",
          search: `?api=${encodeURIComponent(apiBase)}`,
        },
      };
      const dedicatedAccount = new AccountClient({ fetchFn: fetch });
      assert.equal(
        dedicatedAccount.isConfigured,
        false,
        "AccountClient routes away from Supabase (isConfigured=false) when dedicated ?api= override is active"
      );
      const customAuthClient = new AccountClient({
        authClient: {
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
        } as never,
        fetchFn: fetch,
      });
      assert.equal(
        customAuthClient.isConfigured,
        true,
        "AccountClient preserves isConfigured=true when explicit authClient is injected"
      );
      const regAccount = await dedicatedAccount.register(
        "dedicated_audit@pixtel.test",
        "DedicatedAuditHero",
        "StrongPass1234!"
      );
      assert.ok(regAccount && regAccount.username === "DedicatedAuditHero", "AccountClient.register routes to dedicated ?api= server");
      const dedToken = await dedicatedAccount.accessToken();
      assert.ok(dedToken && dedToken.length > 8, "Dedicated AccountClient returns live access token");
      const dedMe = await fetch(`${apiBase}/api/me`, {
        headers: { Authorization: `Bearer ${dedToken}` },
      });
      assert.equal(dedMe.status, 200, "Dedicated AccountClient token authenticates against /api/me");
      dedicatedAccount.dispose();
      customAuthClient.dispose();

      // 2b. Onboarding-to-Gateway dual-auth token bridge
      const obRegRes = await fetch(`${apiBase}/api/v1/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "ob_bridge@pixtel.test",
          username: "ObBridgeHero",
          password: "StrongPass1234!",
        }),
      });
      assert.equal(obRegRes.status, 201, "Onboarding /api/v1/auth/register creates user");
      const obRegJson = (await obRegRes.json()) as {
        session: { token: string; accountId: string; username: string; kind: string };
      };
      assert.equal(obRegJson.session.kind, "user", "Onboarding session is kind='user'");
      const obUserToken = obRegJson.session.token;

      const obGuestRes = await fetch(`${apiBase}/api/v1/auth/guest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId: "dev_audit_guest_001" }),
      });
      assert.equal(obGuestRes.status, 200, "Onboarding /api/v1/auth/guest creates guest");
      const obGuestJson = (await obGuestRes.json()) as {
        session: { token: string; kind: string };
      };
      const obGuestToken = obGuestJson.session.token;

      // Onboarding "user" token works on /api/me & seeds player role
      const obMeRes = await fetch(`${apiBase}/api/me`, {
        headers: { Authorization: `Bearer ${obUserToken}` },
      });
      assert.equal(obMeRes.status, 200, "Onboarding user token authenticates on /api/me via dual-auth bridge");
      const seededProfile = repo.profiles.get(obRegJson.session.accountId);
      assert.ok(seededProfile, "Dual-auth bridge seeds onboarding user into InMemoryPlayerDataRepository");
      assert.equal(
        repo.roles.get(obRegJson.session.accountId),
        "player",
        "Bridged onboarding user is strictly seeded with 'player' role"
      );

      // Onboarding "guest" token stays 401 on /api/me
      const guestMeRes = await fetch(`${apiBase}/api/me`, {
        headers: { Authorization: `Bearer ${obGuestToken}` },
      });
      assert.equal(guestMeRes.status, 401, "Onboarding guest token stays blocked (401) on /api/me");

      // Onboarding "user" token stays 403 on admin routes
      const obAdminRes = await fetch(`${apiBase}/api/admin/me`, {
        headers: { Authorization: `Bearer ${obUserToken}` },
      });
      assert.ok(
        obAdminRes.status === 401 || obAdminRes.status === 403,
        `Bridged onboarding user cannot access /api/admin/me (got ${obAdminRes.status})`
      );

      // Onboarding "user" token joins WS Gateway cleanly, while guest token receives gateway_error
      const gwUser = await openWs();
      gwUser.ws.send(
        JSON.stringify({
          op: "gateway_join",
          protocolVersion: WS_PROTOCOL_VERSION,
          serverId: "aethel-1",
          mapId: "town",
          accessToken: obUserToken,
        })
      );
      await waitUntil(
        () => gwUser.msgs.some((m) => m.op === "gateway_ready" || m.op === "gateway_error"),
        4000,
        "gateway_join response for onboarding user"
      );
      assert.ok(
        gwUser.msgs.some((m) => m.op === "gateway_ready"),
        "Onboarding user token joins Game Gateway cleanly (gateway_ready)"
      );

      const gwGuest = await openWs();
      gwGuest.ws.send(
        JSON.stringify({
          op: "gateway_join",
          protocolVersion: WS_PROTOCOL_VERSION,
          serverId: "aethel-1",
          mapId: "town",
          accessToken: obGuestToken,
        })
      );
      await waitUntil(
        () => gwGuest.msgs.some((m) => m.op === "gateway_ready" || m.op === "gateway_error"),
        4000,
        "gateway_join response for onboarding guest"
      );
      assert.ok(
        gwGuest.msgs.some((m) => m.op === "gateway_error"),
        "Onboarding guest token is rejected on Game Gateway (gateway_error)"
      );

      // 3b. Co-op Server Host-only relay enforcement (revive_denied / revive_player / world_state spoof drop)
      const hostPeer = await openWs();
      const guestA = await openWs();
      const guestB = await openWs();
      hostPeer.ws.send(JSON.stringify({ op: "create_room", name: "RelayHost", isPublic: false }));
      await waitUntil(() => hostPeer.msgs.some((m) => m.op === "room_ready"), 4000, "relay host room_ready");
      const hostReady = hostPeer.msgs.find((m) => m.op === "room_ready") as Extract<
        WsServerToClientMsg,
        { op: "room_ready" }
      >;
      const relayRoom = hostReady.roomCode;

      guestA.ws.send(JSON.stringify({ op: "join_room", roomCode: relayRoom, name: "SpoofGuestA" }));
      guestB.ws.send(JSON.stringify({ op: "join_room", roomCode: relayRoom, name: "VictimGuestB" }));
      await waitUntil(() => guestA.msgs.some((m) => m.op === "room_ready"), 4000, "guestA room_ready");
      await waitUntil(() => guestB.msgs.some((m) => m.op === "room_ready"), 4000, "guestB room_ready");
      const guestBId = (
        guestB.msgs.find((m) => m.op === "room_ready") as Extract<WsServerToClientMsg, { op: "room_ready" }>
      ).clientId;

      // GuestA attempts to spoof host-only packets, followed by a benign ping barrier
      guestA.ws.send(
        JSON.stringify({
          op: "relay",
          packet: { type: "revive_player", targetId: guestBId, reviverName: "Spoofer" },
        })
      );
      guestA.ws.send(
        JSON.stringify({
          op: "relay",
          packet: { type: "revive_denied", reviverId: guestBId, targetId: guestBId, remainingSec: 99 },
        })
      );
      guestA.ws.send(
        JSON.stringify({
          op: "relay",
          packet: { type: "world_state", mapId: "town", time: 1, enemies: [], resources: [] },
        })
      );
      guestA.ws.send(
        JSON.stringify({
          op: "relay",
          packet: { type: "ping", ts: 463001 },
        })
      );
      await waitUntil(
        () =>
          guestB.msgs.some(
            (m) => m.op === "relay" && (m.packet as { type?: string; ts?: number }).type === "ping" && (m.packet as { ts?: number }).ts === 463001
          ),
        4000,
        "guestB ping synchronization barrier"
      );

      const spoofedAtB = guestB.msgs.filter(
        (m) =>
          m.op === "relay" &&
          ["revive_player", "revive_denied", "world_state"].includes((m.packet as { type?: string }).type ?? "")
      );
      assert.equal(
        spoofedAtB.length,
        0,
        `Server dropped all non-host spoofed revive/world_state relay packets (received ${spoofedAtB.length})`
      );

      // Legitimate Host relay of revive_player & revive_denied IS delivered to GuestB
      hostPeer.ws.send(
        JSON.stringify({
          op: "relay",
          packet: { type: "revive_player", targetId: guestBId, reviverName: "RelayHost" },
        })
      );
      hostPeer.ws.send(
        JSON.stringify({
          op: "relay",
          packet: { type: "revive_denied", reviverId: guestBId, targetId: guestBId, remainingSec: 12 },
        })
      );
      await waitUntil(
        () =>
          guestB.msgs.some((m) => m.op === "relay" && (m.packet as { type?: string }).type === "revive_player") &&
          guestB.msgs.some((m) => m.op === "relay" && (m.packet as { type?: string }).type === "revive_denied"),
        4000,
        "host legitimate revive relay delivery"
      );

      // 3c. Idempotent duplicate join_room on sole host (room survives, resumed: true)
      const soleHost = await openWs();
      soleHost.ws.send(JSON.stringify({ op: "create_room", name: "SoleHost", isPublic: false }));
      await waitUntil(() => soleHost.msgs.some((m) => m.op === "room_ready"), 4000, "soleHost create_room");
      const soleCode = (
        soleHost.msgs.find((m) => m.op === "room_ready") as Extract<WsServerToClientMsg, { op: "room_ready" }>
      ).roomCode;
      soleHost.msgs.length = 0;

      soleHost.ws.send(JSON.stringify({ op: "join_room", roomCode: soleCode, name: "SoleHostAgain" }));
      await waitUntil(() => soleHost.msgs.some((m) => m.op === "room_ready"), 4000, "soleHost idempotent join_room");
      const dupReady = soleHost.msgs.find((m) => m.op === "room_ready") as Extract<
        WsServerToClientMsg,
        { op: "room_ready" }
      >;
      assert.equal(dupReady.roomCode, soleCode, "Idempotent duplicate join_room keeps exact roomCode");
      assert.equal(dupReady.isHost, true, "Idempotent duplicate join_room keeps Host status");
      assert.equal(dupReady.resumed, true, "Idempotent duplicate join_room replies resumed=true");
      assert.equal(dupReady.memberCount, 1, "Sole-host room keeps memberCount=1");
      assert.equal(srv.rooms.has(soleCode), true, "Sole-host room is NOT self-deleted on duplicate join_room");

      // 3d. list_rooms preserves Host seat.name during 25s grace window
      const graceHost = await openWs();
      const graceGuest = await openWs();
      const browserPeer = await openWs();
      graceHost.ws.send(JSON.stringify({ op: "create_room", name: "DragonHost", isPublic: true }));
      await waitUntil(() => graceHost.msgs.some((m) => m.op === "room_ready"), 4000, "graceHost create_room");
      const graceCode = (
        graceHost.msgs.find((m) => m.op === "room_ready") as Extract<WsServerToClientMsg, { op: "room_ready" }>
      ).roomCode;
      graceGuest.ws.send(JSON.stringify({ op: "join_room", roomCode: graceCode, name: "BraveGuest" }));
      await waitUntil(() => graceGuest.msgs.some((m) => m.op === "room_ready"), 4000, "graceGuest join_room");

      // Unexpected Host drop -> enters 25s reservedSeats grace while Guest remains inside
      graceHost.ws.close();
      await waitUntil(
        () => {
          const rm = srv.rooms.get(graceCode);
          return Boolean(rm && rm.members.size === 1 && rm.reservedSeats.size === 1);
        },
        4000,
        "graceHost enters 25s grace window"
      );

      browserPeer.ws.send(JSON.stringify({ op: "list_rooms" }));
      await waitUntil(() => browserPeer.msgs.some((m) => m.op === "rooms_list"), 4000, "rooms_list during grace");
      const roomListMsg = browserPeer.msgs.find((m) => m.op === "rooms_list") as Extract<
        WsServerToClientMsg,
        { op: "rooms_list" }
      >;
      const listedGraceRoom = roomListMsg.rooms.find((r) => r.roomCode === graceCode);
      assert.ok(listedGraceRoom, "Public room stays visible in list_rooms while Host is in 25s grace");
      assert.equal(
        listedGraceRoom?.hostName,
        "DragonHost",
        `list_rooms preserves Host seat.name during 25s grace (got '${listedGraceRoom?.hostName}')`
      );
    } finally {
      for (const s of socketsToClose) {
        try {
          s.close();
        } catch {
          // ignore
        }
      }
      setRuntimeApiOverride(prevOverride);
      (globalThis as Record<string, unknown>).window = prevWin;
      await srv.close();
    }
  }

  // =========================================================================
  // 4. CoopClient Terminal WS Error Ghost Cleanup & VoiceChatManager ICE Guard
  // =========================================================================
  {
    // 4a. CoopClient terminal WS { op: "error" } ghost cleanup
    let activeMockSock: WebSocketLike | null = null;
    const leftPeers: string[] = [];
    const switchedRooms: Array<[string, string]> = [];
    const coop = new CoopClient(
      {
        onStatusChange: () => {},
        onPacket: () => {},
        onPeerJoined: () => {},
        onPeerLeft: (id) => leftPeers.push(id),
        onRoomSwitched: (from, to) => switchedRooms.push([from, to]),
      },
      () => {
        const sock: WebSocketLike = {
          readyState: 1,
          send: (raw: string) => {
            const parsed = JSON.parse(raw) as { op?: string };
            if (parsed.op === "join_room") {
              setTimeout(() => {
                sock.onmessage?.({
                  data: JSON.stringify({
                    op: "room_ready",
                    roomCode: "GHOST1",
                    clientId: "p_me",
                    isHost: false,
                    hostId: "p_host",
                    memberCount: 3,
                    memberIds: ["p_me", "p_host", "p_ally"],
                  }),
                });
              }, 5);
            }
          },
          close: () => {
            sock.readyState = 3;
          },
          onopen: null,
          onmessage: null,
          onerror: null,
          onclose: null,
        };
        activeMockSock = sock;
        setTimeout(() => sock.onopen?.({}), 2);
        return sock;
      },
      { disableCloudRelay: true, disablePeerJs: true }
    );

    await coop.joinRoom("GHOST1", { mode: "ws", playerName: "GhostTest", wsUrl: "ws://127.0.0.1:8787" });
    assert.equal(coop.roomCode, "GHOST1", "CoopClient entered mock room GHOST1");
    assert.equal(coop.hostId, "p_host", "CoopClient tracked room hostId");

    // Deliver terminal WS error -> must evict all stale ghost peers & reset room state
    activeMockSock!.onmessage?.({
      data: JSON.stringify({ op: "error", message: "Phòng đã đóng." }),
    });
    assert.equal(coop.roomCode, "", "Terminal WS error clears roomCode");
    assert.equal(coop.hostId, "", "Terminal WS error clears hostId");
    assert.equal(coop.isHost, false, "Terminal WS error resets isHost");
    assert.equal(coop.status, "error", "Terminal WS error transitions status to error");
    assert.ok(leftPeers.includes("p_host") && leftPeers.includes("p_ally"), "Terminal WS error emits onPeerLeft for every ghost teammate");
    assert.equal(leftPeers.includes("p_me"), false, "Terminal WS error does not emit onPeerLeft for localId");
    assert.deepEqual(switchedRooms[switchedRooms.length - 1], ["GHOST1", ""], "Terminal WS error notifies onRoomSwitched(prevCode, '')");
    coop.disconnect();

    // 4b. VoiceChatManager preserves "new" / "connecting" ICE handshakes & restarts only dead PCs
    const prevRTC = (globalThis as Record<string, unknown>).RTCPeerConnection;
    const createdPcs: Array<{
      connectionState: string;
      signalingState: string;
      closed: boolean;
      close: () => void;
    }> = [];

    class MockRTCPeerConnection {
      connectionState = "new";
      signalingState = "stable";
      closed = false;
      onicecandidate: unknown = null;
      ontrack: unknown = null;
      onconnectionstatechange: unknown = null;
      constructor() {
        createdPcs.push(this);
      }
      addTrack() {}
      addTransceiver() {}
      async createOffer() {
        return { type: "offer", sdp: "v=0-mock-offer" };
      }
      async setLocalDescription() {}
      close() {
        this.closed = true;
        this.connectionState = "closed";
      }
    }

    (globalThis as Record<string, unknown>).RTCPeerConnection = MockRTCPeerConnection;
    try {
      const mockCoop = {
        localId: "a_initiator",
        isConnected: true,
        send: () => {},
      } as unknown as CoopClient;
      const vc = new VoiceChatManager(mockCoop, { onStateChange: () => {} });
      vc.joined = true;

      // Initial voice_state creates PC #1 in "new" state
      vc.handleVoiceStatePacket({
        type: "voice_state",
        playerId: "z_responder",
        joined: true,
        muted: false,
        deafened: false,
        speaking: false,
      });
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(createdPcs.length, 1, "Initial voice_state creates exactly 1 RTCPeerConnection");
      assert.equal(createdPcs[0]!.closed, false, "PC #1 starts open in 'new' state");

      // Repeated voice_state while "new" must NOT tear down handshake!
      vc.handleVoiceStatePacket({
        type: "voice_state",
        playerId: "z_responder",
        joined: true,
        muted: false,
        deafened: false,
        speaking: true,
      });
      assert.equal(createdPcs.length, 1, "voice_state while 'new' preserves in-flight ICE handshake");
      assert.equal(createdPcs[0]!.closed, false, "PC #1 is not closed during 'new'");

      // Repeated voice_state while "connecting" must NOT tear down handshake!
      createdPcs[0]!.connectionState = "connecting";
      vc.handleVoiceStatePacket({
        type: "voice_state",
        playerId: "z_responder",
        joined: true,
        muted: true,
        deafened: false,
        speaking: false,
      });
      assert.equal(createdPcs.length, 1, "voice_state while 'connecting' preserves active ICE negotiation");
      assert.equal(createdPcs[0]!.closed, false, "PC #1 is not closed during 'connecting'");

      // Transition to "failed" -> must tear down & recreate PC #2
      createdPcs[0]!.connectionState = "failed";
      vc.handleVoiceStatePacket({
        type: "voice_state",
        playerId: "z_responder",
        joined: true,
        muted: false,
        deafened: false,
        speaking: false,
      });
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(createdPcs[0]!.closed, true, "Failed PC #1 is closed cleanly");
      assert.equal(createdPcs.length, 2, "Failed PC triggers fresh RTCPeerConnection #2");

      // Transition PC #2 to "disconnected" -> also restarts cleanly
      createdPcs[1]!.connectionState = "disconnected";
      vc.handleVoiceStatePacket({
        type: "voice_state",
        playerId: "z_responder",
        joined: true,
        muted: false,
        deafened: false,
        speaking: false,
      });
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(createdPcs[1]!.closed, true, "Disconnected PC #2 is closed cleanly");
      assert.equal(createdPcs.length, 3, "Disconnected PC triggers fresh RTCPeerConnection #3");
    } finally {
      (globalThis as Record<string, unknown>).RTCPeerConnection = prevRTC;
    }
  }

  // =========================================================================
  // 5. Gacha Full-Bag Protection, Class Altar 80/80 Stash Overflow & Save 96 Cap
  // =========================================================================
  {
    const prevDoc = globalThis.document;
    (globalThis as Record<string, unknown>).document = {
      activeElement: null,
      fullscreenElement: null,
      createElement: () => makeRichMockCanvas(),
      querySelector: () => null,
    };
    try {
      const toasts: string[] = [];
      const game = new PixTelOpenWorldGame(makeMockCanvas() as HTMLCanvasElement, {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: (msg) => toasts.push(msg),
        onBossVictory: () => {},
      });
      game.startNewGame("prism_knight", false, "VaultGuardHero", false);

      // 5a. GachaSystem.roll() 1x & 5x full-bag protection with freed key-stack accounting
      const banner = GACHA_BANNERS[0]!;
      const gacha = new GachaSystem();
      game.inv.bag.length = 0;
      // Fill bagCapacity - 1 slots with non-stacking equipment, plus 1 stack of 2 keys -> bag is FULL (availableSlots = 0)
      for (let i = 0; i < game.inv.bagCapacity - 1; i++) {
        game.inv.bag.push(createItemInstance("wpn_starter", 1, 0));
      }
      game.inv.bag.push(createItemInstance(banner.keyItemId, 2, 0));
      assert.equal(game.inv.bag.length, game.inv.bagCapacity, "Bag is completely full");

      const blocked1x = gacha.roll(banner.id, 1, game.inv);
      assert.equal(blocked1x.ok, false, "1x Gacha roll refused when bag full & key stack has qty=2 (0 freed slots)");
      assert.equal(blocked1x.outcomes.length, 0, "Refused 1x Gacha roll produces 0 outcomes");
      assert.equal(game.inv.countItem(banner.keyItemId), 2, "Refused 1x roll consumes 0 keys");
      assert.equal(gacha.totalRolls, 0, "Refused 1x roll advances 0 totalRolls");
      assert.equal(gacha.pityEpic[banner.id] ?? 0, 0, "Refused 1x roll advances 0 pityEpic");
      assert.equal(gacha.pityLegend[banner.id] ?? 0, 0, "Refused 1x roll advances 0 pityLegend");

      // Set key stack to qty=1 while bag is full -> consuming 1 key frees 1 slot -> 1x succeeds!
      game.inv.bag[game.inv.bag.length - 1]!.qty = 1;
      const freed1x = gacha.roll(banner.id, 1, game.inv);
      assert.equal(freed1x.ok, true, "1x Gacha roll succeeds on full bag when consuming the exact 1-key stack frees 1 slot");
      assert.equal(freed1x.outcomes.length, 1, "Freed-slot 1x Gacha roll yields 1 outcome");
      assert.equal(game.inv.countItem(banner.keyItemId), 0, "Freed-slot 1x roll consumes exactly 1 key");

      // 5x roll with 3 free slots + 1 stack of 6 keys (freedKeySlots = 0, available = 3 < 5) -> refused!
      const gacha5 = new GachaSystem();
      game.inv.bag.length = 0;
      for (let i = 0; i < game.inv.bagCapacity - 4; i++) {
        game.inv.bag.push(createItemInstance("wpn_starter", 1, 0));
      }
      game.inv.bag.push(createItemInstance(banner.keyItemId, 6, 0)); // bag.length = cap - 3 -> 3 free slots
      const blocked5x = gacha5.roll(banner.id, 5, game.inv);
      assert.equal(blocked5x.ok, false, "5x Gacha roll refused with 3 free slots & 6 keys (0 freed key stacks)");
      assert.equal(game.inv.countItem(banner.keyItemId), 6, "Refused 5x roll consumes 0 keys");
      assert.equal(gacha5.totalRolls, 0, "Refused 5x roll preserves 0 totalRolls/pity");
      assert.equal(gacha5.pityEpic[banner.id] ?? 0, 0, "Refused 5x roll preserves 0 pityEpic");

      // 5x roll with 4 free slots + 1 stack of 5 keys (freedKeySlots = 1, available = 5 >= 5) -> succeeds!
      game.inv.bag.length = 0;
      for (let i = 0; i < game.inv.bagCapacity - 5; i++) {
        game.inv.bag.push(createItemInstance("wpn_starter", 1, 0));
      }
      game.inv.bag.push(createItemInstance(banner.keyItemId, 5, 0)); // bag.length = cap - 4 -> 4 free + 1 freed = 5
      const ok5x = gacha5.roll(banner.id, 5, game.inv);
      assert.equal(ok5x.ok, true, "5x Gacha roll succeeds when 4 free slots + 1 freed key stack = 5 slots");
      assert.equal(ok5x.outcomes.length, 5, "5x Gacha roll yields 5 outcomes");
      assert.equal(game.inv.countItem(banner.keyItemId), 0, "5x Gacha roll consumes all 5 keys");

      // 5b. Class Altar 80/80 bag overflow into Personal Stash & full-storage abort
      game.inv.bagCapacity = 80;
      game.inv.bag.length = 0;
      game.inv.stash.length = 0;
      const knightWeapon = createItemInstance(STARTER_WEAPON_BY_CLASS.prism_knight, 1, 0);
      game.inv.equipment.weapon = knightWeapon;
      for (let i = 0; i < 80; i++) {
        game.inv.bag.push(createItemInstance("wpn_starter", 1, 0));
      }
      assert.equal(game.inv.bag.length, 80, "Bag filled to 80/80");
      assert.equal(game.inv.countIncompatibleEquipped("chroma_mage"), 1, "Detects 1 incompatible weapon for class switch");

      game.switchClassInTown("chroma_mage");
      assert.equal(game.player.classId, "chroma_mage", "Class Altar switches cleanly at 80/80 bag when Personal Stash has room");
      assert.ok(
        game.inv.stash.some((it) => it.uid === knightWeapon.uid),
        "Unequipped Prism Knight weapon safely overflowed into Personal Stash (zero data loss)"
      );

      // Now fill BOTH 80/80 bag AND 80/80 stash, equip a Mage-only weapon, and attempt switch -> must abort cleanly!
      const mageWeapon = createItemInstance(STARTER_WEAPON_BY_CLASS.chroma_mage, 1, 0);
      game.inv.equipment.weapon = mageWeapon;
      while (game.inv.bag.length < 80) game.inv.bag.push(createItemInstance("wpn_starter", 1, 0));
      while (game.inv.stash.length < MAX_STASH_SLOTS) game.inv.stash.push(createItemInstance("wpn_starter", 1, 0));
      toasts.length = 0;
      game.switchClassInTown("prism_knight");
      assert.equal(game.player.classId, "chroma_mage", "Class Altar aborts cleanly when both 80/80 bag and 80/80 stash are full");
      assert.equal(game.inv.equipment.weapon?.uid, mageWeapon.uid, "Equipped weapon untouched when class switch aborts");
      assert.ok(
        toasts.some((t) => t.includes("Túi đồ và Rương cá nhân đã đầy")),
        "Full-storage Class Altar abort displays clear Vietnamese warning toast"
      );

      // 5c. MAX_SAVED_ITEMS >= 96 save headroom
      const baseSave = game.saveSys.load() ?? ({} as SaveDataV2);
      const rawOverCap: Record<string, unknown> = {
        ...baseSave,
        version: 3,
        bagCapacity: 80,
        bag: Array.from({ length: 88 }, () => createItemInstance("wpn_starter", 1, 0)),
        stash: Array.from({ length: 88 }, () => createItemInstance("wpn_starter", 1, 0)),
      };
      const sanitized = sanitizeSaveData(rawOverCap);
      assert.ok(sanitized, "sanitizeSaveData accepts valid v3 save payload");
      assert.equal(sanitized!.bag.length, 88, "sanitizeSaveData preserves 88 bag items (MAX_SAVED_ITEMS >= 96 headroom)");
      assert.equal(sanitized!.stash?.length, 88, "sanitizeSaveData preserves 88 stash items (MAX_SAVED_ITEMS >= 96 headroom)");

      const saveSysSrc = fs.readFileSync(path.resolve("src/systems/saveSystem.ts"), "utf8");
      const capMatch = saveSysSrc.match(/const MAX_SAVED_ITEMS\s*=\s*(\d+)/);
      assert.ok(capMatch && Number(capMatch[1]) >= 96, `saveSystem.ts MAX_SAVED_ITEMS >= 96 (got ${capMatch?.[1]})`);
    } finally {
      (globalThis as Record<string, unknown>).document = prevDoc;
    }
  }

  // =========================================================================
  // 6. skillCdPct / 100 Across HUD, MobileTouchUI, InventoryModal & Forge Math
  // =========================================================================
  {
    const hudSrc = fs.readFileSync(path.resolve("src/ui/HUD.ts"), "utf8");
    const touchSrc = fs.readFileSync(path.resolve("src/ui/MobileTouchUI.ts"), "utf8");
    const invSrc = fs.readFileSync(path.resolve("src/ui/InventoryModal.ts"), "utf8");
    const forgeSrc = fs.readFileSync(path.resolve("src/ui/ForgeModal.ts"), "utf8");
    const gachaModalSrc = fs.readFileSync(path.resolve("src/ui/GachaModal.ts"), "utf8");

    const unscaledCdRe = /1\s*\+\s*(?:\(p\.skillCdPct[^)]*\)|p\.skillCdPct)(?!\s*(?:\/\s*100|\|\||\?\?))/;
    const scaledCdRe = /1\s*\+\s*(?:\(p\.skillCdPct[^)]*\)|p\.skillCdPct)\s*\/\s*100/g;

    for (const [label, src, expectedCount] of [
      ["src/ui/HUD.ts", hudSrc, 2],
      ["src/ui/MobileTouchUI.ts", touchSrc, 1],
      ["src/ui/InventoryModal.ts", invSrc, 2],
    ] as const) {
      assert.equal(unscaledCdRe.test(src), false, `${label} has zero unscaled '1 + p.skillCdPct' without / 100`);
      const matches = src.match(scaledCdRe) ?? [];
      assert.ok(
        matches.length >= expectedCount,
        `${label} scales skillCdPct by / 100 at all ${expectedCount} UI sites (found ${matches.length})`
      );
    }

    assert.equal(
      forgeSrc.includes("CD -${curSt.skillCdPct}%") || forgeSrc.includes("-${nextSt.skillCdPct}%"),
      false,
      "ForgeModal.ts removed double-minus 'CD --X%' template"
    );
    assert.ok(
      forgeSrc.includes("fmtCdPct") && forgeSrc.includes("pendingForgeTab") && forgeSrc.includes('aria-selected'),
      "ForgeModal.ts uses signed fmtCdPct, deterministic pendingForgeTab & aria-selected tab sync"
    );
    assert.equal(
      /setTimeout\s*\([^)]*forge-tab-craft/.test(gachaModalSrc),
      false,
      "GachaModal.ts removed brittle setTimeout(..., 20) forge craft-tab hack"
    );
  }

  // =========================================================================
  // 7. src/game.ts Behavioral & Static Invariants
  // =========================================================================
  {
    const prevDoc = globalThis.document;
    const prevWin = globalThis.window;
    const keydownHandlers: Array<(e: Record<string, unknown>) => void> = [];

    (globalThis as Record<string, unknown>).document = {
      activeElement: null,
      fullscreenElement: null,
      createElement: () => makeRichMockCanvas(),
      querySelector: () => null,
    };
    (globalThis as Record<string, unknown>).window = {
      ...(typeof prevWin === "object" && prevWin ? prevWin : {}),
      innerWidth: 960,
      innerHeight: 540,
      addEventListener: (ev: string, fn: (e: Record<string, unknown>) => void) => {
        if (ev === "keydown") keydownHandlers.push(fn);
      },
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    };

    try {
      // 7a. Post-host-migration revive_player & non-host revive_denied spoof guard
      const guestToasts: string[] = [];
      const guest = new PixTelOpenWorldGame(makeMockCanvas() as HTMLCanvasElement, {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: (m) => guestToasts.push(m),
        onBossVictory: () => {},
      });
      guest.startNewGame("chroma_ranger", false, "MigratedGuest", false);
      guest.coop.status = "connected";
      guest.coop.isHost = false;
      guest.coop.hostId = "p_new_host";
      guest.coop.localId = "p_me";
      guest.remotePlayers.set("p_new_host", {
        snap: makePeerSnap({ id: "p_new_host", name: "MigratedHost", isHost: false }), // stale pre-migration isHost=false!
        renderX: guest.player.x,
        renderY: guest.player.y,
        cachedEquip: {},
        equipSig: "",
        lastSeen: 0,
      });
      guest.remotePlayers.set("p_impostor", {
        snap: makePeerSnap({ id: "p_impostor", name: "Impostor", isHost: false }),
        renderX: guest.player.x,
        renderY: guest.player.y,
        cachedEquip: {},
        equipSig: "",
        lastSeen: 0,
      });

      const handlePkt = (
        g: PixTelOpenWorldGame,
        fromId: string,
        pkt: unknown
      ) =>
        (g as unknown as { _handleNetPacket: (from: string, p: unknown) => void })._handleNetPacket(
          fromId,
          pkt
        );

      // Impostor revive_player is ignored
      guest.player.downed = true;
      guest.player.hp = 0;
      handlePkt(guest, "p_impostor", {
        type: "revive_player",
        targetId: "p_me",
        reviverName: "Impostor",
      });
      assert.equal(guest.player.downed, true, "Non-host revive_player packet is ignored");

      // Post-host-migration revive_player from coop.hostId succeeds even when snap.isHost is stale false!
      handlePkt(guest, "p_new_host", {
        type: "revive_player",
        targetId: "p_me",
        reviverName: "MigratedHost",
      });
      assert.equal(guest.player.downed, false, "Post-host-migration revive_player from coop.hostId revives local player");
      assert.ok(guest.player.hp > 0, "Revived player receives positive HP");

      // Non-host revive_denied spoof rejected in connected Co-op context
      guest.time = 100;
      guestToasts.length = 0;
      handlePkt(guest, "p_impostor", {
        type: "revive_denied",
        reviverId: "p_me",
        targetId: "p_ally",
        remainingSec: 25,
      });
      assert.equal(guest.getReviveCooldownRemaining(), 0, "Spoofed non-host revive_denied is dropped in live Co-op room");
      assert.equal(guestToasts.length, 0, "Spoofed non-host revive_denied shows zero toasts");

      // Legitimate host revive_denied accepted
      handlePkt(guest, "p_new_host", {
        type: "revive_denied",
        reviverId: "p_me",
        targetId: "p_ally",
        remainingSec: 17,
      });
      assert.equal(guest.getReviveCooldownRemaining(), 17, "Legitimate host revive_denied updates revive cooldown");
      assert.ok(guestToasts.length >= 1, "Legitimate host revive_denied displays feedback toast");

      // 7b. Host -> Guest dungeon exit pill clear
      const hostSent: unknown[] = [];
      const host = new PixTelOpenWorldGame(makeMockCanvas() as HTMLCanvasElement, {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: () => {},
        onBossVictory: () => {},
      });
      host.startNewGame("prism_knight", false, "DungeonHost", false);
      host.coop.status = "connected";
      host.coop.isHost = true;
      host.coop.hostId = "p_new_host";
      host.coop.localId = "p_new_host";
      host.coop.send = ((pkt: unknown) => {
        hostSent.push(pkt);
      }) as typeof host.coop.send;

      const activeSyncedState = {
        runId: "run_audit_01",
        dungeonId: "pixel_outskirts_crypt" as const,
        difficulty: "easy" as const,
        hardcore: false,
        seed: 46301,
        privateInstanceId: "inst_audit_01",
        currentRoomIndex: 0,
        totalRooms: 3,
        status: "active" as const,
        teamLivesRemaining: 2,
        initialTeamLives: 3,
        shisaSpawnedThisRun: false,
        shisaSpawn: null,
        partyMemberIds: ["p_new_host", "p_me"],
      };
      host.syncedDungeonState = { ...activeSyncedState };
      guest.syncedDungeonState = { ...activeSyncedState };
      host.exitDungeonRun(false);
      assert.equal(host.syncedDungeonState, null, "Host exitDungeonRun(false) clears syncedDungeonState");
      const exitPkt = hostSent.find(
        (p) => (p as { type?: string }).type === "dungeon_state"
      ) as { type: "dungeon_state"; state: { status: string; privateInstanceId: string | null; teamLivesRemaining: number } } | undefined;
      assert.ok(exitPkt, "Host exitDungeonRun(false) broadcasts terminal dungeon_state packet");
      assert.equal(exitPkt!.state.status, "failed", "Voluntary exit broadcasts status='failed'");
      assert.equal(exitPkt!.state.privateInstanceId, null, "Voluntary exit broadcasts privateInstanceId=null");
      assert.ok(exitPkt!.state.teamLivesRemaining >= 1, "Voluntary exit preserves teamLivesRemaining >= 1");

      guestToasts.length = 0;
      handlePkt(guest, "p_new_host", exitPkt);
      assert.equal(guest.activeDungeonRun, null, "Guest clears activeDungeonRun on Host voluntary exit");
      assert.equal(guest.syncedDungeonState, null, "Guest clears syncedDungeonState (hiding #hud-dungeon-pill)");
      assert.equal(guest.activeShisaEntity, null, "Guest clears activeShisaEntity on Host voluntary exit");
      assert.ok(
        guestToasts.some((t) => t.includes("Chủ phòng đã rời Hầm Ngục")),
        "Guest displays voluntary-exit info toast instead of defeat wipe toast"
      );

      // 7c. ?cinema=1 Dojo guard
      const cinemaGame = new PixTelOpenWorldGame(makeMockCanvas() as HTMLCanvasElement, {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: () => {},
        onBossVictory: () => {},
      });
      cinemaGame.cinemaMode = true;
      cinemaGame.startNewGame("prism_knight", true, "CinemaHero", true);
      assert.equal(cinemaGame.inTutorialDojo, false, "cinemaMode blocks auto-entering Tutorial Dojo in startNewGame");
      assert.equal(cinemaGame.tutorialActive, false, "cinemaMode keeps tutorialActive=false in startNewGame");
      cinemaGame.enterTutorialDojo();
      assert.equal(cinemaGame.inTutorialDojo, false, "cinemaMode blocks direct enterTutorialDojo()");

      // 7d. pendingForgeTab deterministic handoff
      cinemaGame.setModal("forge", { tab: "craft" });
      assert.equal(cinemaGame.pendingForgeTab, "craft", 'setModal("forge", { tab: "craft" }) stores pendingForgeTab');
      cinemaGame.setModal(null);
      assert.equal(cinemaGame.pendingForgeTab, null, "Closing modal clears pendingForgeTab");

      // 7e. e.repeat KeyE & modal toggle hotkey guards (real _bindInputs keydown listener!)
      keydownHandlers.length = 0;
      const keyGame = new PixTelOpenWorldGame(makeMockCanvas() as HTMLCanvasElement, {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: () => {},
        onBossVictory: () => {},
      });
      keyGame.startNewGame("prism_knight", false, "HotkeyHero", false);
      keyGame.running = true;
      keyGame.activeModal = null;
      assert.ok(keydownHandlers.length >= 1, "_bindInputs registered keydown handler");
      const fireKey = (code: string, repeat: boolean) => {
        for (const h of keydownHandlers) {
          h({
            code,
            repeat,
            ctrlKey: false,
            metaKey: false,
            altKey: false,
            preventDefault: () => {},
          });
        }
      };

      // Modal hotkey with repeat=true must be ignored
      fireKey("KeyI", true);
      assert.equal(keyGame.activeModal, null, "KeyI with e.repeat=true does not open inventory");
      fireKey("KeyI", false);
      assert.equal(keyGame.activeModal, "inventory", "KeyI with e.repeat=false opens inventory");
      fireKey("KeyI", true);
      assert.equal(keyGame.activeModal, "inventory", "Held KeyI with e.repeat=true does not flicker-close inventory");
      fireKey("Escape", true);
      assert.equal(keyGame.activeModal, "inventory", "Held Escape with e.repeat=true is ignored");
      fireKey("Escape", false);
      assert.equal(keyGame.activeModal, null, "Fresh Escape with e.repeat=false closes inventory");

      // KeyE with repeat=true must NOT cast skill (or burn [E2] recast on hold!)
      keyGame.player.skillCd = 0;
      fireKey("KeyE", true);
      assert.equal(keyGame.player.skillCd, 0, "KeyE with e.repeat=true does not trigger [E] skill or [E2] recast");
      fireKey("KeyE", false);
      assert.ok(keyGame.player.skillCd > 0, "Fresh KeyE with e.repeat=false triggers [E] skill cleanly");
    } finally {
      (globalThis as Record<string, unknown>).document = prevDoc;
      (globalThis as Record<string, unknown>).window = prevWin;
    }

    // 7f. Static src/game.ts invariants: 100% CRLF (0 LF-only lines) & 0 Math.hypot(
    const gameSrc = fs.readFileSync(path.resolve("src/game.ts"), "utf8");
    const lfOnlyLines = gameSrc.split("\n").filter((l) => !l.endsWith("\r")).length - 1;
    assert.equal(lfOnlyLines, 0, `src/game.ts preserves 100% CRLF (0 LF-only lines, got ${lfOnlyLines})`);
    assert.equal(gameSrc.includes("Math.hypot("), false, "src/game.ts keeps 0 Math.hypot(");
  }

  // =========================================================================
  // 8. Responsive CSS & ClassSelect Guards
  // =========================================================================
  {
    const hudCss = fs.readFileSync(path.resolve("src/ui/hudPreGameRedesign.css"), "utf8");
    const styleCss = fs.readFileSync(path.resolve("style.css"), "utf8");
    const modalsCss = fs.readFileSync(path.resolve("src/ui/modalsRedesign.css"), "utf8");
    const adminCss = fs.readFileSync(path.resolve("src/admin/admin.css"), "utf8");
    const wikiStylesSrc = fs.readFileSync(path.resolve("src/wiki/wikiStyles.ts"), "utf8");
    const classSelectSrc = fs.readFileSync(path.resolve("src/ui/ClassSelect.ts"), "utf8");

    // Right-thumb arc position: absolute preserved via :not(.touch-arc-btn):not(.touch-atk-btn):not(.touch-ptt-pill)
    assert.ok(
      hudCss.includes(
        "#mobile-touch-layer [data-touch-target]:not(.touch-arc-btn):not(.touch-atk-btn):not(.touch-ptt-pill)"
      ),
      "hudPreGameRedesign.css preserves position: absolute on right-thumb combat arc & PTT buttons"
    );

    // Narrow <= 385px portrait touch zones
    assert.ok(
      hudCss.includes("@media (max-width: 385px) and (orientation: portrait)") &&
        hudCss.includes("width: calc(44vw - 6px);") &&
        hudCss.includes("width: 184px;"),
      "hudPreGameRedesign.css scales <= 385px portrait touch joystick & action zones cleanly"
    );

    // ?cinema=1 specificity guard in both style.css & hudPreGameRedesign.css
    assert.ok(
      hudCss.includes("body.cinema-mode.is-tutorial-dojo #hud-layer #hud-tutorial-banner") &&
        styleCss.includes("body.cinema-mode.is-tutorial-dojo #hud-layer #hud-tutorial-banner"),
      "?cinema=1 beats body.is-tutorial-dojo #hud-layer #hud-tutorial-banner specificity"
    );

    // #modal-auth / .ob-modal-box landscape scroll
    assert.ok(
      styleCss.includes(".ob-confirm-box") &&
        styleCss.includes("max-height: calc(100dvh - 16px);") &&
        styleCss.includes("overflow-y: auto;") &&
        styleCss.includes("@media (max-height: 480px)") &&
        styleCss.includes("#modal-auth.modal-backdrop"),
      "style.css makes #modal-auth / .ob-modal-box scrollable on short Mobile Landscape viewports"
    );

    // Tablet Portrait 960px unification across Login/Loading/ClassSelect
    const portrait960Matches = styleCss.match(/@media\s*\(max-width:\s*960px\)\s*and\s*\(orientation:\s*portrait\)/g) ?? [];
    assert.ok(
      portrait960Matches.length >= 3,
      `style.css unifies Login, Loading & ClassSelect Portrait queries to 960px (found ${portrait960Matches.length})`
    );
    assert.equal(
      /@media\s*\(max-width:\s*720px\)\s*and\s*\(orientation:\s*portrait\)/.test(styleCss),
      false,
      "style.css has zero stale 720px portrait breakpoints"
    );
    assert.ok(
      classSelectSrc.includes("shellRect.width <= 960"),
      "ClassSelect.ts aligns portrait skill popover threshold to <= 960px"
    );

    // Hero Profile calling card wrap & narrow grid reflow + collapsed wmap sidebar guard
    assert.ok(
      /\.prf-card-main\s*\{[^}]*flex-wrap:\s*wrap;/s.test(modalsCss) &&
        /\.prf-honor-col\s*\{[^}]*flex:\s*1\s+1\s+100%;/s.test(modalsCss) &&
        modalsCss.includes("@media (max-width: 440px)") &&
        modalsCss.includes("visibility: hidden;") &&
        modalsCss.includes("pointer-events: none;"),
      "modalsRedesign.css enforces .prf-card-main wrap, narrow profile grids & hidden collapsed wmap sidebar"
    );

    // Admin mobile banner wrap & >= 44px secondary targets
    assert.ok(
      adminCss.includes("overflow-wrap: anywhere;") &&
        adminCss.includes(".details-staff summary") &&
        adminCss.includes(".auth-card a"),
      "admin.css wraps mobile .banner and keeps .details-staff summary & .auth-card a >= 44px"
    );

    // Zero backdrop-filter CSS property declarations across all stylesheets
    for (const [label, css] of [
      ["style.css", styleCss],
      ["src/ui/hudPreGameRedesign.css", hudCss],
      ["src/ui/modalsRedesign.css", modalsCss],
      ["src/admin/admin.css", adminCss],
      ["src/wiki/wikiStyles.ts", wikiStylesSrc],
    ] as const) {
      assert.equal(
        /backdrop-filter\s*:/i.test(css),
        false,
        `${label} contains 0 backdrop-filter declarations`
      );
    }
  }

  // =========================================================================
  // 9. Wiki #changelog Binding/XSS/Sticky Search/Dynamic API, SW, Manifest, SEO
  // =========================================================================
  {
    // 9a. XSS-safe inline markdown & styled toolbar markup in renderChangelogHtml
    const sampleChangelog: WikiChangelogPayload = {
      schemaVersion: 1,
      sourceFile: "DEV_LOG.md",
      latestDate: "2026-12-16",
      latestVersion: "v4.6.3",
      totalEntries: 2,
      versions: [
        { versionGroup: "v4.6", count: 1, latestDate: "2026-12-16" },
        { versionGroup: "v4.5", count: 1, latestDate: "2026-12-10" },
      ],
      entries: [
        {
          id: "cl-1",
          rawTimestamp: "2026-12-16 14:00 (UTC+7)",
          date: "2026-12-16",
          time: "14:00",
          timezone: "UTC+7",
          author: "AuditTeam",
          title: "Fix `skillCdPct` & **critical security** <script>alert(1)</script>",
          commitOrBranch: "main (abc1234)",
          commitNotes: [],
          stage: "Phase `v4.6.3` **Hardening**",
          version: "v4.6.3",
          versionGroup: "v4.6",
          highlights: [
            "Sanitize **<img src=x onerror=alert(1)>** and `<svg onload=alert(2)>` safely",
            "Restore **right-thumb arc** via `:not(.touch-arc-btn)`",
          ],
          bullets: [],
          files: ["src/config/api.ts"],
          filesText: "src/config/api.ts",
          verified: "Passed `npm test` **151/151**",
          handoff: "Check `public/sw.js` **v4.6.3**",
          nextSteps: "",
        },
        {
          id: "cl-2",
          rawTimestamp: "2026-12-10 10:00 (UTC+7)",
          date: "2026-12-10",
          time: "10:00",
          timezone: "UTC+7",
          author: "OldTeam",
          title: "Legacy v4.5 Balance Update",
          commitOrBranch: "main (def5678)",
          commitNotes: [],
          stage: "v4.5",
          version: "v4.5.0",
          versionGroup: "v4.5",
          highlights: ["Adjusted dungeon drop rates"],
          bullets: [],
          files: ["src/data/lootTables.ts"],
          filesText: "src/data/lootTables.ts",
          verified: "PASS",
          handoff: "",
          nextSteps: "",
        },
      ],
    };

    const renderedCl = renderChangelogHtml({
      status: "live",
      payload: sampleChangelog,
    });
    assert.ok(renderedCl.includes("<code>skillCdPct</code>"), "Changelog inline markdown renders `code` tags");
    assert.ok(renderedCl.includes("<strong>critical security</strong>"), "Changelog inline markdown renders **bold** tags");
    assert.ok(renderedCl.includes("<code>:not(.touch-arc-btn)</code>"), "Changelog highlights render inline code");
    assert.equal(renderedCl.includes("<script>"), false, "Changelog escapes raw <script> XSS payload");
    assert.equal(renderedCl.includes("<img "), false, "Changelog escapes <img onerror=...> inside **bold**");
    assert.equal(renderedCl.includes("<svg "), false, "Changelog escapes <svg onload=...> inside `code`");
    assert.ok(
      renderedCl.includes("wiki-changelog-filter-panel") &&
        renderedCl.includes("wiki-changelog-toolbar") &&
        renderedCl.includes("wiki-version-pills") &&
        renderedCl.includes("wiki-filter-pill"),
      "renderChangelogHtml outputs styled filter panel, toolbar & version pills classes"
    );

    // 9b. Behavioral Wiki #changelog post-render WeakMap binding & sticky search dismissal via mountWikiApp
    const miniDoc = new MiniDoc();
    const mountRoot = miniDoc.createElement("div");
    mountRoot.id = "wiki-app";
    miniDoc.body.appendChild(mountRoot);

    const hashListeners: Array<() => void> = [];
    const miniWin = {
      location: { hash: "#changelog" },
      innerWidth: 390,
      innerHeight: 844,
      scrollTo: () => {},
      addEventListener: (type: string, fn: () => void) => {
        if (type === "hashchange") hashListeners.push(fn);
      },
      removeEventListener: (type: string, fn: () => void) => {
        if (type === "hashchange") {
          const i = hashListeners.indexOf(fn);
          if (i >= 0) hashListeners.splice(i, 1);
        }
      },
    };
    const fakeCatalog = {
      schemaVersion: 1,
      generatedAt: "2026-12-16T00:00:00Z",
      counts: {
        items: 1,
        equipment: 1,
        classes: 1,
        enemies: 1,
        bosses: 1,
        maps: 1,
        elements: 1,
        reactions: 0,
        recipes: 0,
        quests: 0,
        lore: 0,
        gachaBanners: 0,
        sets: 0,
      },
      items: [],
      classes: [],
      enemies: [
        {
          id: "boss_warden",
          name: "Aegis Warden",
          vnName: "Thủ Vệ Hộ Vệ",
          isBoss: true,
          tier: 1,
          hp: 1000,
          atk: 20,
          biome: "meadow",
        },
      ],
      maps: [],
      elements: [],
      reactions: [],
      recipes: [],
      quests: [],
      lore: [],
      gachaBanners: [],
      sets: [],
    };

    const wikiFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("wiki-changelog.json")) {
        // Delay slightly so any premature queueMicrotask binder would have missed DOM insertion!
        await new Promise((r) => setTimeout(r, 15));
        return new Response(JSON.stringify(sampleChangelog), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify(fakeCatalog), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const app = mountWikiApp({
      doc: miniDoc as unknown as Document,
      win: miniWin as unknown as Window,
      fetchImpl: wikiFetch,
      apiBase: "",
      onRouteMeta: () => {},
    });
    assert.ok(app, "mountWikiApp mounts cleanly into headless MiniDoc");

    await waitUntil(
      () => Boolean(miniDoc.querySelector("[data-changelog-search]") && miniDoc.querySelector("[data-changelog-version]")),
      3000,
      "async #changelog render"
    );

    const clSearch = miniDoc.querySelector("[data-changelog-search]")!;
    const clSelect = miniDoc.querySelector("[data-changelog-version]")!;
    const clCount = miniDoc.querySelector("[data-changelog-count]")!;
    assert.ok(clCount.textContent.includes("2 / 2"), "Initial #changelog shows 2 / 2 entries");

    // Typing into [data-changelog-search] filters list via post-render WeakMap binder
    clSearch.value = "Legacy";
    clSearch.dispatchEvent(new MiniEvent("input", { target: clSearch }));
    assert.ok(clCount.textContent.includes("1 / 2"), "Post-render [data-changelog-search] live-filters to 1 / 2");

    // Reset search & click v4.6 pill -> filters to 1 / 2 and syncs select + .is-active
    clSearch.value = "";
    clSearch.dispatchEvent(new MiniEvent("input", { target: clSearch }));
    assert.ok(clCount.textContent.includes("2 / 2"), "Clearing changelog search restores 2 / 2");

    const v46Pill = miniDoc.querySelector('[data-version-filter="v4.6"]')!;
    assert.ok(v46Pill, "v4.6 version filter pill rendered");
    v46Pill.click();
    assert.ok(clCount.textContent.includes("1 / 2"), "Clicking [data-version-filter='v4.6'] filters to 1 / 2");
    assert.equal(clSelect.value, "v4.6", "Clicking version pill syncs <select data-changelog-version>");
    assert.equal(v46Pill.classList.contains("is-active"), true, "Clicked version pill has .is-active");

    // Changing <select> back to v4.5 syncs .is-active pill & list
    clSelect.value = "v4.5";
    clSelect.dispatchEvent(new MiniEvent("change", { target: clSelect }));
    const v45Pill = miniDoc.querySelector('[data-version-filter="v4.5"]')!;
    assert.equal(v45Pill.classList.contains("is-active"), true, "<select> change syncs .is-active onto v4.5 pill");
    assert.equal(v46Pill.classList.contains("is-active"), false, "<select> change clears .is-active from v4.6 pill");

    // Sticky search dismissal: clearing query even with non-"all" category & navigating both hide dropdown
    const searchResultsEl = miniDoc.getElementById("wiki-search-results")!;
    app!.setSearchQuery("warden", "enemies");
    assert.equal(searchResultsEl.classList.contains("hidden"), false, "Search dropdown opens for non-empty query");
    app!.setSearchQuery("", "enemies");
    assert.equal(
      searchResultsEl.classList.contains("hidden"),
      true,
      "Clearing search query dismisses #wiki-search-results even when category !== 'all'"
    );
    app!.setSearchQuery("warden", "all");
    assert.equal(searchResultsEl.classList.contains("hidden"), false, "Search dropdown re-opens for query");
    app!.navigate("home");
    assert.equal(
      searchResultsEl.classList.contains("hidden"),
      true,
      "Navigating route dismisses sticky #wiki-search-results dropdown"
    );
    app!.destroy();

    // 9c. Dynamic getApiBase() in livePages.ts & wikiApp.ts
    const prevWinForApi = globalThis.window;
    const prevApiOverride = setRuntimeApiOverride("");
    try {
      (globalThis as Record<string, unknown>).window = {
        ...(typeof prevWinForApi === "object" && prevWinForApi ? prevWinForApi : {}),
        location: {
          href: "http://127.0.0.1:4173/wiki/",
          origin: "http://127.0.0.1:4173",
          protocol: "http:",
          hostname: "127.0.0.1",
          pathname: "/wiki/",
          search: "",
        },
      };
      setRuntimeApiOverride("http://127.0.0.1:49876");
      let fetchedUrl = "";
      await loadLiveWikiPage("codes", {
        fetchImpl: async (url) => {
          fetchedUrl = String(url);
          return new Response(JSON.stringify({ codes: [] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        },
      });
      assert.equal(
        fetchedUrl,
        "http://127.0.0.1:49876/api/giftcodes/public",
        `loadLiveWikiPage resolves dynamic getApiBase() at request time (fetched ${fetchedUrl})`
      );
    } finally {
      setRuntimeApiOverride(prevApiOverride);
      (globalThis as Record<string, unknown>).window = prevWinForApi;
    }

    // 9d. Static Wiki, SW, Manifest & SEO v4.6.3 checks
    const wikiAppSrc = fs.readFileSync(path.resolve("src/wiki/wikiApp.ts"), "utf8");
    const livePagesSrc = fs.readFileSync(path.resolve("src/wiki/livePages.ts"), "utf8");
    assert.ok(
      wikiAppSrc.includes('import { getApiBase } from "../config/api"') &&
        !wikiAppSrc.includes("import { API_BASE }") &&
        !wikiAppSrc.includes("queueMicrotask(() => bindChangelogInteractions"),
      "wikiApp.ts uses dynamic getApiBase() and post-render WeakMap binder (no premature queueMicrotask)"
    );
    assert.ok(
      livePagesSrc.includes('import { getApiBase } from "../config/api"') &&
        !livePagesSrc.includes("import { API_BASE }"),
      "livePages.ts uses dynamic getApiBase() instead of static API_BASE"
    );

    const swSrc = fs.readFileSync(path.resolve("public/sw.js"), "utf8");
    assert.ok(swSrc.includes('const CACHE_NAME = "pixtel-pwa-v4.6.3"'), "public/sw.js CACHE_NAME bumped to pixtel-pwa-v4.6.3");
    assert.ok(swSrc.includes('"./admin.html"'), "public/sw.js precaches ./admin.html in CORE_ASSETS");
    const catchMatches = swSrc.match(/\.catch\(/g) ?? [];
    assert.ok(catchMatches.length >= 4, `public/sw.js guards cache-first & SWR fetches with .catch() (found ${catchMatches.length})`);
    assert.ok(
      swSrc.includes("hasCachedScriptAssets") && swSrc.includes("buildOfflineHtmlResponse"),
      "public/sw.js serves graceful offline fallback HTML when sub-app scripts are uncached"
    );

    const manifestJson = JSON.parse(
      fs.readFileSync(path.resolve("public/manifest.webmanifest"), "utf8")
    ) as { orientation?: string };
    assert.equal(manifestJson.orientation, "any", 'public/manifest.webmanifest sets "orientation": "any"');

    const rootHtml = fs.readFileSync(path.resolve("index.html"), "utf8");
    const wikiHtml = fs.readFileSync(path.resolve("wiki/index.html"), "utf8");
    assert.ok(
      rootHtml.includes("v4.6.3") && rootHtml.includes("420 vật phẩm (366 trang bị)"),
      "index.html SEO/OG metadata updated to v4.6.3 / 420 vật phẩm (366 trang bị)"
    );
    assert.equal(rootHtml.includes("v4.4.4") || rootHtml.includes("220+ trang bị"), false, "index.html has zero stale v4.4.4 / 220+ copy");
    assert.ok(
      rootHtml.includes('id="login-version" class="ob-version-tag hidden" aria-hidden="true"') &&
        rootHtml.includes('id="login-version-mirror" class="ob-version-tag">Phiên bản v4.6.3'),
      "index.html hides duplicate #login-version & updates fallback to v4.6.3"
    );
    assert.ok(
      wikiHtml.includes("v4.6.3") &&
        wikiHtml.includes("420 vật phẩm (366 trang bị)") &&
        wikiHtml.includes('rel="manifest" href="../manifest.webmanifest"'),
      "wiki/index.html SEO updated to v4.6.3 / 420 and links ../manifest.webmanifest"
    );
    assert.equal(wikiHtml.includes("v4.4.4") || wikiHtml.includes("220+ trang bị"), false, "wiki/index.html has zero stale v4.4.4 / 220+ copy");
  }

  return "PASS · Suite 63: PIXTEL v4.6.3 Multi-Device Audit Fixes (?api=/?ws= Allowlist, Dual-Auth Bridge, Host Relay/Idempotent Join/Grace Name, Ghost & ICE Guards, Gacha/Altar/Save96, skillCdPct/100 & Forge, game.ts Guards, Responsive CSS, Wiki Changelog/XSS/Search, SW v4.6.3 & SEO)";
}
