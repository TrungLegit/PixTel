import assert from "node:assert/strict";
import { startCoopServer } from "../server/coopServer";
import { InMemoryPlayerDataRepository } from "../server/inMemoryRepository";
import type { VerifiedSupabaseOAuthIdentity } from "../server/playerDataRepository";
import {
  APPROVED_SUPER_ADMINS,
  DEFAULT_APPROVED_SUPER_ADMINS,
  parseSuperAdminWhitelist,
  verifySuperAdminIdentity,
} from "../server/superAdminAuth";

interface MockOAuthUser {
  id: number;
  login: string;
  name: string;
  state?: string;
}

function createMockGitLabFetch(codeToUser: Map<string, MockOAuthUser>): typeof fetch {
  const tokenToUser = new Map<string, MockOAuthUser>();
  return (async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url === "https://gitlab.com/oauth/token") {
      const params = new URLSearchParams(typeof init?.body === "string" ? init.body : "");
      const code = params.get("code") ?? "";
      const user = codeToUser.get(code);
      if (!user) {
        return new Response(JSON.stringify({ error: "invalid_grant", error_description: "Unknown code" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      const accessToken = `gl_mock_token_${code}_${user.id}`;
      tokenToUser.set(accessToken, user);
      return new Response(JSON.stringify({ access_token: accessToken, token_type: "Bearer" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url === "https://gitlab.com/api/v4/user") {
      const headers = new Headers(init?.headers);
      const auth = headers.get("Authorization") ?? "";
      const token = auth.replace(/^Bearer\s+/i, "").trim();
      const user = tokenToUser.get(token);
      if (!user) {
        return new Response(JSON.stringify({ message: "401 Unauthorized" }), { status: 401 });
      }
      return new Response(
        JSON.stringify({
          id: user.id,
          username: user.login,
          name: user.name,
          state: user.state ?? "active",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    throw new Error(`Unexpected mock OAuth fetch URL: ${url}`);
  }) as typeof fetch;
}

function createMockForgejoFetch(codeToUser: Map<string, MockOAuthUser>): typeof fetch {
  const tokenToUser = new Map<string, MockOAuthUser>();
  return (async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url === "https://codeberg.org/login/oauth/access_token") {
      const params = new URLSearchParams(typeof init?.body === "string" ? init.body : "");
      const code = params.get("code") ?? "";
      const user = codeToUser.get(code);
      if (!user) {
        return new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 });
      }
      const accessToken = `fj_mock_token_${code}_${user.id}`;
      tokenToUser.set(accessToken, user);
      return new Response(JSON.stringify({ access_token: accessToken, token_type: "bearer" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url === "https://codeberg.org/api/v1/user") {
      const headers = new Headers(init?.headers);
      const auth = headers.get("Authorization") ?? "";
      const token = auth.replace(/^Bearer\s+/i, "").trim();
      const user = tokenToUser.get(token);
      if (!user) {
        return new Response(JSON.stringify({ message: "Unauthorized" }), { status: 401 });
      }
      return new Response(
        JSON.stringify({
          id: user.id,
          login: user.login,
          username: user.login,
          name: user.name,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    throw new Error(`Unexpected mock Forgejo fetch URL: ${url}`);
  }) as typeof fetch;
}

export async function runSuperAdminOAuthTests(): Promise<void> {
  // 1. Strict immutable numeric whitelist unit verification + dynamic env whitelist parsing
  assert.deepEqual(
    DEFAULT_APPROVED_SUPER_ADMINS.map((a) => ({
      name: a.name,
      login: a.expectedLogin,
      id: a.providerUserId,
    })),
    [
      { name: "Trung", login: "TrungLegit", id: 152249507 },
      { name: "Chương", login: "chu0n6-iot", id: 353653686 },
      { name: "BKhoa", login: "lukhachyaros", id: 78089650 },
    ],
    "Default Super Admin whitelist preserves the 3 approved immutable numeric identities"
  );
  assert.equal(APPROVED_SUPER_ADMINS.length >= 3, true);

  const customWhitelist = parseSuperAdminWhitelist("Alice:alice_dev:101,BadEntry,Bob:bob_ops:202");
  assert.equal(customWhitelist.length, 2);
  assert.equal(customWhitelist[0].providerUserId, 101);
  assert.equal(customWhitelist[1].expectedLogin, "bob_ops");

  assert.equal(verifySuperAdminIdentity({ id: 999999999, login: "TrungLegit" }).status, "denied");
  assert.equal(verifySuperAdminIdentity({ id: 42424242, login: "DKhoa" }).status, "denied");
  assert.equal(verifySuperAdminIdentity({ id: 152249507, login: "TrungLegit" }).status, "authorized");
  assert.equal(verifySuperAdminIdentity({ id: 353653686, login: "chu0n6-iot" }).status, "authorized");
  assert.equal(verifySuperAdminIdentity({ id: 78089650, login: "lukhachyaros" }).status, "authorized");
  assert.equal(
    verifySuperAdminIdentity({ id: 152249507, login: "TrungLegitRenamed" }).status,
    "needs_username_confirmation",
    "Approved numeric ID with changed username must request explicit confirmation"
  );
  assert.equal(
    verifySuperAdminIdentity({ id: 152249507, login: "TrungLegitRenamed" }, "TrungLegitRenamed").status,
    "authorized",
    "Approved numeric ID becomes authorized once renamed login is confirmed"
  );

  // 2. End-to-end multi-Super-Admin GitLab OAuth2 sessions + RBAC + audit trails
  const repo = new InMemoryPlayerDataRepository();
  const codeToUser = new Map<string, MockOAuthUser>([
    ["code-trung", { id: 152249507, login: "TrungLegit", name: "Trung" }],
    ["code-chuong", { id: 353653686, login: "chu0n6-iot", name: "Chương" }],
    ["code-bkhoa", { id: 78089650, login: "lukhachyaros", name: "BKhoa" }],
    ["code-dkhoa-denied", { id: 42424242, login: "DKhoa", name: "Denied User" }],
    ["code-trung-renamed", { id: 152249507, login: "TrungLegitRenamed", name: "Trung Renamed" }],
    ["code-trung-renamed-2", { id: 152249507, login: "TrungLegitRenamed", name: "Trung Renamed" }],
  ]);
  const supabaseOAuthTokens = new Map<string, VerifiedSupabaseOAuthIdentity>([
    ["sb-oauth-chuong-verified-001", { supabaseUserId: "sb-u-chuong", providerUserId: 353653686, providerLogin: "chu0n6-iot" }],
    ["sb-oauth-dkhoa-denied-000002", { supabaseUserId: "sb-u-dkhoa", providerUserId: 42424242, providerLogin: "DKhoa" }],
  ]);

  const srv = await startCoopServer(0, "127.0.0.1", {
    repository: repo,
    accountVerifier: {
      async getUserId() {
        return null;
      },
      async getVerifiedOAuthIdentity(token) {
        return supabaseOAuthTokens.get(token) ?? null;
      },
    },
    allowedOrigins: ["http://127.0.0.1:5173"],
    adminOAuth: {
      provider: "gitlab",
      clientId: "pixtel-test-gitlab-client-id",
      clientSecret: "pixtel-test-gitlab-secret",
      fetchFn: createMockGitLabFetch(codeToUser),
    },
  });

  try {
    const base = `http://127.0.0.1:${srv.port}`;
    const origin = "http://127.0.0.1:5173";

    const performOAuthStart = async (): Promise<string> => {
      const startRes = await fetch(
        `${base}/api/admin/auth/oauth/start?redirect=${encodeURIComponent("http://127.0.0.1:5173/admin.html")}`,
        { redirect: "manual" }
      );
      assert.equal(startRes.status, 302, "OAuth start must redirect to GitLab authorize");
      const location = startRes.headers.get("location") ?? "";
      const authorizeUrl = new URL(location);
      assert.equal(authorizeUrl.origin, "https://gitlab.com");
      assert.equal(authorizeUrl.pathname, "/oauth/authorize");
      return authorizeUrl.searchParams.get("state") ?? "";
    };

    const performCallback = async (oauthCode: string, state: string, userAgent: string): Promise<URL> => {
      const cbRes = await fetch(
        `${base}/api/admin/auth/oauth/callback?code=${encodeURIComponent(oauthCode)}&state=${encodeURIComponent(state)}`,
        { redirect: "manual", headers: { "User-Agent": userAgent } }
      );
      assert.equal(cbRes.status, 302);
      const loc = cbRes.headers.get("location") ?? "";
      return new URL(loc);
    };

    const loginViaOAuth = async (oauthCode: string, userAgent: string) => {
      const state = await performOAuthStart();
      const redir = await performCallback(oauthCode, state, userAgent);
      const frag = new URLSearchParams(redir.hash.replace(/^#/, ""));
      const exchangeCode = frag.get("admin_code");
      assert.ok(exchangeCode, `Expected admin_code in redirect fragment, got: ${redir.hash}`);
      const exRes = await fetch(`${base}/api/admin/auth/exchange`, {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({ code: exchangeCode }),
      });
      assert.equal(exRes.status, 200);
      return (await exRes.json()) as {
        token: string;
        session: { id: string; providerUserId: number; providerLogin: string; displayName: string; deviceLabel: string };
        admin: { providerUserId: number; providerLogin: string; role: string; authProvider: string };
      };
    };

    // Providers endpoint reports active GitLab OAuth2 configuration
    const provRes = await fetch(`${base}/api/admin/auth/providers`, { headers: { Origin: origin } });
    assert.equal(provRes.status, 200);
    const prov = (await provRes.json()) as {
      adminOAuthEnabled: boolean;
      oauthProvider: string;
      approvedSuperAdminCount: number;
    };
    assert.equal(prov.adminOAuthEnabled, true);
    assert.equal(prov.oauthProvider, "gitlab");
    assert.equal(prov.approvedSuperAdminCount, 3);

    // Parallel logins across all 3 approved Super Admins
    const [trungLogin, chuongLogin, bkhoaLogin] = await Promise.all([
      loginViaOAuth("code-trung", "TrungLaptop/Edge"),
      loginViaOAuth("code-chuong", "ChuongDesktop/Chrome"),
      loginViaOAuth("code-bkhoa", "BKhoaMobile/Safari"),
    ]);

    assert.equal(trungLogin.admin.authProvider, "admin_oauth");
    assert.equal(trungLogin.admin.providerUserId, 152249507);
    assert.equal(chuongLogin.admin.providerUserId, 353653686);
    assert.equal(bkhoaLogin.admin.providerUserId, 78089650);

    // Independent /api/admin/me queries for all 3 sessions concurrently
    const [trungMeRes, chuongMeRes, bkhoaMeRes] = await Promise.all([
      fetch(`${base}/api/admin/me`, { headers: { Origin: origin, Authorization: `Bearer ${trungLogin.token}` } }),
      fetch(`${base}/api/admin/me`, { headers: { Origin: origin, Authorization: `Bearer ${chuongLogin.token}` } }),
      fetch(`${base}/api/admin/me`, { headers: { Origin: origin, Authorization: `Bearer ${bkhoaLogin.token}` } }),
    ]);
    assert.equal(trungMeRes.status, 200);
    assert.equal(chuongMeRes.status, 200);
    assert.equal(bkhoaMeRes.status, 200);

    const trungMe = (await trungMeRes.json()) as { providerUserId: number; providerLogin: string };
    const chuongMe = (await chuongMeRes.json()) as { providerUserId: number; providerLogin: string };
    const bkhoaMe = (await bkhoaMeRes.json()) as { providerUserId: number; providerLogin: string };
    assert.equal(trungMe.providerUserId, 152249507);
    assert.equal(chuongMe.providerUserId, 353653686);
    assert.equal(bkhoaMe.providerUserId, 78089650);

    // Multi-device session listing + selective revocation without affecting peer sessions
    const listRes = await fetch(`${base}/api/admin/sessions`, {
      headers: { Origin: origin, Authorization: `Bearer ${trungLogin.token}` },
    });
    assert.equal(listRes.status, 200);
    const listData = (await listRes.json()) as {
      approvedSuperAdmins: Array<{ providerUserId: number }>;
      sessions: Array<{ id: string; current?: boolean }>;
    };
    assert.equal(listData.approvedSuperAdmins.length, 3);
    assert.equal(listData.sessions.length, 3);
    assert.equal(listData.sessions.find((s) => s.id === trungLogin.session.id)?.current, true);

    const revokeRes = await fetch(`${base}/api/admin/sessions/${encodeURIComponent(bkhoaLogin.session.id)}`, {
      method: "DELETE",
      headers: { Origin: origin, Authorization: `Bearer ${trungLogin.token}` },
    });
    assert.equal(revokeRes.status, 200);

    const bkhoaAfterRevoke = await fetch(`${base}/api/admin/me`, {
      headers: { Origin: origin, Authorization: `Bearer ${bkhoaLogin.token}` },
    });
    assert.equal(bkhoaAfterRevoke.status, 401);

    const chuongStillAlive = await fetch(`${base}/api/admin/me`, {
      headers: { Origin: origin, Authorization: `Bearer ${chuongLogin.token}` },
    });
    assert.equal(chuongStillAlive.status, 200);

    // Unapproved user (DKhoa) is denied immediately
    const deniedState = await performOAuthStart();
    const deniedRedir = await performCallback("code-dkhoa-denied", deniedState, "DKhoaBrowser");
    const deniedFrag = new URLSearchParams(deniedRedir.hash.replace(/^#/, ""));
    assert.ok(deniedFrag.get("admin_error")?.includes("DKhoa"));
    assert.equal(deniedFrag.get("admin_code"), null);

    // Renamed approved account triggers explicit username confirmation
    const mismatchState1 = await performOAuthStart();
    const mismatchRedir1 = await performCallback("code-trung-renamed", mismatchState1, "TrungNewHandle");
    const mismatchFrag1 = new URLSearchParams(mismatchRedir1.hash.replace(/^#/, ""));
    const confirmToken1 = mismatchFrag1.get("admin_confirm");
    assert.ok(confirmToken1);
    assert.equal(mismatchFrag1.get("provider_id"), "152249507");
    assert.equal(mismatchFrag1.get("actual"), "TrungLegitRenamed");

    const cancelRes = await fetch(`${base}/api/admin/auth/confirm-username`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ confirmToken: confirmToken1, confirmed: false }),
    });
    assert.equal(cancelRes.status, 403);

    const mismatchState2 = await performOAuthStart();
    const mismatchRedir2 = await performCallback("code-trung-renamed-2", mismatchState2, "TrungNewHandle");
    const confirmToken2 = new URLSearchParams(mismatchRedir2.hash.replace(/^#/, "")).get("admin_confirm") ?? "";
    const confirmRes = await fetch(`${base}/api/admin/auth/confirm-username`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ confirmToken: confirmToken2, confirmed: true }),
    });
    assert.equal(confirmRes.status, 200);
    const confirmedEx = (await confirmRes.json()) as {
      token: string;
      admin: { providerUserId: number; providerLogin: string };
    };
    assert.equal(confirmedEx.admin.providerUserId, 152249507);
    assert.equal(confirmedEx.admin.providerLogin, "TrungLegitRenamed");

    // Super Admin can send Mailbox reward & audit logs record OAuth events
    repo.seedUser("u-player-target", "TargetHero");
    const mailRes = await fetch(`${base}/api/admin/rewards/send`, {
      method: "POST",
      headers: { Origin: origin, Authorization: `Bearer ${trungLogin.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        targetMode: "single",
        targetUserIds: ["u-player-target"],
        subject: "Super Admin OAuth2 Gift",
        body: "Verified reward delivery from GitLab OAuth Super Admin session.",
        attachments: [{ kind: "currency", currency: "gold", amount: 250 }],
      }),
    });
    assert.equal(mailRes.status, 201);

    // Supabase OAuth fallback verification (353653686 allowed; DKhoa 42424242 denied)
    const sbChuongRes = await fetch(`${base}/api/admin/me`, {
      headers: { Origin: origin, Authorization: "Bearer sb-oauth-chuong-verified-001" },
    });
    assert.equal(sbChuongRes.status, 200);
    const sbChuong = (await sbChuongRes.json()) as { authProvider: string; providerUserId: number };
    assert.equal(sbChuong.authProvider, "supabase_oauth");
    assert.equal(sbChuong.providerUserId, 353653686);

    const sbDkhoaRes = await fetch(`${base}/api/admin/me`, {
      headers: { Origin: origin, Authorization: "Bearer sb-oauth-dkhoa-denied-000002" },
    });
    assert.equal(sbDkhoaRes.status, 403);

    const auditRes = await fetch(`${base}/api/admin/audit-logs?limit=50`, {
      headers: { Origin: origin, Authorization: `Bearer ${trungLogin.token}` },
    });
    assert.equal(auditRes.status, 200);
    const { logs: auditLogs } = (await auditRes.json()) as { logs: Array<{ action: string }> };
    const actions = new Set(auditLogs.map((l) => l.action));
    assert.ok(actions.has("admin_oauth_login_success"));
    assert.ok(actions.has("admin_oauth_login_denied"));
    assert.ok(actions.has("admin_oauth_username_confirm_required"));
    assert.ok(actions.has("admin_oauth_username_confirmed"));
  } finally {
    await srv.close();
  }

  // 3. Verify portable Forgejo / Codeberg OAuth2 mode
  const forgejoRepo = new InMemoryPlayerDataRepository();
  const forgejoSrv = await startCoopServer(0, "127.0.0.1", {
    repository: forgejoRepo,
    allowedOrigins: ["http://127.0.0.1:5173"],
    adminOAuth: {
      provider: "forgejo",
      baseUrl: "https://codeberg.org",
      clientId: "pixtel-codeberg-client",
      clientSecret: "pixtel-codeberg-secret",
      fetchFn: createMockForgejoFetch(
        new Map([["fj-code-1", { id: 152249507, login: "TrungLegit", name: "Trung" }]])
      ),
    },
  });
  try {
    const base = `http://127.0.0.1:${forgejoSrv.port}`;
    const provRes = await fetch(`${base}/api/admin/auth/providers`, {
      headers: { Origin: "http://127.0.0.1:5173" },
    });
    const prov = (await provRes.json()) as { oauthProvider: string; adminOAuthEnabled: boolean };
    assert.equal(prov.oauthProvider, "forgejo");
    assert.equal(prov.adminOAuthEnabled, true);

    const startRes = await fetch(
      `${base}/api/admin/auth/oauth/start?redirect=${encodeURIComponent("http://127.0.0.1:5173/admin.html")}`,
      { redirect: "manual" }
    );
    const authUrl = new URL(startRes.headers.get("location") ?? "");
    assert.equal(authUrl.origin, "https://codeberg.org");
    assert.equal(authUrl.pathname, "/login/oauth/authorize");
    const state = authUrl.searchParams.get("state") ?? "";

    const cbRes = await fetch(
      `${base}/api/admin/auth/oauth/callback?code=fj-code-1&state=${encodeURIComponent(state)}`,
      { redirect: "manual" }
    );
    const redirUrl = new URL(cbRes.headers.get("location") ?? "");
    const exchangeCode = new URLSearchParams(redirUrl.hash.replace(/^#/, "")).get("admin_code") ?? "";
    assert.ok(exchangeCode, "Forgejo OAuth callback exchanges code cleanly");
    const exRes = await fetch(`${base}/api/admin/auth/exchange`, {
      method: "POST",
      headers: { Origin: "http://127.0.0.1:5173", "Content-Type": "application/json" },
      body: JSON.stringify({ code: exchangeCode }),
    });
    assert.equal(exRes.status, 200);
    const exJson = (await exRes.json()) as { admin: { providerUserId: number; id: string } };
    assert.equal(exJson.admin.providerUserId, 152249507);
    assert.equal(exJson.admin.id, "forgejo:152249507");
  } finally {
    await forgejoSrv.close();
  }
}
