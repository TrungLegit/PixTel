const UPSTREAM_ORIGIN_BASE = "https://trunglegit.github.io/PixTel";
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(self), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
};

let cachedLocalVersion = undefined;

function normalizePathname(rawPath) {
  let path = rawPath || "/";
  if (path === "/PixTel") {
    path = "/";
  } else if (path.startsWith("/PixTel/")) {
    path = path.slice("/PixTel".length);
  }
  if (path.startsWith("/assets/ui/")) {
    path = path.slice("/assets".length);
  }
  return path;
}

function applySecurityHeaders(response, extraHeaders = {}) {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }
  for (const [k, v] of Object.entries(extraHeaders)) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function readLocalVersion(env, origin) {
  if (cachedLocalVersion !== undefined) return cachedLocalVersion;
  try {
    const res = await env.ASSETS.fetch(new Request(new URL("/version.json", origin)));
    if (res.ok) {
      const data = await res.json();
      cachedLocalVersion = data && typeof data.commit === "string" ? data.commit : null;
      return cachedLocalVersion;
    }
  } catch {
    // Ignore missing local version.json
  }
  cachedLocalVersion = null;
  return null;
}

async function fetchUpstreamVersion() {
  try {
    const res = await fetch(`${UPSTREAM_ORIGIN_BASE}/version.json`, {
      cf: { cacheTtl: 60, cacheEverything: true },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data && typeof data.commit === "string" && data.commit.trim()) {
      return data;
    }
  } catch {
    // Ignore transient upstream lookup failure
  }
  return null;
}

function mapPathToUpstream(path) {
  if (path === "/") return "/index.html";
  if (path === "/admin" || path === "/admin/") return "/admin.html";
  if (path === "/wiki" || path === "/wiki/") return "/wiki/index.html";
  if (path === "/showcase" || path === "/showcase/") return "/showcase.html";
  return path;
}

export default {
  async fetch(request, env) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return env.ASSETS.fetch(request);
    }

    const url = new URL(request.url);
    const normalizedPath = normalizePathname(url.pathname);

    if (normalizedPath === "/wiki") {
      return Response.redirect(`${url.origin}/wiki/`, 301);
    }

    const [localCommit, upstreamVersion] = await Promise.all([
      readLocalVersion(env, url.origin),
      fetchUpstreamVersion(),
    ]);

    const hasNewerUpstream =
      Boolean(upstreamVersion?.commit) &&
      (!localCommit || upstreamVersion.commit !== localCommit);

    if (hasNewerUpstream) {
      if (normalizedPath === "/version.json") {
        return new Response(JSON.stringify(upstreamVersion, null, 2), {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
            "X-PixTel-Source": `github-auto-sync:${upstreamVersion.commit.slice(0, 7)}`,
            ...SECURITY_HEADERS,
          },
        });
      }

      const upstreamPath = mapPathToUpstream(normalizedPath);
      const isImmutable = normalizedPath.startsWith("/assets/");
      try {
        const upstreamRes = await fetch(`${UPSTREAM_ORIGIN_BASE}${upstreamPath}`, {
          method: request.method,
          cf: { cacheTtl: isImmutable ? 31536000 : 60, cacheEverything: true },
        });
        if (upstreamRes.ok) {
          const extra = {
            "X-PixTel-Source": `github-auto-sync:${upstreamVersion.commit.slice(0, 7)}`,
            ...(isImmutable
              ? { "Cache-Control": "public, max-age=31536000, immutable" }
              : {}),
          };
          return applySecurityHeaders(upstreamRes, extra);
        }
      } catch {
        // Fall back to local Cloudflare ASSETS below
      }
    }

    const localUrl = new URL(request.url);
    localUrl.pathname = normalizedPath;
    let res = await env.ASSETS.fetch(new Request(localUrl.toString(), request));
    if (res.status === 404 && !normalizedPath.includes(".")) {
      res = await env.ASSETS.fetch(new Request(new URL("/index.html", url.origin)));
    }
    return applySecurityHeaders(res, {
      "X-PixTel-Source": `cloudflare-assets:${(localCommit || "local").slice(0, 7)}`,
    });
  },
};
