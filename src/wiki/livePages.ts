import { getApiBase } from "../config/api";
import { CLASS_DISPLAY_NAMES, ITEMS, RARITY_INFO } from "../data/items";
import type { ClassId } from "../data/types";
import {
  applyWikiSeoMeta,
  buildWikiGuideUrl,
  buildWikiItemUrl,
  buildWikiUrl,
  normalizeWikiRoute,
  resolveWikiDataAssetUrl,
} from "./wikiLinks";

export interface WikiChangelogBullet {
  text: string;
  depth: number;
}

export interface WikiChangelogEntry {
  id: string;
  rawTimestamp: string;
  date: string;
  time: string | null;
  timezone: string;
  author: string;
  title: string;
  commitOrBranch: string;
  commitNotes: string[];
  stage: string;
  version: string;
  versionGroup: string;
  highlights: string[];
  bullets: WikiChangelogBullet[];
  files: string[];
  filesText: string;
  verified: string;
  handoff: string;
  nextSteps: string;
}

export interface WikiChangelogVersionSummary {
  versionGroup: string;
  count: number;
  latestDate: string;
}

export interface WikiChangelogPayload {
  schemaVersion: 1;
  sourceFile: "DEV_LOG.md";
  latestDate: string;
  latestVersion: string;
  totalEntries: number;
  versions: WikiChangelogVersionSummary[];
  entries: WikiChangelogEntry[];
}

export type LiveWikiPageId = "codes" | "changelog" | "events" | "leaderboard";

export interface FetchResponseLike {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<FetchResponseLike>;

export interface LivePageContext {
  apiBase?: string;
  dataBase?: string;
  fetchImpl?: FetchLike;
  nowProvider?: () => number;
  wikiBaseHref?: string;
  authToken?: string | null;
  changelogData?: WikiChangelogPayload | null;
}

export interface LivePageRenderResult {
  page: LiveWikiPageId;
  status: "live" | "offline" | "empty" | "partial" | "auth_required" | "error";
  title: string;
  description: string;
  html: string;
}

export interface LivePageController {
  page: LiveWikiPageId;
  result: LivePageRenderResult;
  refresh(): Promise<LivePageRenderResult>;
  destroy(): void;
}

export interface PublicGiftCodeInfo {
  code: string;
  campaign: string;
  description: string;
  rewardsText: string;
  minLevel: number;
  minAccountAgeHours: number;
  expiresAt: string | null;
  remainingUses: number | null;
  maxTotalUses: number | null;
  status: "active" | "preview" | "limited";
}

export interface GiftCodesPageState {
  status: "live" | "offline" | "error";
  apiConfigured: boolean;
  publicCodes: PublicGiftCodeInfo[];
  notice: string;
  fetchedAtMs: number;
}

export interface ChangelogFilterOptions {
  versionGroup?: string;
  query?: string;
}

export interface ChangelogPageState {
  status: "live" | "error";
  payload: WikiChangelogPayload | null;
  errorMessage?: string;
}

export interface LiveEventRewardItem {
  defId: string;
  qty: number;
}

export interface LiveEventTaskView {
  id: string;
  title: string;
  description?: string;
  actionKind: string;
  targetCount: number;
  currentCount?: number;
  rewardPoints: number;
  rewardCurrency: number;
  rewardGold?: number;
  rewardItems?: LiveEventRewardItem[];
  claimed?: boolean;
  canClaim?: boolean;
}

export interface LiveEventMilestoneView {
  id: string;
  title: string;
  pointsRequired: number;
  rewards: {
    gold?: number;
    currency?: number;
    items?: LiveEventRewardItem[];
  };
  claimed?: boolean;
  canClaim?: boolean;
}

export interface LiveEventShopOfferView {
  offerId: string;
  itemId: string;
  itemName?: string;
  qty: number;
  cost: number;
  purchaseLimitPerUser: number;
  purchasedByUser?: number;
  remainingUserQuota?: number;
  globalStockLimit?: number;
  remainingGlobalStock?: number | null;
  minLevel?: number;
}

export interface LiveEventView {
  id: string;
  title: string;
  subtitle: string;
  bannerColor: string;
  startsAt: string;
  endsAt: string;
  enabled: boolean;
  currencyId: string;
  currencyName: string;
  serverNow?: string;
  points?: number;
  currencyBalance?: number;
  tasks: LiveEventTaskView[];
  milestones: LiveEventMilestoneView[];
  shopItems: LiveEventShopOfferView[];
}

export interface EventsPageState {
  status: "live" | "offline" | "empty" | "auth_required" | "error";
  apiConfigured: boolean;
  events: LiveEventView[];
  notice: string;
  nowMs: number;
}

export interface GuildLeaderboardRow {
  rank: number;
  guildId: string;
  name: string;
  tag: string;
  level: number;
  xp: number;
  weeklyContribution: number;
  memberCount: number;
  maxMembers: number;
}

export interface PlayerLeaderboardRow {
  rank: number;
  userId: string;
  username: string;
  classId: string;
  level: number;
  score: number;
  metricLabel: string;
  serverName?: string;
  guildTag?: string;
}

export interface LeaderboardPageState {
  status: "live" | "offline" | "partial" | "empty" | "error";
  apiConfigured: boolean;
  guilds: GuildLeaderboardRow[];
  players: PlayerLeaderboardRow[];
  guildNotice: string;
  playerNotice: string;
  updatedAt: string | null;
}

const ACTION_KIND_LABELS: Record<string, string> = {
  kill_enemies: "Tiêu diệt quái vật",
  defeat_boss: "Hạ gục Thủ lĩnh / Boss",
  mine_resources: "Khai thác khoáng sản",
  trigger_reactions: "Kích nổ Phản ứng Nguyên tố",
  complete_coop: "Hoàn thành Tổ đội Co-op",
};

const CURATED_PREVIEW_CODES: readonly PublicGiftCodeInfo[] = [
  {
    code: "SACQUANG2026",
    campaign: "Lễ Hội Sắc Quang Rực Rỡ (Mẫu tham khảo)",
    description:
      "Mã mẫu minh họa cách công bố Gift Code theo sự kiện. Hiệu lực thực tế phụ thuộc máy chủ đang hoạt động.",
    rewardsText: "Vàng + Mảnh Lăng Kính + Bình Máu (gửi qua Hòm Thư)",
    minLevel: 1,
    minAccountAgeHours: 0,
    expiresAt: null,
    remainingUses: null,
    maxTotalUses: null,
    status: "preview",
  },
  {
    code: "CHROMA-WELCOME",
    campaign: "Tân Thủ Aethel-16 (Mẫu tham khảo)",
    description:
      "Mã chào mừng tân thủ nhập trong game tại mục Sự Kiện / Điểm Danh sau khi đăng nhập tài khoản.",
    rewardsText: "Quà tiếp tế tân thủ (kiểm tra thông báo sự kiện trực tiếp)",
    minLevel: 1,
    minAccountAgeHours: 0,
    expiresAt: null,
    remainingUses: null,
    maxTotalUses: null,
    status: "preview",
  },
];

export function isLiveWikiPage(route: string): route is LiveWikiPageId {
  const clean = route.trim().replace(/^[#/]+/, "").toLowerCase();
  return clean === "codes" || clean === "changelog" || clean === "events" || clean === "leaderboard";
}

export function escapeHtml(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeHexColor(value: unknown, fallback = "#38e8ff"): string {
  if (typeof value === "string" && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}

function formatChangelogInlineMarkdown(value: unknown): string {
  const escaped = escapeHtml(value);
  const codeTokens: string[] = [];
  let working = escaped.replace(/`([^`\n]+?)`/g, (_match, codeText: string) => {
    const idx = codeTokens.length;
    codeTokens.push(`<code>${codeText}</code>`);
    return `\u0000CLCODE${idx}\u0000`;
  });
  working = working.replace(/\*\*([^\s*](?:[^*]*[^\s*])?)\*\*/g, "<strong>$1</strong>");
  return working.replace(/\u0000CLCODE(\d+)\u0000/g, (_match, rawIdx: string) => {
    const idx = Number(rawIdx);
    return Number.isInteger(idx) && idx >= 0 && idx < codeTokens.length ? codeTokens[idx] : "";
  });
}

function normalizeBase(rawBase: string | undefined): string {
  const base = rawBase === undefined ? getApiBase() : rawBase;
  return base.trim().replace(/\/+$/, "").replace(/\/api$/i, "");
}

function resolveFetch(options?: LivePageContext): FetchLike | null {
  if (options?.fetchImpl) return options.fetchImpl;
  if (typeof globalThis.fetch === "function") {
    return (input, init) => globalThis.fetch(input, init);
  }
  return null;
}

function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

function formatNumberVi(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return Math.round(value).toLocaleString("en-US");
}

function formatIsoUtc7(isoOrNull: string | null | undefined): string {
  if (!isoOrNull) return "Theo thông báo sự kiện";
  const ms = Date.parse(isoOrNull);
  if (!Number.isFinite(ms)) return isoOrNull;
  const shifted = new Date(ms + 7 * 60 * 60 * 1000);
  const yyyy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(shifted.getUTCDate()).padStart(2, "0");
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const min = String(shifted.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min} (UTC+7)`;
}

export function formatEventCountdown(endsAtIso: string, nowMs: number): string {
  const endMs = Date.parse(endsAtIso);
  if (!Number.isFinite(endMs)) return "Không xác định";
  const diffMs = endMs - nowMs;
  if (diffMs <= 0) return "Đã kết thúc";

  const totalMinutes = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `Còn ${days} ngày ${hours} giờ`;
  if (hours > 0) return `Còn ${hours} giờ ${minutes} phút`;
  return `Còn ${Math.max(1, minutes)} phút`;
}

function resolveItemDisplayName(defId: string, explicitName?: string): string {
  if (explicitName && explicitName.trim()) return explicitName.trim();
  const item = ITEMS[defId];
  return item?.name ?? defId;
}

function resolveItemRarityColor(defId: string): string {
  const item = ITEMS[defId];
  if (!item) return "#94a3b8";
  return RARITY_INFO[item.rarity]?.color ?? "#94a3b8";
}

function resolveClassDisplay(classId: string): string {
  const key = classId as ClassId;
  return CLASS_DISPLAY_NAMES[key] ?? classId;
}

function buildAuthHeaders(authToken?: string | null): Record<string, string> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (authToken && authToken.trim()) {
    headers.Authorization = `Bearer ${authToken.trim()}`;
  }
  return headers;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/* -------------------------------------------------------------------------- */
/*  1. Trang Gift Code (`codes`)                                              */
/* -------------------------------------------------------------------------- */

function parsePublicGiftCodeList(raw: unknown): PublicGiftCodeInfo[] {
  const rec = asRecord(raw);
  const list = Array.isArray(raw) ? raw : Array.isArray(rec?.codes) ? rec.codes : [];
  const out: PublicGiftCodeInfo[] = [];

  for (const entry of list) {
    const row = asRecord(entry);
    if (!row) continue;
    const code = asString(row.code).trim().toUpperCase();
    if (!code) continue;
    const maxTotalUses =
      typeof row.maxTotalUses === "number" && Number.isFinite(row.maxTotalUses)
        ? row.maxTotalUses
        : null;
    const usedCount = typeof row.usedCount === "number" && Number.isFinite(row.usedCount) ? row.usedCount : 0;
    const remainingUses =
      typeof row.remainingUses === "number" && Number.isFinite(row.remainingUses)
        ? row.remainingUses
        : maxTotalUses !== null
          ? Math.max(0, maxTotalUses - usedCount)
          : null;
    const rawRewards = asRecord(row.rewards);
    let rewardsText = asString(row.rewardsText).trim();
    if (!rewardsText && rawRewards) {
      const parts: string[] = [];
      const gold = asNumber(rawRewards.gold, 0);
      if (gold > 0) parts.push(`${formatNumberVi(gold)} Vàng`);
      if (Array.isArray(rawRewards.items)) {
        for (const it of rawRewards.items) {
          const itemRec = asRecord(it);
          if (!itemRec) continue;
          const defId = asString(itemRec.defId);
          const qty = Math.max(1, asNumber(itemRec.qty, 1));
          if (defId) parts.push(`${resolveItemDisplayName(defId)} ×${qty}`);
        }
      }
      rewardsText = parts.join(" · ");
    }

    out.push({
      code,
      campaign: asString(row.campaign, "Sự kiện công khai"),
      description: asString(row.description, "Nhập mã trong game để nhận thưởng vào Hòm Thư."),
      rewardsText: rewardsText || "Quà sự kiện trong Hòm Thư",
      minLevel: Math.max(1, asNumber(row.minLevel, 1)),
      minAccountAgeHours: Math.max(0, asNumber(row.minAccountAgeHours, 0)),
      expiresAt: typeof row.expiresAt === "string" ? row.expiresAt : null,
      remainingUses,
      maxTotalUses,
      status: remainingUses !== null && remainingUses <= 25 ? "limited" : "active",
    });
  }

  return out;
}

export async function loadGiftCodesPage(options?: LivePageContext): Promise<GiftCodesPageState> {
  const apiBase = normalizeBase(options?.apiBase);
  const nowMs = (options?.nowProvider ?? Date.now)();
  const fetcher = resolveFetch(options);

  if (!apiBase || isBrowserOffline() || !fetcher) {
    return {
      status: "offline",
      apiConfigured: Boolean(apiBase),
      publicCodes: [...CURATED_PREVIEW_CODES],
      notice:
        "Đang ở chế độ tĩnh/offline (chưa kết nối API máy chủ). Dưới đây là hướng dẫn nhập code chuẩn và thông tin mã tham khảo công khai.",
      fetchedAtMs: nowMs,
    };
  }

  try {
    const res = await fetcher(`${apiBase}/api/giftcodes/public`, {
      method: "GET",
      headers: buildAuthHeaders(options?.authToken),
    });
    if (!res.ok) {
      return {
        status: res.status === 404 ? "offline" : "error",
        apiConfigured: true,
        publicCodes: [...CURATED_PREVIEW_CODES],
        notice:
          res.status === 404
            ? "Máy chủ chưa mở danh sách Gift Code công khai tự động — hãy theo dõi thông báo sự kiện hoặc thử nhập mã trực tiếp trong game."
            : `Không thể tải danh sách Gift Code trực tuyến (HTTP ${res.status}). Đang hiển thị hướng dẫn và mã tham khảo.`,
        fetchedAtMs: nowMs,
      };
    }

    const parsed = parsePublicGiftCodeList(await res.json());
    if (parsed.length === 0) {
      return {
        status: "live",
        apiConfigured: true,
        publicCodes: [],
        notice: "Hiện chưa có mã Gift Code công khai mới được phát hành trên máy chủ.",
        fetchedAtMs: nowMs,
      };
    }

    return {
      status: "live",
      apiConfigured: true,
      publicCodes: parsed,
      notice: `Đã đồng bộ ${parsed.length} mã Gift Code công khai từ máy chủ PIXTEL.`,
      fetchedAtMs: nowMs,
    };
  } catch {
    return {
      status: "error",
      apiConfigured: true,
      publicCodes: [...CURATED_PREVIEW_CODES],
      notice: "Không kết nối được tới máy chủ Gift Code. Vui lòng thử lại hoặc nhập mã trực tiếp trong game.",
      fetchedAtMs: nowMs,
    };
  }
}

export function renderGiftCodesHtml(state: GiftCodesPageState, options?: LivePageContext): string {
  const eventsUrl = buildWikiUrl("events", options?.wikiBaseHref);
  const faqUrl = buildWikiGuideUrl("faq", options?.wikiBaseHref);
  const starterGuideUrl = buildWikiGuideUrl("first-7-days", options?.wikiBaseHref);

  const badgeText =
    state.status === "live"
      ? "● ĐỒNG BỘ MÁY CHỦ"
      : state.status === "offline"
        ? "○ CHẾ ĐỘ OFFLINE / TĨNH"
        : "⚠ KHÔNG THỂ KẾT NỐI API";

  const cardsHtml =
    state.publicCodes.length > 0
      ? state.publicCodes
          .map((item) => {
            const statusLabel =
              item.status === "preview"
                ? "MẪU THAM KHẢO"
                : item.status === "limited"
                  ? "SỐ LƯỢNG CÓ HẠN"
                  : "ĐANG HIỆU LỰC";
            const usesText =
              item.remainingUses !== null && item.maxTotalUses !== null
                ? `Còn ${formatNumberVi(item.remainingUses)} / ${formatNumberVi(item.maxTotalUses)} lượt`
                : "Giới hạn theo đợt phát hành";
            return `
              <article class="wiki-card wiki-code-card" data-code-status="${escapeHtml(item.status)}">
                <div class="wiki-card-head">
                  <code class="wiki-code-badge">${escapeHtml(item.code)}</code>
                  <span class="wiki-pill wiki-pill-${escapeHtml(item.status)}">${statusLabel}</span>
                </div>
                <h3>${escapeHtml(item.campaign)}</h3>
                <p>${escapeHtml(item.description)}</p>
                <ul class="wiki-meta-list">
                  <li><strong>Phần thưởng:</strong> ${escapeHtml(item.rewardsText)}</li>
                  <li><strong>Điều kiện:</strong> Nhân vật cấp ≥ ${item.minLevel}${
                    item.minAccountAgeHours > 0
                      ? ` · Tuổi tài khoản ≥ ${item.minAccountAgeHours} giờ`
                      : ""
                  }</li>
                  <li><strong>Giới hạn lượt:</strong> ${escapeHtml(usesText)}</li>
                  <li><strong>Hết hạn:</strong> ${escapeHtml(formatIsoUtc7(item.expiresAt))}</li>
                </ul>
                <div class="wiki-card-actions">
                  <button type="button" class="wiki-btn" data-copy-code="${escapeHtml(item.code)}">Sao chép mã</button>
                </div>
              </article>
            `;
          })
          .join("")
      : `<div class="wiki-empty-box">Hiện chưa có Gift Code công khai mới. Kiểm tra lại trong trang Sự Kiện hoặc kênh thông báo chính thức!</div>`;

  return `
    <section class="wiki-live-page" data-live-page="codes" data-status="${escapeHtml(state.status)}">
      <header class="wiki-page-header">
        <div>
          <span class="wiki-status-chip">${badgeText}</span>
          <h1>Gift Code PIXTEL</h1>
          <p>${escapeHtml(state.notice)}</p>
        </div>
        <div class="wiki-header-actions">
          <button type="button" class="wiki-btn" data-wiki-action="refresh">Làm mới</button>
          <a class="wiki-btn wiki-btn-accent" href="${escapeHtml(eventsUrl)}" data-wiki-route="events">Xem Sự Kiện</a>
        </div>
      </header>

      <section class="wiki-panel wiki-callout-info">
        <h2>Cách nhập Gift Code trong game</h2>
        <ol class="wiki-steps-list">
          <li>Đăng nhập tài khoản PIXTEL trên màn hình chính (chế độ Guest không nhận quà gắn tài khoản).</li>
          <li>Vào game, mở bảng <strong>Sự Kiện / Điểm Danh</strong> và chọn ô <strong>Gift Code</strong>.</li>
          <li>Nhập chính xác mã in hoa (4–32 ký tự <code>A-Z</code>, <code>0-9</code>, <code>-</code>, <code>_</code>) rồi nhấn <strong>Nhận Code</strong>.</li>
          <li>Mở <strong>Hòm Thư (Mailbox)</strong> để nhận Vàng và Vật phẩm. Nếu túi đồ đầy (<code>40/40</code> hoặc <code>80/80</code>), vật phẩm chưa nhận vẫn an toàn trong Hòm Thư!</li>
        </ol>
      </section>

      <section class="wiki-panel wiki-callout-warn">
        <h2>Lưu ý quan trọng về hạn dùng &amp; chống spam</h2>
        <ul>
          <li>Mỗi tài khoản chỉ được đổi tối đa <strong>1 lần</strong> cho cùng một mã Gift Code.</li>
          <li>Mã có giới hạn tổng số lượt toàn máy chủ và thời hạn theo giờ máy chủ <strong>UTC+7 (Asia/Ho_Chi_Minh)</strong>; mã hết hạn hoặc hết lượt sẽ bị từ chối rõ ràng.</li>
          <li>Nhập sai hoặc gửi yêu cầu quá nhanh sẽ kích hoạt giới hạn tần suất (<strong>HTTP 429</strong>) và tạm khóa thử lại trong vài chục giây.</li>
        </ul>
      </section>

      <section class="wiki-panel">
        <div class="wiki-section-head">
          <h2>Danh sách mã công khai</h2>
          <div class="wiki-inline-links">
            <a href="${escapeHtml(starterGuideUrl)}" data-wiki-route="guide/first-7-days">Lộ trình 7 ngày đầu</a>
            <a href="${escapeHtml(faqUrl)}" data-wiki-route="guide/faq">FAQ Hòm Thư &amp; Túi Đầy</a>
          </div>
        </div>
        <div class="wiki-card-grid">${cardsHtml}</div>
      </section>
    </section>
  `.trim();
}

/* -------------------------------------------------------------------------- */
/*  2. Trang Changelog (`changelog`)                                          */
/* -------------------------------------------------------------------------- */

export function filterChangelogEntries(
  entries: readonly WikiChangelogEntry[],
  filter?: ChangelogFilterOptions
): WikiChangelogEntry[] {
  const versionGroup = (filter?.versionGroup ?? "all").trim();
  const query = (filter?.query ?? "").trim().toLowerCase();

  return entries.filter((entry) => {
    if (versionGroup && versionGroup !== "all" && entry.versionGroup !== versionGroup) {
      return false;
    }
    if (!query) return true;

    const haystack = [
      entry.title,
      entry.author,
      entry.version,
      entry.versionGroup,
      entry.stage,
      entry.date,
      entry.commitOrBranch,
      entry.verified,
      entry.handoff,
      entry.filesText,
      ...entry.highlights,
    ]
      .join("\n")
      .toLowerCase();

    return haystack.includes(query);
  });
}

export async function loadChangelogPage(options?: LivePageContext): Promise<ChangelogPageState> {
  if (options?.changelogData) {
    return { status: "live", payload: options.changelogData };
  }

  const fetcher = resolveFetch(options);
  if (!fetcher) {
    return {
      status: "error",
      payload: null,
      errorMessage: "Môi trường hiện tại không hỗ trợ fetch để tải wiki-changelog.json.",
    };
  }

  const url = options?.dataBase
    ? `${options.dataBase.replace(/\/+$/, "")}/wiki-changelog.json`
    : resolveWikiDataAssetUrl("wiki-changelog.json", options?.wikiBaseHref);

  try {
    const res = await fetcher(url, { method: "GET", headers: { Accept: "application/json" } });
    if (!res.ok) {
      return {
        status: "error",
        payload: null,
        errorMessage: `Không thể tải wiki-changelog.json (HTTP ${res.status}).`,
      };
    }
    const raw = (await res.json()) as WikiChangelogPayload;
    if (!raw || !Array.isArray(raw.entries)) {
      return {
        status: "error",
        payload: null,
        errorMessage: "Dữ liệu wiki-changelog.json không đúng định dạng.",
      };
    }
    return { status: "live", payload: raw };
  } catch {
    return {
      status: "error",
      payload: null,
      errorMessage: "Lỗi mạng hoặc không thể đọc dữ liệu Changelog tĩnh.",
    };
  }
}

export function renderChangelogEntriesListHtml(
  entries: readonly WikiChangelogEntry[]
): string {
  if (entries.length === 0) {
    return `<div class="wiki-empty-box">Không tìm thấy bản cập nhật nào khớp với bộ lọc hiện tại.</div>`;
  }

  return entries
    .map((entry) => {
      const highlightsHtml = entry.highlights
        .slice(0, 8)
        .map((line) => `<li>${formatChangelogInlineMarkdown(line)}</li>`)
        .join("");
      const extraBullets =
        entry.highlights.length > 8
          ? `<p class="wiki-muted">+ ${entry.highlights.length - 8} chi tiết khác trong DEV_LOG.md</p>`
          : "";
      const filesHtml =
        entry.files.length > 0
          ? `<div class="wiki-file-chips">${entry.files
              .slice(0, 8)
              .map((f) => `<code>${escapeHtml(f)}</code>`)
              .join("")}${
              entry.files.length > 8
                ? `<span class="wiki-muted">+${entry.files.length - 8} file</span>`
                : ""
            }</div>`
          : "";

      return `
        <article class="wiki-card wiki-changelog-card" data-version-group="${escapeHtml(entry.versionGroup)}">
          <div class="wiki-card-head">
            <span class="wiki-pill">${escapeHtml(entry.version)}</span>
            <time class="wiki-muted">${escapeHtml(entry.date)}${
              entry.time ? ` ${escapeHtml(entry.time)}` : ""
            } (${escapeHtml(entry.timezone)})</time>
            <span class="wiki-muted">· ${escapeHtml(entry.author)}</span>
          </div>
          <h3>${formatChangelogInlineMarkdown(entry.title)}</h3>
          ${entry.stage ? `<p class="wiki-stage-line">${formatChangelogInlineMarkdown(entry.stage)}</p>` : ""}
          ${highlightsHtml ? `<ul class="wiki-bullets">${highlightsHtml}</ul>` : ""}
          ${extraBullets}
          ${filesHtml}
          ${
            entry.verified
              ? `<p class="wiki-verified-line"><strong>Kiểm tra:</strong> ${formatChangelogInlineMarkdown(entry.verified)}</p>`
              : ""
          }
          ${
            entry.handoff && entry.handoff !== "Không có." && entry.handoff !== "Không có"
              ? `<p class="wiki-handoff-line"><strong>Lưu ý:</strong> ${formatChangelogInlineMarkdown(entry.handoff)}</p>`
              : ""
          }
        </article>
      `;
    })
    .join("");
}

export function renderChangelogHtml(
  state: ChangelogPageState,
  filter: ChangelogFilterOptions = {}
): string {
  if (state.status !== "live" || !state.payload) {
    return `
      <section class="wiki-live-page" data-live-page="changelog" data-status="error">
        <header class="wiki-page-header">
          <div>
            <h1>Nhật Ký Cập Nhật (Changelog)</h1>
            <p>${escapeHtml(state.errorMessage ?? "Chưa tải được dữ liệu Changelog.")}</p>
          </div>
          <button type="button" class="wiki-btn" data-wiki-action="refresh">Thử lại</button>
        </header>
      </section>
    `.trim();
  }

  const payload = state.payload;
  const activeVersion = (filter.versionGroup ?? "all").trim() || "all";
  const query = filter.query ?? "";
  const filtered = filterChangelogEntries(payload.entries, { versionGroup: activeVersion, query });

  const versionOptions = [
    `<option value="all"${activeVersion === "all" ? " selected" : ""}>Tất cả phiên bản (${payload.totalEntries})</option>`,
    ...payload.versions.map(
      (v: WikiChangelogVersionSummary) =>
        `<option value="${escapeHtml(v.versionGroup)}"${
          activeVersion === v.versionGroup ? " selected" : ""
        }>${escapeHtml(v.versionGroup)} (${v.count})</option>`
    ),
  ].join("");

  const versionPills = [
    `<button type="button" class="wiki-filter-pill${activeVersion === "all" ? " is-active" : ""}" data-version-filter="all">Tất cả</button>`,
    ...payload.versions.slice(0, 10).map(
      (v: WikiChangelogVersionSummary) =>
        `<button type="button" class="wiki-filter-pill${
          activeVersion === v.versionGroup ? " is-active" : ""
        }" data-version-filter="${escapeHtml(v.versionGroup)}">${escapeHtml(v.versionGroup)} (${v.count})</button>`
    ),
  ].join("");

  return `
    <section class="wiki-live-page" data-live-page="changelog" data-status="live">
      <header class="wiki-page-header">
        <div>
          <span class="wiki-status-chip">● NGUỒN: DEV_LOG.MD</span>
          <h1>Nhật Ký Cập Nhật PIXTEL</h1>
          <p>Phiên bản mới nhất: <strong>${escapeHtml(payload.latestVersion)}</strong> (${escapeHtml(payload.latestDate)}) · Tổng cộng <strong>${payload.totalEntries}</strong> bản ghi.</p>
        </div>
      </header>

      <section class="wiki-panel wiki-changelog-filter-panel">
        <div class="wiki-changelog-toolbar">
          <label class="wiki-changelog-field">
            <span>Lọc phiên bản</span>
            <select class="wiki-changelog-select" data-changelog-version>${versionOptions}</select>
          </label>
          <label class="wiki-changelog-field wiki-changelog-search-field">
            <span>Tìm kiếm cập nhật</span>
            <input
              class="wiki-changelog-search"
              type="search"
              data-changelog-search
              value="${escapeHtml(query)}"
              placeholder="Tìm tính năng, file, tác giả..."
            />
          </label>
        </div>
        <div class="wiki-version-pills" role="group" aria-label="Lọc nhanh theo nhóm phiên bản">${versionPills}</div>
        <p class="wiki-muted wiki-changelog-count" data-changelog-count>Hiển thị ${filtered.length} / ${payload.totalEntries} bản ghi</p>
      </section>

      <div class="wiki-changelog-list" data-changelog-list>
        ${renderChangelogEntriesListHtml(filtered)}
      </div>
    </section>
  `.trim();
}

/* -------------------------------------------------------------------------- */
/*  3. Trang Sự Kiện (`events`)                                               */
/* -------------------------------------------------------------------------- */

function parseLiveEventsResponse(raw: unknown): LiveEventView[] {
  const rec = asRecord(raw);
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(rec?.events)
      ? rec.events
      : rec?.event
        ? [rec.event]
        : [];

  const out: LiveEventView[] = [];
  for (const item of list) {
    const ev = asRecord(item);
    if (!ev) continue;
    const id = asString(ev.id).trim();
    const title = asString(ev.title).trim();
    if (!id || !title) continue;

    const tasks: LiveEventTaskView[] = Array.isArray(ev.tasks)
      ? ev.tasks
          .map((t): LiveEventTaskView | null => {
            const tr = asRecord(t);
            if (!tr) return null;
            return {
              id: asString(tr.id),
              title: asString(tr.title, "Nhiệm vụ sự kiện"),
              description: asString(tr.description, ""),
              actionKind: asString(tr.actionKind, "kill_enemies"),
              targetCount: Math.max(1, asNumber(tr.targetCount, 1)),
              currentCount:
                typeof tr.currentCount === "number" ? Math.max(0, tr.currentCount) : undefined,
              rewardPoints: Math.max(0, asNumber(tr.rewardPoints, 0)),
              rewardCurrency: Math.max(0, asNumber(tr.rewardCurrency, 0)),
              rewardGold: typeof tr.rewardGold === "number" ? tr.rewardGold : undefined,
              rewardItems: Array.isArray(tr.rewardItems)
                ? tr.rewardItems
                    .map((ri) => {
                      const rir = asRecord(ri);
                      if (!rir) return null;
                      return {
                        defId: asString(rir.defId),
                        qty: Math.max(1, asNumber(rir.qty, 1)),
                      };
                    })
                    .filter((x): x is LiveEventRewardItem => x !== null && Boolean(x.defId))
                : [],
              claimed: Boolean(tr.claimed),
              canClaim: Boolean(tr.canClaim),
            };
          })
          .filter((x): x is LiveEventTaskView => x !== null)
      : [];

    const milestones: LiveEventMilestoneView[] = Array.isArray(ev.milestones)
      ? ev.milestones
          .map((m): LiveEventMilestoneView | null => {
            const mr = asRecord(m);
            if (!mr) return null;
            const rew = asRecord(mr.rewards);
            return {
              id: asString(mr.id),
              title: asString(mr.title, "Mốc thưởng"),
              pointsRequired: Math.max(0, asNumber(mr.pointsRequired, 0)),
              rewards: {
                gold: rew && typeof rew.gold === "number" ? rew.gold : undefined,
                currency: rew && typeof rew.currency === "number" ? rew.currency : undefined,
                items:
                  rew && Array.isArray(rew.items)
                    ? rew.items
                        .map((ri) => {
                          const rir = asRecord(ri);
                          if (!rir) return null;
                          return {
                            defId: asString(rir.defId),
                            qty: Math.max(1, asNumber(rir.qty, 1)),
                          };
                        })
                        .filter((x): x is LiveEventRewardItem => x !== null && Boolean(x.defId))
                    : [],
              },
              claimed: Boolean(mr.claimed),
              canClaim: Boolean(mr.canClaim),
            };
          })
          .filter((x): x is LiveEventMilestoneView => x !== null)
      : [];

    const shopItems: LiveEventShopOfferView[] = Array.isArray(ev.shopItems)
      ? ev.shopItems
          .map((s): LiveEventShopOfferView | null => {
            const sr = asRecord(s);
            if (!sr) return null;
            return {
              offerId: asString(sr.offerId),
              itemId: asString(sr.itemId),
              itemName: typeof sr.itemName === "string" ? sr.itemName : undefined,
              qty: Math.max(1, asNumber(sr.qty, 1)),
              cost: Math.max(0, asNumber(sr.cost, 0)),
              purchaseLimitPerUser: Math.max(1, asNumber(sr.purchaseLimitPerUser, 1)),
              purchasedByUser:
                typeof sr.purchasedByUser === "number" ? sr.purchasedByUser : undefined,
              remainingUserQuota:
                typeof sr.remainingUserQuota === "number" ? sr.remainingUserQuota : undefined,
              globalStockLimit:
                typeof sr.globalStockLimit === "number" ? sr.globalStockLimit : undefined,
              remainingGlobalStock:
                typeof sr.remainingGlobalStock === "number" ? sr.remainingGlobalStock : null,
              minLevel: typeof sr.minLevel === "number" ? sr.minLevel : undefined,
            };
          })
          .filter((x): x is LiveEventShopOfferView => x !== null && Boolean(x.itemId))
      : [];

    out.push({
      id,
      title,
      subtitle: asString(ev.subtitle),
      bannerColor: safeHexColor(ev.bannerColor, "#f472b6"),
      startsAt: asString(ev.startsAt),
      endsAt: asString(ev.endsAt),
      enabled: ev.enabled !== false,
      currencyId: asString(ev.currencyId, "event_token"),
      currencyName: asString(ev.currencyName, "Điểm Sự Kiện"),
      serverNow: typeof ev.serverNow === "string" ? ev.serverNow : undefined,
      points: typeof ev.points === "number" ? ev.points : undefined,
      currencyBalance: typeof ev.currencyBalance === "number" ? ev.currencyBalance : undefined,
      tasks,
      milestones,
      shopItems,
    });
  }

  return out;
}

export async function loadEventsPage(options?: LivePageContext): Promise<EventsPageState> {
  const apiBase = normalizeBase(options?.apiBase);
  const nowMs = (options?.nowProvider ?? Date.now)();
  const fetcher = resolveFetch(options);

  if (!apiBase || isBrowserOffline() || !fetcher) {
    return {
      status: "offline",
      apiConfigured: Boolean(apiBase),
      events: [],
      notice:
        "Đang xem bản xem trước ngoại tuyến (chưa cấu hình API máy chủ hoặc mất mạng). Kết nối tới máy chủ PIXTEL để xem tiến trình sự kiện và đếm ngược trực tiếp.",
      nowMs,
    };
  }

  try {
    const res = await fetcher(`${apiBase}/api/events/active`, {
      method: "GET",
      headers: buildAuthHeaders(options?.authToken),
    });

    if (res.status === 401 || res.status === 403) {
      return {
        status: "auth_required",
        apiConfigured: true,
        events: [],
        notice:
          "Máy chủ yêu cầu đăng nhập tài khoản PIXTEL để đọc tiến trình nhiệm vụ và số dư xu sự kiện cá nhân. Hãy đăng nhập trong game hoặc mở mục Sự Kiện trong game!",
        nowMs,
      };
    }

    if (!res.ok) {
      return {
        status: "error",
        apiConfigured: true,
        events: [],
        notice: `Máy chủ sự kiện phản hồi lỗi (HTTP ${res.status}). Vui lòng thử lại sau.`,
        nowMs,
      };
    }

    const events = parseLiveEventsResponse(await res.json());
    if (events.length === 0) {
      return {
        status: "empty",
        apiConfigured: true,
        events: [],
        notice: "Hiện tại chưa có sự kiện giới hạn nào đang mở trên máy chủ.",
        nowMs,
      };
    }

    const serverNowParsed = events[0]?.serverNow ? Date.parse(events[0].serverNow) : NaN;
    const effectiveNowMs = Number.isFinite(serverNowParsed) ? serverNowParsed : nowMs;

    return {
      status: "live",
      apiConfigured: true,
      events,
      notice: `Đang diễn ra ${events.length} sự kiện trực tiếp (đồng bộ theo giờ máy chủ UTC+7).`,
      nowMs: effectiveNowMs,
    };
  } catch {
    return {
      status: "error",
      apiConfigured: true,
      events: [],
      notice:
        "Không thể kết nối tới API sự kiện trực tuyến. Hệ thống đã chuyển sang chế độ xem trước ngoại tuyến an toàn.",
      nowMs,
    };
  }
}

export function renderEventsHtml(state: EventsPageState, options?: LivePageContext): string {
  const codesUrl = buildWikiUrl("codes", options?.wikiBaseHref);
  const badgeText =
    state.status === "live"
      ? "● SỰ KIỆN TRỰC TIẾP"
      : state.status === "offline"
        ? "○ XEM TRƯỚC OFFLINE"
        : state.status === "auth_required"
          ? "🔒 CẦN ĐĂNG NHẬP TRONG GAME"
          : state.status === "empty"
            ? "○ CHƯA CÓ SỰ KIỆN"
            : "⚠ CHẾ ĐỘ DỰ PHÒNG OFFLINE";

  const liveEventsHtml = state.events
    .map((ev) => {
      const countdown = formatEventCountdown(ev.endsAt, state.nowMs);
      const tasksHtml = ev.tasks
        .map((task) => {
          const cur = task.currentCount ?? 0;
          const pct = Math.min(100, Math.round((cur / Math.max(1, task.targetCount)) * 100));
          const actionLabel = ACTION_KIND_LABELS[task.actionKind] ?? task.actionKind;
          const rewardItems = (task.rewardItems ?? [])
            .map((ri) => `${resolveItemDisplayName(ri.defId)} ×${ri.qty}`)
            .join(", ");
          const statusTag = task.claimed
            ? '<span class="wiki-pill wiki-pill-claimed">✓ Đã nhận</span>'
            : task.canClaim
              ? '<span class="wiki-pill wiki-pill-active">✦ Đủ điều kiện nhận trong game</span>'
              : "";
          return `
            <li class="wiki-event-task">
              <div class="wiki-task-top">
                <strong>${escapeHtml(task.title)}</strong>
                <div class="wiki-task-badges">
                  <span class="wiki-pill">${escapeHtml(actionLabel)}</span>
                  ${statusTag}
                </div>
              </div>
              ${task.description ? `<p class="wiki-muted">${escapeHtml(task.description)}</p>` : ""}
              <div class="wiki-progress-row">
                <progress max="${task.targetCount}" value="${cur}"></progress>
                <span>${cur} / ${task.targetCount} (${pct}%)</span>
              </div>
              <p class="wiki-reward-line">
                Thưởng: +${task.rewardPoints} điểm · +${task.rewardCurrency} ${escapeHtml(ev.currencyName)}${
                  task.rewardGold ? ` · +${formatNumberVi(task.rewardGold)} Vàng` : ""
                }${rewardItems ? ` · ${escapeHtml(rewardItems)}` : ""}
              </p>
            </li>
          `;
        })
        .join("");

      const milestonesHtml = ev.milestones
        .map((ms) => {
          const items = (ms.rewards.items ?? [])
            .map((ri) => `${resolveItemDisplayName(ri.defId)} ×${ri.qty}`)
            .join(", ");
          const msStatus = ms.claimed
            ? '<span class="wiki-pill wiki-pill-claimed">✓ Đã nhận</span>'
            : ms.canClaim
              ? '<span class="wiki-pill wiki-pill-active">✦ Đạt mốc</span>'
              : "";
          return `
            <div class="wiki-milestone-card">
              <div class="wiki-card-head">
                <strong>${escapeHtml(ms.title)}</strong>
                <span class="wiki-pill">Mốc ${formatNumberVi(ms.pointsRequired)} điểm</span>
              </div>
              ${msStatus}
              <p>${
                [
                  ms.rewards.currency
                    ? `+${formatNumberVi(ms.rewards.currency)} ${escapeHtml(ev.currencyName)}`
                    : "",
                  ms.rewards.gold ? `+${formatNumberVi(ms.rewards.gold)} Vàng` : "",
                  items ? escapeHtml(items) : "",
                ]
                  .filter(Boolean)
                  .join(" · ") || "Phần thưởng đặc biệt"
              }</p>
            </div>
          `;
        })
        .join("");

      const shopHtml = ev.shopItems
        .map((offer) => {
          const itemName = resolveItemDisplayName(offer.itemId, offer.itemName);
          const itemColor = resolveItemRarityColor(offer.itemId);
          const itemUrl = buildWikiItemUrl(offer.itemId, options?.wikiBaseHref);
          const quotaText =
            offer.remainingUserQuota !== undefined
              ? `Còn ${offer.remainingUserQuota}/${offer.purchaseLimitPerUser} lượt`
              : `Tối đa ${offer.purchaseLimitPerUser}/người`;
          const globalText =
            offer.remainingGlobalStock !== null && offer.remainingGlobalStock !== undefined
              ? ` · Kho chung còn ${offer.remainingGlobalStock}`
              : "";
          return `
            <div class="wiki-shop-offer">
              <div>
                <a href="${escapeHtml(itemUrl)}" data-wiki-route="${escapeHtml(normalizeWikiRoute(`item/${offer.itemId}`))}" style="color:${escapeHtml(itemColor)}">
                  <strong>${escapeHtml(itemName)}</strong>
                </a> ×${offer.qty}
                ${offer.minLevel ? `<span class="wiki-muted">(Cấp ≥ ${offer.minLevel})</span>` : ""}
              </div>
              <div class="wiki-shop-meta">
                <span class="wiki-pill">${formatNumberVi(offer.cost)} ${escapeHtml(ev.currencyName)}</span>
                <span class="wiki-muted">${escapeHtml(quotaText)}${escapeHtml(globalText)}</span>
              </div>
            </div>
          `;
        })
        .join("");

      return `
        <article class="wiki-panel wiki-event-card" style="border-top: 4px solid ${safeHexColor(ev.bannerColor)}">
          <div class="wiki-card-head">
            <h2>${escapeHtml(ev.title)}</h2>
            <span class="wiki-pill wiki-pill-active">${escapeHtml(countdown)}</span>
          </div>
          ${ev.subtitle ? `<p>${escapeHtml(ev.subtitle)}</p>` : ""}
          <p class="wiki-muted">
            Thời gian: ${escapeHtml(formatIsoUtc7(ev.startsAt))} → ${escapeHtml(formatIsoUtc7(ev.endsAt))}
            ${
              ev.points !== undefined || ev.currencyBalance !== undefined
                ? ` · Điểm của bạn: <strong>${formatNumberVi(ev.points ?? 0)}</strong> · ${escapeHtml(ev.currencyName)}: <strong>${formatNumberVi(ev.currencyBalance ?? 0)}</strong>`
                : ""
            }
          </p>

          <h3>Nhiệm vụ máy chủ</h3>
          <ul class="wiki-event-task-list">${tasksHtml || "<li>Đang cập nhật nhiệm vụ.</li>"}</ul>

          <h3>Mốc tích lũy</h3>
          <div class="wiki-milestone-grid">${milestonesHtml || "<p>Chưa có mốc thưởng.</p>"}</div>

          <h3>Cửa hàng đổi quà</h3>
          <div class="wiki-shop-list">${shopHtml || "<p>Chưa có vật phẩm đổi.</p>"}</div>
        </article>
      `;
    })
    .join("");

  const offlinePreviewHtml =
    state.status !== "live"
      ? `
        <section class="wiki-panel wiki-offline-preview">
          <h2>Xem trước cấu trúc Sự Kiện PIXTEL (Offline Preview)</h2>
          <p>Các sự kiện giới hạn thời gian trong PIXTEL được máy chủ đếm tiến trình thật (UTC+7) và gửi quà qua Hòm Thư an toàn khi đầy túi:</p>
          <div class="wiki-card-grid">
            <div class="wiki-card">
              <h3>Nhiệm vụ Server-Counted</h3>
              <p>Hạ quái vật, tiêu diệt Boss, khai thác mỏ, kích nổ Phản ứng Nguyên tố và hoàn thành Co-op đều do máy chủ xác thực chống gian lận.</p>
            </div>
            <div class="wiki-card">
              <h3>Mốc thưởng &amp; Cửa hàng giới hạn</h3>
              <p>Tích lũy điểm mở khóa mốc thưởng và đổi vật phẩm độc quyền sự kiện (<code>eventOnly</code>) với giới hạn lượt mua rõ ràng.</p>
            </div>
          </div>
        </section>
      `
      : "";

  return `
    <section class="wiki-live-page" data-live-page="events" data-status="${escapeHtml(state.status)}">
      <header class="wiki-page-header">
        <div>
          <span class="wiki-status-chip">${badgeText}</span>
          <h1>Sự Kiện PIXTEL</h1>
          <p>${escapeHtml(state.notice)}</p>
        </div>
        <div class="wiki-header-actions">
          <button type="button" class="wiki-btn" data-wiki-action="refresh">Làm mới</button>
          <a class="wiki-btn wiki-btn-accent" href="${escapeHtml(codesUrl)}" data-wiki-route="codes">Trang Gift Code</a>
        </div>
      </header>
      ${liveEventsHtml}
      ${offlinePreviewHtml}
    </section>
  `.trim();
}

/* -------------------------------------------------------------------------- */
/*  4. Trang Bảng Xếp Hạng (`leaderboard`)                                    */
/* -------------------------------------------------------------------------- */

function parseGuildRankingsPayload(raw: unknown): GuildLeaderboardRow[] {
  const rec = asRecord(raw);
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(rec?.rankings)
      ? rec.rankings
      : Array.isArray(rec?.guilds)
        ? rec.guilds
        : [];

  return list
    .map((entry, idx): GuildLeaderboardRow | null => {
      const r = asRecord(entry);
      if (!r) return null;
      const name = asString(r.name).trim();
      if (!name) return null;
      const level = Math.max(1, asNumber(r.level, 1));
      return {
        rank: Math.max(1, asNumber(r.rank, idx + 1)),
        guildId: asString(r.guildId || r.id, `guild-${idx + 1}`),
        name,
        tag: asString(r.tag, "---").toUpperCase(),
        level,
        xp: Math.max(0, asNumber(r.xp, 0)),
        weeklyContribution: Math.max(0, asNumber(r.weeklyContribution, 0)),
        memberCount: Math.max(0, asNumber(r.memberCount, 0)),
        maxMembers: Math.max(1, asNumber(r.maxMembers, Math.min(60, 20 + (level - 1) * 2))),
      };
    })
    .filter((x): x is GuildLeaderboardRow => x !== null);
}

function parsePlayerLeaderboardPayload(raw: unknown): {
  players: PlayerLeaderboardRow[];
  embeddedGuilds: GuildLeaderboardRow[];
  updatedAt: string | null;
} {
  const rec = asRecord(raw);
  const embeddedGuilds = rec && Array.isArray(rec.guilds) ? parseGuildRankingsPayload(rec.guilds) : [];
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(rec?.players)
      ? rec.players
      : Array.isArray(rec?.rankings)
        ? rec.rankings
        : Array.isArray(rec?.entries)
          ? rec.entries
          : [];

  const players = list
    .map((entry, idx): PlayerLeaderboardRow | null => {
      const r = asRecord(entry);
      if (!r) return null;
      const username = asString(r.username || r.name || r.playerName).trim();
      if (!username) return null;
      const score =
        typeof r.score === "number"
          ? r.score
          : typeof r.power === "number"
            ? r.power
            : typeof r.xp === "number"
              ? r.xp
              : 0;
      const metricLabel = asString(
        r.metricLabel,
        typeof r.power === "number"
          ? "Lực chiến"
          : typeof r.xp === "number"
            ? "XP"
            : "Điểm"
      );

      return {
        rank: Math.max(1, asNumber(r.rank, idx + 1)),
        userId: asString(r.userId || r.id, `player-${idx + 1}`),
        username,
        classId: asString(r.classId || r.className, "prism_knight"),
        level: Math.max(1, asNumber(r.level, 1)),
        score: Math.max(0, score),
        metricLabel,
        serverName: typeof r.serverName === "string" ? r.serverName : undefined,
        guildTag: typeof r.guildTag === "string" ? r.guildTag : undefined,
      };
    })
    .filter((x): x is PlayerLeaderboardRow => x !== null);

  return {
    players,
    embeddedGuilds,
    updatedAt: rec && typeof rec.updatedAt === "string" ? rec.updatedAt : null,
  };
}

export async function loadLeaderboardPage(
  options?: LivePageContext
): Promise<LeaderboardPageState> {
  const apiBase = normalizeBase(options?.apiBase);
  const fetcher = resolveFetch(options);

  if (!apiBase || isBrowserOffline() || !fetcher) {
    return {
      status: "offline",
      apiConfigured: Boolean(apiBase),
      guilds: [],
      players: [],
      guildNotice:
        "Đang ở chế độ offline hoặc chưa cấu hình VITE_API_URL — không thể tải Bảng Xếp Hạng Bang Hội trực tiếp.",
      playerNotice:
        "Đang ở chế độ offline hoặc chưa cấu hình VITE_API_URL — kết nối máy chủ PIXTEL để xem Top Lữ Khách.",
      updatedAt: null,
    };
  }

  const headers = buildAuthHeaders(options?.authToken);
  const [playersAttempt, guildsAttempt] = await Promise.allSettled([
    Promise.resolve().then(() => fetcher(`${apiBase}/api/leaderboard`, { method: "GET", headers })),
    Promise.resolve().then(() => fetcher(`${apiBase}/api/guilds/rankings`, { method: "GET", headers })),
  ]);

  let players: PlayerLeaderboardRow[] = [];
  let guilds: GuildLeaderboardRow[] = [];
  let updatedAt: string | null = null;
  let playerNotice = "";
  let guildNotice = "";
  let playerOk = false;
  let guildOk = false;

  if (playersAttempt.status === "fulfilled" && playersAttempt.value.ok) {
    try {
      const parsed = parsePlayerLeaderboardPayload(await playersAttempt.value.json());
      players = parsed.players;
      updatedAt = parsed.updatedAt;
      playerOk = true;
      if (parsed.embeddedGuilds.length > 0) {
        guilds = parsed.embeddedGuilds;
      }
      playerNotice =
        players.length > 0
          ? `Đã tải ${players.length} Lữ Khách dẫn đầu.`
          : "Chưa có dữ liệu xếp hạng người chơi.";
    } catch {
      playerNotice = "Dữ liệu bảng xếp hạng người chơi trả về không hợp lệ.";
    }
  } else if (playersAttempt.status === "fulfilled") {
    playerNotice = `API /api/leaderboard tạm chưa khả dụng (HTTP ${playersAttempt.value.status}).`;
  } else {
    playerNotice = "Không kết nối được tới API /api/leaderboard.";
  }

  if (guildsAttempt.status === "fulfilled" && guildsAttempt.value.ok) {
    try {
      guilds = parseGuildRankingsPayload(await guildsAttempt.value.json());
      guildOk = true;
      guildNotice =
        guilds.length > 0
          ? `Đã tải ${guilds.length} Bang Hội dẫn đầu.`
          : "Chưa có Bang Hội nào trên bảng xếp hạng.";
    } catch {
      guildNotice = "Dữ liệu bảng xếp hạng Bang Hội trả về không hợp lệ.";
    }
  } else if (guilds.length > 0) {
    guildOk = true;
    guildNotice = `Đã tải ${guilds.length} Bang Hội từ dữ liệu tổng hợp.`;
  } else if (guildsAttempt.status === "fulfilled") {
    guildNotice = `API /api/guilds/rankings tạm chưa khả dụng (HTTP ${guildsAttempt.value.status}).`;
  } else {
    guildNotice = "Không kết nối được tới API /api/guilds/rankings.";
  }

  let status: LeaderboardPageState["status"] = "live";
  if (!playerOk && !guildOk) {
    status = "error";
  } else if (!playerOk || !guildOk) {
    status = "partial";
  } else if (players.length === 0 && guilds.length === 0) {
    status = "empty";
  }

  return {
    status,
    apiConfigured: true,
    guilds,
    players,
    guildNotice,
    playerNotice,
    updatedAt,
  };
}

export function renderLeaderboardHtml(state: LeaderboardPageState): string {
  const badgeText =
    state.status === "live"
      ? "● BẢNG XẾP HẠNG TRỰC TUYẾN"
      : state.status === "partial"
        ? "◐ ĐỒNG BỘ MỘT PHẦN"
        : state.status === "offline"
          ? "○ CHẾ ĐỘ OFFLINE / TĨNH"
          : state.status === "empty"
            ? "○ CHƯA CÓ DỮ LIỆU"
            : "⚠ KHÔNG THỂ TẢI TỪ MÁY CHỦ";

  const guildRowsHtml = state.guilds
    .map(
      (g) => `
      <tr>
        <td>#${g.rank}</td>
        <td><strong>[${escapeHtml(g.tag)}]</strong> ${escapeHtml(g.name)}</td>
        <td>Lv.${g.level}</td>
        <td>${formatNumberVi(g.xp)}</td>
        <td>${formatNumberVi(g.weeklyContribution)}</td>
        <td>${g.memberCount}/${g.maxMembers}</td>
      </tr>
    `
    )
    .join("");

  const playerRowsHtml = state.players
    .map(
      (p) => `
      <tr>
        <td>#${p.rank}</td>
        <td>${p.guildTag ? `<code>[${escapeHtml(p.guildTag)}]</code> ` : ""}<strong>${escapeHtml(p.username)}</strong></td>
        <td>${escapeHtml(resolveClassDisplay(p.classId))}</td>
        <td>Lv.${p.level}</td>
        <td>${formatNumberVi(p.score)} <span class="wiki-muted">${escapeHtml(p.metricLabel)}</span></td>
        <td>${escapeHtml(p.serverName ?? "Aethel")}</td>
      </tr>
    `
    )
    .join("");

  return `
    <section class="wiki-live-page" data-live-page="leaderboard" data-status="${escapeHtml(state.status)}">
      <header class="wiki-page-header">
        <div>
          <span class="wiki-status-chip">${badgeText}</span>
          <h1>Bảng Xếp Hạng PIXTEL</h1>
          <p>${
            state.updatedAt
              ? `Cập nhật lúc ${escapeHtml(formatIsoUtc7(state.updatedAt))}`
              : "Thứ hạng Bang Hội và Lữ Khách trên cụm máy chủ Aethel."
          }</p>
        </div>
        <button type="button" class="wiki-btn" data-wiki-action="refresh">Tải lại</button>
      </header>

      <section class="wiki-panel">
        <div class="wiki-section-head">
          <h2>Xếp Hạng Bang Hội</h2>
          <span class="wiki-muted">${escapeHtml(state.guildNotice)}</span>
        </div>
        ${
          state.guilds.length > 0
            ? `<div class="wiki-table-wrap"><table class="wiki-table">
                <thead>
                  <tr><th>Hạng</th><th>Bang Hội</th><th>Cấp</th><th>XP</th><th>Đóng góp tuần</th><th>Thành viên</th></tr>
                </thead>
                <tbody>${guildRowsHtml}</tbody>
              </table></div>`
            : `<div class="wiki-empty-box">${escapeHtml(state.guildNotice)}</div>`
        }
      </section>

      <section class="wiki-panel">
        <div class="wiki-section-head">
          <h2>Xếp Hạng Lữ Khách</h2>
          <span class="wiki-muted">${escapeHtml(state.playerNotice)}</span>
        </div>
        ${
          state.players.length > 0
            ? `<div class="wiki-table-wrap"><table class="wiki-table">
                <thead>
                  <tr><th>Hạng</th><th>Nhân vật</th><th>Class</th><th>Cấp</th><th>Thành tích</th><th>Máy chủ</th></tr>
                </thead>
                <tbody>${playerRowsHtml}</tbody>
              </table></div>`
            : `<div class="wiki-empty-box">${escapeHtml(state.playerNotice)}</div>`
        }
      </section>
    </section>
  `.trim();
}

/* -------------------------------------------------------------------------- */
/*  Unified Loader & DOM Controller                                           */
/* -------------------------------------------------------------------------- */

export async function loadLiveWikiPage(
  page: LiveWikiPageId,
  options?: LivePageContext
): Promise<LivePageRenderResult> {
  switch (page) {
    case "codes": {
      const state = await loadGiftCodesPage(options);
      const title = "Gift Code PIXTEL — Hướng Dẫn & Mã Công Khai | PIXTEL Wiki";
      const description =
        "Hướng dẫn nhập Gift Code PIXTEL, lưu ý Hòm Thư an toàn khi túi đầy và danh sách mã sự kiện công khai.";
      return {
        page,
        status: state.status,
        title,
        description,
        html: renderGiftCodesHtml(state, options),
      };
    }
    case "changelog": {
      const state = await loadChangelogPage(options);
      const title = "Changelog PIXTEL — Nhật Ký Phiên Bản | PIXTEL Wiki";
      const description =
        "Toàn bộ lịch sử cập nhật PIXTEL được tổng hợp trực tiếp từ DEV_LOG.md với bộ lọc phiên bản và tìm kiếm nhanh.";
      return {
        page,
        status: state.status,
        title,
        description,
        html: renderChangelogHtml(state),
      };
    }
    case "events": {
      const state = await loadEventsPage(options);
      const title = "Sự Kiện Trực Tuyến PIXTEL | PIXTEL Wiki";
      const description =
        "Theo dõi nhiệm vụ, mốc thưởng, cửa hàng đổi quà và thời gian đếm ngược sự kiện đang diễn ra tại PIXTEL.";
      return {
        page,
        status: state.status,
        title,
        description,
        html: renderEventsHtml(state, options),
      };
    }
    case "leaderboard": {
      const state = await loadLeaderboardPage(options);
      const title = "Bảng Xếp Hạng Bang Hội & Lữ Khách | PIXTEL Wiki";
      const description =
        "Bảng xếp hạng Bang Hội và Lữ Khách PIXTEL cập nhật trực tiếp từ máy chủ cùng chế độ dự phòng ngoại tuyến.";
      return {
        page,
        status: state.status,
        title,
        description,
        html: renderLeaderboardHtml(state),
      };
    }
  }
}

export async function mountLiveWikiPage(
  container: HTMLElement,
  page: LiveWikiPageId,
  options?: LivePageContext
): Promise<LivePageController> {
  let destroyed = false;
  let changelogPayload: WikiChangelogPayload | null = options?.changelogData ?? null;
  const filterState: ChangelogFilterOptions = { versionGroup: "all", query: "" };

  const bindInteractiveHandlers = () => {
    if (destroyed) return;

    const refreshButtons =
      typeof container.querySelectorAll === "function"
        ? Array.from(container.querySelectorAll('[data-wiki-action="refresh"]'))
        : [];
    refreshButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        void refresh();
      });
    });

    const copyButtons =
      typeof container.querySelectorAll === "function"
        ? Array.from(container.querySelectorAll("[data-copy-code]"))
        : [];
    copyButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const code = btn.getAttribute("data-copy-code") ?? "";
        if (!code) return;
        const nav = typeof navigator !== "undefined" ? navigator : undefined;
        if (nav?.clipboard && typeof nav.clipboard.writeText === "function") {
          void nav.clipboard.writeText(code).catch(() => undefined);
        }
        btn.textContent = `Đã chép: ${code}`;
      });
    });

    if (page === "changelog" && changelogPayload) {
      const updateListOnly = () => {
        if (!changelogPayload) return;
        const filtered = filterChangelogEntries(changelogPayload.entries, filterState);
        const listEl = container.querySelector("[data-changelog-list]");
        const countEl = container.querySelector("[data-changelog-count]");
        if (listEl) listEl.innerHTML = renderChangelogEntriesListHtml(filtered);
        if (countEl) {
          countEl.textContent = `Hiển thị ${filtered.length} / ${changelogPayload.totalEntries} bản ghi`;
        }
      };

      const selectEl = container.querySelector("[data-changelog-version]") as HTMLSelectElement | null;
      const pillEls =
        typeof container.querySelectorAll === "function"
          ? Array.from(container.querySelectorAll("[data-version-filter]"))
          : [];
      const syncActivePills = (vg: string) => {
        pillEls.forEach((other) => {
          other.classList?.toggle?.("is-active", other.getAttribute("data-version-filter") === vg);
        });
      };

      selectEl?.addEventListener("change", () => {
        filterState.versionGroup = selectEl.value;
        syncActivePills(filterState.versionGroup);
        updateListOnly();
      });

      const searchEl = container.querySelector("[data-changelog-search]") as HTMLInputElement | null;
      searchEl?.addEventListener("input", () => {
        filterState.query = searchEl.value;
        updateListOnly();
      });

      pillEls.forEach((pill) => {
        pill.addEventListener("click", () => {
          const vg = pill.getAttribute("data-version-filter") ?? "all";
          filterState.versionGroup = vg;
          if (selectEl) selectEl.value = vg;
          syncActivePills(vg);
          updateListOnly();
        });
      });
    }
  };

  const refresh = async (): Promise<LivePageRenderResult> => {
    if (page === "changelog") {
      const clState = await loadChangelogPage({ ...options, changelogData: changelogPayload });
      if (clState.status === "live" && clState.payload) {
        changelogPayload = clState.payload;
      }
      const res: LivePageRenderResult = {
        page,
        status: clState.status,
        title: "Changelog PIXTEL — Nhật Ký Phiên Bản | PIXTEL Wiki",
        description:
          "Toàn bộ lịch sử cập nhật PIXTEL được tổng hợp trực tiếp từ DEV_LOG.md với bộ lọc phiên bản và tìm kiếm nhanh.",
        html: renderChangelogHtml(clState, filterState),
      };
      if (!destroyed) {
        container.innerHTML = res.html;
        applyWikiSeoMeta(res.title, res.description, page, options?.wikiBaseHref);
        bindInteractiveHandlers();
      }
      return res;
    }

    const res = await loadLiveWikiPage(page, options);
    if (!destroyed) {
      container.innerHTML = res.html;
      applyWikiSeoMeta(res.title, res.description, page, options?.wikiBaseHref);
      bindInteractiveHandlers();
    }
    return res;
  };

  const initial = await refresh();

  return {
    page,
    result: initial,
    refresh,
    destroy() {
      destroyed = true;
    },
  };
}
