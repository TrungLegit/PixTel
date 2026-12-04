import assert from "node:assert/strict";
import { startCoopServer } from "../server/coopServer";
import { InMemoryPlayerDataRepository } from "../server/inMemoryRepository";
import { APPROVED_SUPER_ADMINS, verifyGitHubSuperAdminIdentity } from "../server/superAdminAuth";
import type { AccountVerifier, VerifiedSupabaseGitHubIdentity } from "../server/playerDataRepository";
import type {
  AdminAuditLogEntry,
  AdminMeResponse,
  AdminOAuthExchangeResponse,
  AdminSessionInfo,
  ApprovedSuperAdminSummary,
} from "../src/net/mailboxTypes";

interface MockGitHubUser {
  id: number;
  login: string;
  name?: string;
  type?: string;
}

function createMockGitHubFetch(codeToUser: Map<string, MockGitHubUser>): typeof fetch {
  const tokenToUser = new Map<string, MockGitHubUser>();
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url === "https://github.com/login/oauth/access_token") {
      const body = JSON.parse(String(init?.body ?? "{}")) as { code?: string };
      const user = body.code ? codeToUser.get(body.code) : undefined;
      if (!user) {
        return new Response(JSON.stringify({ error: "bad_verification_code" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      const fakeGhToken = `gho_mock_${user.id}_${body.code}`;
      tokenToUser.set(fakeGhToken, user);
      return new Response(JSON.stringify({ access_token: fakeGhToken, token_type: "bearer" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url === "https://api.github.com/user") {
      const headers = new Headers(init?.headers);
      const auth = headers.get("authorization") ?? "";
      const token = auth.replace(/^Bearer\s+/i, "").trim();
      const user = tokenToUser.get(token);
      if (!user) {
        return new Response(JSON.stringify({ message: "Bad credentials" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          id: user.id,
          login: user.login,
          name: user.name ?? user.login,
          type: user.type ?? "User",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    throw new Error(`Unexpected external fetch URL in test: ${url}`);
  }) as typeof fetch;
}

export async function runSuperAdminOAuthTests(): Promise<void> {
  // 1. Immutable Whitelist Integrity Check
  assert.equal(APPROVED_SUPER_ADMINS.length, 3, "Whitelist must contain EXACTLY 3 Super Admins");
  assert.deepStrictEqual(
    APPROVED_SUPER_ADMINS.map((a) => ({
      name: a.name,
      login: a.expectedLogin,
      id: a.githubUserId,
      role: a.role,
    })),
    [
      { name: "Trung", login: "TrungLegit", id: 152249507, role: "super_admin" },
      { name: "Chương", login: "chu0n6-iot", id: 353653686, role: "super_admin" },
      { name: "BKhoa", login: "lukhachyaros", id: 78089650, role: "super_admin" },
    ],
    "Whitelist must match the 3 verified immutable GitHub User IDs exactly"
  );

  // Unit verification: spoofed username with wrong ID MUST be denied; DKhoa MUST be denied
  assert.equal(verifyGitHubSuperAdminIdentity({ id: 999999999, login: "TrungLegit" }).status, "denied");
  assert.equal(verifyGitHubSuperAdminIdentity({ id: 42424242, login: "DKhoa" }).status, "denied");
  assert.equal(verifyGitHubSuperAdminIdentity({ id: 152249507, login: "TrungLegit" }).status, "authorized");
  assert.equal(verifyGitHubSuperAdminIdentity({ id: 353653686, login: "chu0n6-iot" }).status, "authorized");
  assert.equal(verifyGitHubSuperAdminIdentity({ id: 78089650, login: "lukhachyaros" }).status, "authorized");
  assert.equal(
    verifyGitHubSuperAdminIdentity({ id: 152249507, login: "TrungLegitRenamed" }).status,
    "needs_username_confirmation"
  );

  // 2. End-to-End HTTP OAuth Flow + Cross-Device Sessions + Denial + Audit Logs
  const repo = new InMemoryPlayerDataRepository();
  repo.seedUser("player-1", "HeroTester");

  const codeToUser = new Map<string, MockGitHubUser>([
    ["code_trung", { id: 152249507, login: "TrungLegit", name: "Trung" }],
    ["code_chuong_mac", { id: 353653686, login: "chu0n6-iot", name: "Chương" }],
    ["code_chuong_phone", { id: 353653686, login: "chu0n6-iot", name: "Chương" }],
    ["code_bkhoa", { id: 78089650, login: "lukhachyaros", name: "BKhoa" }],
    ["code_dkhoa", { id: 42424242, login: "DKhoa", name: "DKhoa" }],
    ["code_spoof", { id: 888888888, login: "TrungLegit", name: "Spoofer" }],
    ["code_trung_renamed", { id: 152249507, login: "TrungLegitRenamed", name: "Trung" }],
  ]);

  const supabaseGhTokens = new Map<string, VerifiedSupabaseGitHubIdentity>([
    ["sb-gh-chuong-verified-token-001", { supabaseUserId: "sb-u-chuong", githubUserId: 353653686, githubLogin: "chu0n6-iot" }],
    ["sb-gh-dkhoa-denied-token-000002", { supabaseUserId: "sb-u-dkhoa", githubUserId: 42424242, githubLogin: "DKhoa" }],
  ]);

  const verifier: AccountVerifier = {
    getUserId: async (token) => (token === "tok-player-verified-000001" ? "player-1" : null),
    getVerifiedGitHubIdentity: async (token) => supabaseGhTokens.get(token) ?? null,
  };

  const srv = await startCoopServer(0, "127.0.0.1", {
    repository: repo,
    accountVerifier: verifier,
    allowedOrigins: ["http://127.0.0.1:5173"],
    githubOAuth: {
      clientId: "test-gh-client-id",
      clientSecret: "test-gh-client-secret",
      fetchFn: createMockGitHubFetch(codeToUser),
    },
  });

  const base = `http://127.0.0.1:${srv.port}`;

  const runOAuthLogin = async (oauthCode: string, userAgent: string) => {
    const startRes = await fetch(
      `${base}/api/admin/auth/github/start?redirect=${encodeURIComponent("http://127.0.0.1:5173/admin.html")}`,
      { redirect: "manual" }
    );
    assert.equal(startRes.status, 302, "OAuth start must redirect to GitHub authorize");
    const authorizeLoc = startRes.headers.get("location") ?? "";
    const authorizeUrl = new URL(authorizeLoc);
    assert.equal(authorizeUrl.origin, "https://github.com");
    assert.equal(authorizeUrl.pathname, "/login/oauth/authorize");
    const state = authorizeUrl.searchParams.get("state");
    assert.ok(state, "OAuth authorize URL must include CSRF state token");

    const cbRes = await fetch(
      `${base}/api/admin/auth/github/callback?code=${encodeURIComponent(oauthCode)}&state=${encodeURIComponent(state)}`,
      { redirect: "manual", headers: { "User-Agent": userAgent } }
    );
    assert.equal(cbRes.status, 302, "OAuth callback must redirect back to Admin Dashboard");
    const redirectLoc = cbRes.headers.get("location") ?? "";
    const parsedRedirect = new URL(redirectLoc);
    const hashParams = new URLSearchParams(parsedRedirect.hash.replace(/^#/, ""));
    return { redirectLoc, hashParams };
  };

  const exchangeAdminCode = async (adminCode: string): Promise<AdminOAuthExchangeResponse> => {
    const res = await fetch(`${base}/api/admin/auth/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: adminCode }),
    });
    assert.equal(res.status, 200, "Exchange code must succeed on first redemption");
    return (await res.json()) as AdminOAuthExchangeResponse;
  };

  try {
    // Verify providers endpoint
    const provRes = await fetch(`${base}/api/admin/auth/providers`);
    assert.equal(provRes.status, 200);
    const prov = (await provRes.json()) as { githubOAuthEnabled: boolean; approvedSuperAdminCount: number };
    assert.equal(prov.githubOAuthEnabled, true);
    assert.equal(prov.approvedSuperAdminCount, 3);

    // Unauthenticated requests to Admin API MUST be rejected (401)
    const unauthOverview = await fetch(`${base}/api/admin/overview`);
    assert.equal(unauthOverview.status, 401);
    const unauthSessions = await fetch(`${base}/api/admin/sessions`);
    assert.equal(unauthSessions.status, 401);

    // Authorize all THREE approved Super Admins
    const trungCb = await runOAuthLogin("code_trung", "Trung-Windows-Chrome");
    const trungCode = trungCb.hashParams.get("admin_code");
    assert.ok(trungCode, "TrungLegit must receive admin_code");
    const trungEx = await exchangeAdminCode(trungCode);

    // Exchange code MUST be single-use (replay must return 401)
    const replayRes = await fetch(`${base}/api/admin/auth/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: trungCode }),
    });
    assert.equal(replayRes.status, 401, "One-time exchange code must reject replay");

    const chuongMacCb = await runOAuthLogin("code_chuong_mac", "Chuong-MacBook-Safari");
    const chuongMacEx = await exchangeAdminCode(chuongMacCb.hashParams.get("admin_code")!);

    const chuongPhoneCb = await runOAuthLogin("code_chuong_phone", "Chuong-iPhone-Mobile");
    const chuongPhoneEx = await exchangeAdminCode(chuongPhoneCb.hashParams.get("admin_code")!);

    const bkhoaCb = await runOAuthLogin("code_bkhoa", "BKhoa-Linux-Firefox");
    const bkhoaEx = await exchangeAdminCode(bkhoaCb.hashParams.get("admin_code")!);

    // Verify /api/admin/me for all three Super Admins
    const fetchMe = async (token: string): Promise<AdminMeResponse> => {
      const r = await fetch(`${base}/api/admin/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(r.status, 200);
      return (await r.json()) as AdminMeResponse;
    };

    const trungMe = await fetchMe(trungEx.token);
    const chuongMe = await fetchMe(chuongMacEx.token);
    const bkhoaMe = await fetchMe(bkhoaEx.token);

    assert.equal(trungMe.role, "super_admin");
    assert.equal(trungMe.githubUserId, 152249507);
    assert.equal(trungMe.githubLogin, "TrungLegit");
    assert.equal(trungMe.displayName, "Trung");

    assert.equal(chuongMe.role, "super_admin");
    assert.equal(chuongMe.githubUserId, 353653686);
    assert.equal(chuongMe.githubLogin, "chu0n6-iot");
    assert.equal(chuongMe.displayName, "Chương");

    assert.equal(bkhoaMe.role, "super_admin");
    assert.equal(bkhoaMe.githubUserId, 78089650);
    assert.equal(bkhoaMe.githubLogin, "lukhachyaros");
    assert.equal(bkhoaMe.displayName, "BKhoa");

    // All three MUST have identical super_admin permissions
    assert.deepStrictEqual(trungMe.permissions, chuongMe.permissions);
    assert.deepStrictEqual(chuongMe.permissions, bkhoaMe.permissions);
    assert.ok(trungMe.permissions.includes("sessions:manage"));
    assert.ok(trungMe.permissions.includes("roles:manage"));
    assert.ok(trungMe.permissions.includes("rewards:send"));

    // Denied accounts: DKhoa & Spoofed Username (wrong numeric ID)
    const dkhoaCb = await runOAuthLogin("code_dkhoa", "DKhoa-Browser");
    assert.equal(dkhoaCb.hashParams.get("admin_code"), null, "DKhoa must NOT receive an admin_code");
    assert.ok(dkhoaCb.hashParams.get("admin_error"), "DKhoa must receive admin_error denial");

    const spoofCb = await runOAuthLogin("code_spoof", "Attacker-Browser");
    assert.equal(spoofCb.hashParams.get("admin_code"), null, "Spoofed username with wrong ID MUST be denied");
    assert.ok(spoofCb.hashParams.get("admin_error"), "Spoofed username must receive admin_error denial");

    // Cross-device shared dashboard access & independent session verification
    const [ov1, ov2, ov3, ov4] = await Promise.all([
      fetch(`${base}/api/admin/overview`, { headers: { Authorization: `Bearer ${trungEx.token}` } }),
      fetch(`${base}/api/admin/overview`, { headers: { Authorization: `Bearer ${chuongMacEx.token}` } }),
      fetch(`${base}/api/admin/overview`, { headers: { Authorization: `Bearer ${chuongPhoneEx.token}` } }),
      fetch(`${base}/api/admin/overview`, { headers: { Authorization: `Bearer ${bkhoaEx.token}` } }),
    ]);
    assert.equal(ov1.status, 200);
    assert.equal(ov2.status, 200);
    assert.equal(ov3.status, 200);
    assert.equal(ov4.status, 200);

    // Sessions list should show all 4 active independent cross-device sessions + 3 approved Super Admins
    const sessRes = await fetch(`${base}/api/admin/sessions`, {
      headers: { Authorization: `Bearer ${chuongPhoneEx.token}` },
    });
    assert.equal(sessRes.status, 200);
    const sessPayload = (await sessRes.json()) as {
      approvedSuperAdmins: ApprovedSuperAdminSummary[];
      sessions: AdminSessionInfo[];
    };
    assert.equal(sessPayload.approvedSuperAdmins.length, 3);
    assert.equal(sessPayload.sessions.length, 4);
    assert.equal(
      sessPayload.sessions.filter((s) => s.current).length,
      1,
      "Exactly one session must be marked current"
    );

    // Revoking Chuong's Mac session MUST ONLY invalidate Mac, NOT iPhone, Trung, or BKhoa
    const revokeRes = await fetch(`${base}/api/admin/sessions/${encodeURIComponent(chuongMacEx.session.id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${chuongPhoneEx.token}` },
    });
    assert.equal(revokeRes.status, 200);

    const macAfterRevoke = await fetch(`${base}/api/admin/me`, {
      headers: { Authorization: `Bearer ${chuongMacEx.token}` },
    });
    assert.equal(macAfterRevoke.status, 401, "Revoked Mac session must immediately fail with 401");

    const phoneAfterRevoke = await fetch(`${base}/api/admin/me`, {
      headers: { Authorization: `Bearer ${chuongPhoneEx.token}` },
    });
    assert.equal(phoneAfterRevoke.status, 200, "Chuong's iPhone session must remain active");

    const trungAfterRevoke = await fetch(`${base}/api/admin/me`, {
      headers: { Authorization: `Bearer ${trungEx.token}` },
    });
    assert.equal(trungAfterRevoke.status, 200, "Trung's session must remain active");

    // Logout on BKhoa revokes ONLY BKhoa's session
    const logoutRes = await fetch(`${base}/api/admin/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${bkhoaEx.token}` },
    });
    assert.equal(logoutRes.status, 200);
    const bkhoaAfterLogout = await fetch(`${base}/api/admin/me`, {
      headers: { Authorization: `Bearer ${bkhoaEx.token}` },
    });
    assert.equal(bkhoaAfterLogout.status, 401, "Logged-out BKhoa session must fail with 401");

    // Username mismatch confirmation flow (ID 152249507 with changed login "TrungLegitRenamed")
    const mismatchCb = await runOAuthLogin("code_trung_renamed", "Trung-New-Laptop");
    assert.equal(mismatchCb.hashParams.get("admin_code"), null, "Mismatched username must NOT issue admin_code directly");
    const confirmToken = mismatchCb.hashParams.get("admin_confirm");
    assert.ok(confirmToken, "Mismatched username must request confirmation via admin_confirm token");
    assert.equal(mismatchCb.hashParams.get("expected"), "TrungLegit");
    assert.equal(mismatchCb.hashParams.get("actual"), "TrungLegitRenamed");

    const confirmRes = await fetch(`${base}/api/admin/auth/confirm-username`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmToken, confirmed: true }),
    });
    assert.equal(confirmRes.status, 200);
    const confirmedEx = (await confirmRes.json()) as AdminOAuthExchangeResponse;
    assert.equal(confirmedEx.admin.role, "super_admin");
    assert.equal(confirmedEx.admin.githubUserId, 152249507);
    assert.equal(confirmedEx.admin.githubLogin, "TrungLegitRenamed");

    // Super Admin cannot promote arbitrary player to super_admin via /role API
    const illegalRoleRes = await fetch(`${base}/api/admin/players/player-1/role`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${chuongPhoneEx.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ role: "super_admin" }),
    });
    assert.equal(illegalRoleRes.status, 400, "Promoting player to super_admin via role endpoint must be rejected");

    // Super Admin (with userId = null via GitHub OAuth) can send Mailbox rewards & mutations are audited
    const sendRewardRes = await fetch(`${base}/api/admin/rewards/send`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${chuongPhoneEx.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        targetMode: "single",
        targetUserIds: ["player-1"],
        mailType: "admin",
        subject: "Super Admin GitHub OAuth Gift",
        body: "Verified reward delivery from GitHub OAuth Super Admin session.",
        attachments: [{ kind: "currency", currency: "gold", amount: 777 }],
      }),
    });
    assert.equal(sendRewardRes.status, 201);

    // Supabase GitHub OAuth fallback verification (353653686 allowed; DKhoa 42424242 denied)
    const sbChuongRes = await fetch(`${base}/api/admin/me`, {
      headers: { Authorization: "Bearer sb-gh-chuong-verified-token-001" },
    });
    assert.equal(sbChuongRes.status, 200);
    const sbChuong = (await sbChuongRes.json()) as AdminMeResponse;
    assert.equal(sbChuong.role, "super_admin");
    assert.equal(sbChuong.authProvider, "supabase_github");

    const sbDkhoaRes = await fetch(`${base}/api/admin/me`, {
      headers: { Authorization: "Bearer sb-gh-dkhoa-denied-token-000002" },
    });
    assert.equal(sbDkhoaRes.status, 403, "Unapproved Supabase GitHub account (DKhoa) must receive 403");

    // Verify all security & administrative actions were recorded in Audit Logs
    const auditRes = await fetch(`${base}/api/admin/audit-logs?limit=50`, {
      headers: { Authorization: `Bearer ${chuongPhoneEx.token}` },
    });
    assert.equal(auditRes.status, 200);
    const { logs } = (await auditRes.json()) as { logs: AdminAuditLogEntry[] };
    const actions = new Set(logs.map((l) => l.action));
    assert.ok(actions.has("admin_github_login_success"), "Audit log must record successful GitHub logins");
    assert.ok(actions.has("admin_github_login_denied"), "Audit log must record denied GitHub login attempts");
    assert.ok(actions.has("admin_github_username_confirm_required"), "Audit log must record username mismatch prompts");
    assert.ok(actions.has("admin_github_username_confirmed"), "Audit log must record confirmed username bindings");
    assert.ok(actions.has("admin_session_revoke"), "Audit log must record session revocations");
    assert.ok(actions.has("admin_logout"), "Audit log must record admin logouts");
    assert.ok(actions.has("send_mailbox_reward"), "Audit log must record reward dispatches");
  } finally {
    await srv.close();
  }
}
