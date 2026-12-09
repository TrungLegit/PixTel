import { getApiBase } from "../config/api";
import type {
  AttendanceClaimKind,
  AttendanceDayStatusKind,
  AttendanceRewardItem,
} from "../data/attendanceRewards";
import type { ClassId, Rarity, SaveDataV2 } from "../data/types";
import type { AccessTokenProvider } from "./cloudSaveClient";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class AttendanceApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string
  ) {
    super(message);
    this.name = "AttendanceApiError";
  }
}

export interface AttendanceDayDto {
  dayIndex: number;
  title: string;
  subtitle: string;
  isMilestone: boolean;
  highlightRarity: Rarity;
  status: AttendanceDayStatusKind;
  catchupCostGold: number;
  rewards: {
    gold: number;
    items: AttendanceRewardItem[];
  };
  claimedAt?: string;
  claimKind?: AttendanceClaimKind;
  claimedDateUtc7?: string;
  mailId?: string | null;
}

export interface AttendanceStatusResponse {
  cycleId: string;
  classId: ClassId;
  startDateUtc7: string;
  serverDateUtc7: string;
  serverNowIso: string;
  nextResetAtUtc7Iso: string;
  msUntilNextReset: number;
  unlockedDayIndex: number;
  claimedCount: number;
  totalDays: number;
  catchupCostGold: number;
  maxCatchupDaysBehind: number;
  playerGold?: number;
  days: AttendanceDayDto[];
}

export interface AttendanceClaimRecordDto {
  id: string;
  dayIndex: number;
  claimKind: AttendanceClaimKind;
  claimedDateUtc7: string;
  goldSpent: number;
  rewards: {
    gold: number;
    items: AttendanceRewardItem[];
  };
  mailId: string | null;
  createdAt: string;
}

export interface AttendanceSaveSyncPayload {
  save: SaveDataV2;
  version: number;
  updatedAt?: string;
}

export interface AttendanceClaimResponse {
  status: AttendanceStatusResponse;
  claim: AttendanceClaimRecordDto;
  mailId: string | null;
  idempotentReplay: boolean;
  save?: SaveDataV2;
  version?: number;
  updatedAt?: string;
}

export interface AttendanceClaimRequest {
  dayIndex: number;
  kind: AttendanceClaimKind;
  classId?: ClassId;
  slot?: number;
  cycleId?: string;
}

export interface AttendanceStatusQuery {
  classId?: ClassId;
  slot?: number;
  cycleId?: string;
}

export interface AttendanceClientOptions {
  account?: AccessTokenProvider | null;
  onSaveSync?: ((sync: AttendanceSaveSyncPayload) => void) | null;
  fetchImpl?: typeof fetch;
  apiBase?: string;
}

export class AttendanceClient {
  lastStatus: AttendanceStatusResponse | null = null;

  private account: AccessTokenProvider | null;
  private onSaveSync: ((sync: AttendanceSaveSyncPayload) => void) | null;
  private readonly fetchImpl: typeof fetch;
  private readonly explicitApiBase: string | null;

  constructor(options: AttendanceClientOptions = {}) {
    this.account = options.account ?? null;
    this.onSaveSync = options.onSaveSync ?? null;
    this.fetchImpl = options.fetchImpl ?? ((...args) => globalThis.fetch(...args));
    this.explicitApiBase = options.apiBase !== undefined ? options.apiBase.replace(/\/+$/, "") : null;
  }

  private resolveApiBase(): string {
    return this.explicitApiBase !== null ? this.explicitApiBase : getApiBase().replace(/\/+$/, "");
  }

  get hasAccount(): boolean {
    return this.account !== null;
  }

  setAccountProvider(account: AccessTokenProvider | null): void {
    this.account = account;
    if (!account) {
      this.lastStatus = null;
    }
  }

  setSaveSyncHandler(handler: ((sync: AttendanceSaveSyncPayload) => void) | null): void {
    this.onSaveSync = handler;
  }

  async getStatus(query: AttendanceStatusQuery = {}): Promise<AttendanceStatusResponse> {
    const token = await this.requireToken("Vui lòng đăng nhập để xem lịch điểm danh.");
    const params = new URLSearchParams();
    if (query.classId) params.set("classId", query.classId);
    if (query.slot !== undefined) params.set("slot", String(query.slot));
    if (query.cycleId) params.set("cycleId", query.cycleId);
    const qs = params.toString();
    const path = qs ? `/api/attendance?${qs}` : "/api/attendance";

    const payload = await this.request<AttendanceStatusResponse>(path, token);
    if (!payload || !Array.isArray(payload.days) || typeof payload.serverDateUtc7 !== "string") {
      throw new AttendanceApiError(502, "Dữ liệu trạng thái điểm danh từ máy chủ không hợp lệ.");
    }
    this.lastStatus = payload;
    return payload;
  }

  async claimDay(
    req: AttendanceClaimRequest,
    idempotencyKey: string = crypto.randomUUID()
  ): Promise<AttendanceClaimResponse> {
    const token = await this.requireToken("Vui lòng đăng nhập để nhận quà điểm danh.");
    if (!UUID_PATTERN.test(idempotencyKey)) {
      throw new AttendanceApiError(400, "Idempotency-Key phải là UUID hợp lệ.", "INVALID_IDEMPOTENCY_KEY");
    }

    const body: Record<string, unknown> = {
      dayIndex: req.dayIndex,
      kind: req.kind,
    };
    if (req.classId !== undefined) body.classId = req.classId;
    if (req.slot !== undefined) body.slot = req.slot;
    if (req.cycleId !== undefined) body.cycleId = req.cycleId;

    const payload = await this.request<AttendanceClaimResponse>("/api/attendance/claim", token, {
      method: "POST",
      idempotencyKey,
      body: JSON.stringify(body),
    });
    if (!payload || !payload.status || !Array.isArray(payload.status.days) || !payload.claim) {
      throw new AttendanceApiError(502, "Kết quả điểm danh từ máy chủ không hợp lệ.");
    }

    this.lastStatus = payload.status;

    if (
      payload.save &&
      typeof payload.save === "object" &&
      typeof payload.version === "number" &&
      Number.isInteger(payload.version) &&
      this.onSaveSync
    ) {
      this.onSaveSync({
        save: payload.save,
        version: payload.version,
        updatedAt: payload.updatedAt,
      });
    }

    return payload;
  }

  private async requireToken(missingMessage: string): Promise<string> {
    if (!this.account) {
      throw new AttendanceApiError(401, missingMessage, "UNAUTHORIZED");
    }
    const token = await this.account.accessToken();
    if (!token) {
      throw new AttendanceApiError(401, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.", "UNAUTHORIZED");
    }
    return token;
  }

  private async request<T>(
    path: string,
    token: string,
    options: { method?: string; body?: string; idempotencyKey?: string } = {}
  ): Promise<T> {
    const baseHref = typeof window !== "undefined" ? window.location.href : "http://127.0.0.1";
    const url = new URL(`${this.resolveApiBase()}${path}`, baseHref);
    const headers = new Headers({ Authorization: `Bearer ${token}` });
    if (options.body) headers.set("Content-Type", "application/json");
    if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);

    const response = await this.fetchImpl(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body,
      cache: "no-store",
      signal: AbortSignal.timeout(90_000),
    });

    const payload = (await response.json().catch(() => null)) as
      | (T & { error?: string; code?: string })
      | null;
    if (!response.ok) {
      throw new AttendanceApiError(
        response.status,
        payload && typeof payload.error === "string"
          ? payload.error
          : `Dịch vụ điểm danh trả về lỗi ${response.status}.`,
        payload && typeof payload.code === "string" ? payload.code : undefined
      );
    }
    return payload as T;
  }
}
