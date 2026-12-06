import type { InfusableElement, Rarity, SaveDataV2 } from "../data/types";

export const MAIL_RETENTION_DAYS = 14;
export const MAIL_MAX_MESSAGES = 200;

export const MAIL_TYPES = [
  "system",
  "admin",
  "reward",
  "event",
  "gift_code",
  "trade_recovery",
  "checkin",
] as const;

export type MailType = (typeof MAIL_TYPES)[number];

export const MAIL_CURRENCIES = ["gold", "prism_shards"] as const;
export type MailCurrency = (typeof MAIL_CURRENCIES)[number];

export interface MailCurrencyAttachment {
  attachmentId: string;
  kind: "currency";
  currency: MailCurrency;
  amount: number;
  claimed?: boolean;
}

export interface MailItemAttachment {
  attachmentId: string;
  kind: "item";
  defId: string;
  qty: number;
  enhanceLevel?: number;
  infusedElement?: InfusableElement;
  claimed?: boolean;
}

export type MailAttachment = MailCurrencyAttachment | MailItemAttachment;

export type MailAttachmentInput =
  | Omit<MailCurrencyAttachment, "attachmentId" | "claimed"> & { attachmentId?: string }
  | Omit<MailItemAttachment, "attachmentId" | "claimed"> & { attachmentId?: string };

export interface MailboxMessage {
  id: string;
  recipientUserId: string;
  senderUserId: string | null;
  senderName: string;
  mailType: MailType;
  subject: string;
  body: string;
  attachments: MailAttachment[];
  sourceType: string;
  sourceRef: string | null;
  isRead: boolean;
  readAt: string | null;
  claimedAt: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface MailboxClaimLogEntry {
  id: string;
  mailId: string;
  mailSubject?: string;
  userId: string;
  idempotencyKey: string;
  claimedAttachments: MailAttachment[];
  remainingAttachments: MailAttachment[];
  status: "claimed" | "partial_inventory_full";
  createdAt: string;
}

export interface MailboxListResponse {
  messages: MailboxMessage[];
  unreadCount: number;
  unclaimedCount: number;
  maxMessages: number;
  retentionDays: number;
  history: MailboxClaimLogEntry[];
}

export interface MailboxClaimResponse {
  mail: MailboxMessage;
  status: "claimed" | "partial_inventory_full";
  claimedAttachments: MailAttachment[];
  remainingAttachments: MailAttachment[];
  save: SaveDataV2;
  version: number;
  updatedAt: string;
  replayed?: boolean;
}

export interface MailboxClaimAllResponse {
  claimedMailIds: string[];
  partialMailIds: string[];
  skippedMailIds: string[];
  claimedAttachments: MailAttachment[];
  remainingAttachmentsCount: number;
  inventoryFull: boolean;
  save: SaveDataV2 | null;
  version: number;
  updatedAt: string | null;
  messages: MailboxMessage[];
  unreadCount: number;
  unclaimedCount: number;
}

export interface MailboxNotificationPayload {
  unreadCount: number;
  unclaimedCount: number;
  latestMail?: {
    id: string;
    subject: string;
    mailType: MailType;
    senderName: string;
    hasAttachments: boolean;
  };
}

// ============================================================================
// Admin RBAC, Player Management, Item Management & Monitoring Types
// ============================================================================

export type StaffRole = "player" | "moderator" | "admin" | "super_admin";

export type AdminPermission =
  | "players:read"
  | "players:mute"
  | "players:ban"
  | "players:ban_permanent"
  | "items:read"
  | "items:write"
  | "rewards:send"
  | "monitoring:read"
  | "audit:read"
  | "roles:manage"
  | "sessions:manage";

const FULL_ADMIN_PERMISSIONS: readonly AdminPermission[] = [
  "players:read",
  "players:mute",
  "players:ban",
  "players:ban_permanent",
  "items:read",
  "items:write",
  "rewards:send",
  "monitoring:read",
  "audit:read",
  "roles:manage",
  "sessions:manage",
];

export const ROLE_PERMISSIONS: Record<StaffRole, readonly AdminPermission[]> = {
  player: [],
  moderator: [
    "players:read",
    "players:mute",
    "players:ban",
    "items:read",
    "monitoring:read",
    "audit:read",
  ],
  admin: FULL_ADMIN_PERMISSIONS,
  super_admin: FULL_ADMIN_PERMISSIONS,
};

export function hasAdminPermission(role: StaffRole, permission: AdminPermission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export interface ApprovedSuperAdminSummary {
  name: string;
  providerLogin: string;
  providerUserId: number;
  role: "super_admin";
}

export interface AdminSessionInfo {
  id: string;
  providerUserId: number;
  providerLogin: string;
  displayName: string;
  role: "super_admin";
  deviceLabel: string;
  ipAddress: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  revokedAt: string | null;
  current?: boolean;
}

export type AdminOAuthProviderKind = "github" | "gitlab" | "forgejo";

export interface AdminAuthProvidersResponse {
  adminOAuthEnabled: boolean;
  oauthProvider: AdminOAuthProviderKind;
  oauthProviderLabel: string;
  supabaseOAuthEnabled: boolean;
  approvedSuperAdminCount: number;
  backendReachable?: boolean;
}

export interface AdminOAuthExchangeResponse {
  token: string;
  session: AdminSessionInfo;
  admin: AdminMeResponse;
}

export interface AdminPendingUsernameConfirm {
  confirmToken: string;
  providerUserId: number;
  expectedLogin: string;
  actualLogin: string;
  displayName: string;
}

export interface PlayerBanRecord {
  userId: string;
  bannedBy: string | null;
  reason: string;
  expiresAt: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminMeResponse {
  id: string;
  username: string;
  displayName?: string;
  providerUserId?: number;
  providerLogin?: string;
  sessionId?: string;
  authProvider?: "admin_oauth" | "supabase_oauth" | "supabase_role";
  role: StaffRole;
  permissions: readonly AdminPermission[];
}

export interface AdminPlayerSummary {
  userId: string;
  username: string;
  role: StaffRole;
  createdAt: string;
  online: boolean;
  serverId: string | null;
  mapId: string | null;
  classId: string | null;
  level: number;
  gold: number;
  bagCount: number;
  bagCapacity: number;
  saveVersion: number;
  lastSavedAt: string | null;
  banned: boolean;
  banReason: string | null;
  banExpiresAt: string | null;
  mutedUntil: number;
}

export interface AdminPlayerDetail extends AdminPlayerSummary {
  save: SaveDataV2 | null;
  ban: PlayerBanRecord | null;
  recentMails: MailboxMessage[];
  itemHistory: ItemAuditLogEntry[];
}

export interface ItemCatalogOverride {
  itemId: string;
  enabled: boolean;
  buyPrice: number | null;
  sellPrice: number | null;
  tradable: boolean;
  notes: string;
  updatedBy: string | null;
  updatedAt: string;
}

export interface AdminItemCatalogEntry {
  id: string;
  name: string;
  category: string;
  rarity: Rarity;
  slot: string | null;
  requiredClass: string;
  sellPrice: number;
  buyPrice: number | null;
  dropOnly: boolean;
  isHidden: boolean;
  enabled: boolean;
  tradable: boolean;
  notes: string;
  totalHolders: number;
  totalQuantity: number;
}

export interface AdminItemHolder {
  userId: string;
  username: string;
  online: boolean;
  location: "equipped" | "bag" | "stash";
  qty: number;
  enhanceLevel: number;
  infusedElement?: InfusableElement;
}

export interface ItemAuditLogEntry {
  id: string;
  targetUserId: string;
  targetUsername?: string;
  actorUserId: string | null;
  actorUsername?: string;
  action: string;
  itemId: string | null;
  qtyDelta: number;
  goldDelta: number;
  source: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminAuditLogEntry {
  id: string;
  actorUserId: string | null;
  actorUsername: string;
  actorRole: StaffRole | "system";
  action: string;
  targetType: string;
  targetId: string | null;
  details: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
}

export interface SystemEventRecord {
  id: string;
  severity: "info" | "warn" | "error" | "critical";
  category: "system_error" | "suspicious_activity" | "auth" | "mailbox" | "admin";
  message: string;
  userId: string | null;
  username?: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminOverviewResponse {
  timestamp: string;
  kpis: {
    totalPlayers: number;
    onlinePlayers: number;
    activeCoopRooms: number;
    activeBans: number;
    openReports: number;
    mailsDelivered24h: number;
    mailsClaimed24h: number;
    systemErrors24h: number;
    suspiciousEvents24h: number;
  };
  serviceHealth: {
    status: "ok" | "degraded";
    version: string;
    uptimeSec: number;
    databaseStatus: "ok" | "degraded" | "unconfigured";
    databaseLatencyMs: number;
    memoryRssMb: number;
    memoryHeapUsedMb: number;
    memoryHeapTotalMb: number;
    wsConnections: number;
  };
  shards: {
    id: string;
    name: string;
    onlinePlayers: number;
    capacity: number;
    status: string;
  }[];
  recentActivity: AdminAuditLogEntry[];
  recentErrors: SystemEventRecord[];
  suspiciousAlerts: SystemEventRecord[];
}

export interface AdminSendRewardRequest {
  targetMode: "single" | "group" | "online" | "all";
  targetUserIds?: string[];
  targetUsernames?: string[];
  mailType?: MailType;
  subject: string;
  body: string;
  expiresInDays?: number;
  attachments: MailAttachmentInput[];
}

export interface AdminSendRewardResponse {
  batchId: string;
  recipientCount: number;
  deliveredCount: number;
  skippedCount: number;
  notifiedOnlineCount: number;
  mails: MailboxMessage[];
}
