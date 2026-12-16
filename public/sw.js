const CACHE_NAME = "pixtel-pwa-v4.6.3";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./wiki/index.html",
  "./admin.html",
  "./manifest.webmanifest",
  "./icon.svg",
  "./sfx/manifest.json",
];

// Known hybrid SFX clip IDs (cached lazily on first playback for the active codec via `/sfx/` cache-first handler)
const SFX_CLIPS = [
  "step_town",
  "step_meadow",
  "step_quartz",
  "step_amber",
  "step_ruins",
  "step_water",
  "boss_roar_warden",
  "boss_roar_blight",
  "boss_roar_gilded",
  "boss_roar_eraser",
  "chest_open",
  "waypoint_chime",
  "mine_hit",
  "mine_break",
  "forge_anvil",
  "coop_ping",
];

function cachePutSafe(event, req, res) {
  if (!res || res.status !== 200 || res.type !== "basic") return;
  const clone = res.clone();
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.put(req, clone))
      .catch(() => {})
  );
}

function buildOfflineHtmlResponse(title, heading, message, backHref) {
  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="#0e1320" />
  <title>${title}</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      min-height: 100%;
      background: #0e1320;
      color: #edf2ff;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .offline-card {
      width: 100%;
      max-width: 440px;
      background: #151c30;
      border: 2px solid #4be8ff;
      box-shadow: 4px 4px 0 #060912;
      padding: 22px;
      text-align: center;
    }
    .offline-badge {
      display: inline-block;
      padding: 3px 10px;
      margin-bottom: 10px;
      border: 1px solid #ffe066;
      background: #251f10;
      color: #ffe066;
      font-size: 12px;
      font-weight: 700;
    }
    h1 { margin: 4px 0 10px; font-size: 20px; color: #ffe066; }
    p { margin: 0 0 18px; color: #b8c5e2; line-height: 1.55; font-size: 14px; }
    .offline-actions { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; }
    .offline-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      padding: 8px 16px;
      border: 2px solid #8fa2d6;
      background: #1b243d;
      color: #edf2ff;
      text-decoration: none;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
    }
    .offline-btn.primary { border-color: #4be8ff; color: #4be8ff; background: #102a3d; }
  </style>
</head>
<body>
  <main class="offline-card" role="status">
    <div class="offline-badge">CHẾ ĐỘ NGOẠI TUYẾN</div>
    <h1>${heading}</h1>
    <p>${message}</p>
    <div class="offline-actions">
      <a class="offline-btn primary" href="${backHref}">← Quay lại PIXTEL Game</a>
      <button class="offline-btn" type="button" onclick="location.reload()">Thử tải lại</button>
    </div>
  </main>
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

async function hasCachedScriptAssets(docResponse, docUrl) {
  try {
    const html = await docResponse.clone().text();
    const scriptRe = /<script\b[^>]*\bsrc=["']([^"']+)["']/gi;
    const urls = [];
    let match;
    while ((match = scriptRe.exec(html)) !== null) {
      if (match[1]) urls.push(new URL(match[1], docUrl).href);
    }
    if (urls.length === 0) return true;
    for (const scriptUrl of urls) {
      const hit = await caches.match(scriptUrl, { ignoreVary: true });
      if (!hit) return false;
    }
    return true;
  } catch {
    return false;
  }
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        CORE_ASSETS.map((url) => cache.add(new Request(url, { cache: "reload" })))
      )
    )
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || !req.url.startsWith(self.location.origin)) return;
  if (req.headers.has("range")) return;

  const urlObj = new URL(req.url);
  const path = urlObj.pathname;

  // Never intercept or cache dynamic backend API endpoints or live version checks
  if (path === "/api" || path.includes("/api/") || path.endsWith("/version.json")) return;

  const isSfxAudio = path.includes("/sfx/") && !path.endsWith("/manifest.json");
  const isHashedAsset = path.includes("/assets/") && !path.includes("/assets/ui/");

  // 1. Cache-first fast path for immutable `/sfx/` audio buffers and Vite-hashed `/assets/*` bundles
  if (isSfxAudio || isHashedAsset) {
    event.respondWith(
      caches.match(req, isSfxAudio ? { ignoreSearch: true } : undefined).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((res) => {
            cachePutSafe(event, req, res);
            return res;
          })
          .catch(() => new Response("", { status: 503, statusText: "Offline" }));
      })
    );
    return;
  }

  // 2. Stale-While-Revalidate for unhashed UI sprites, manifest, and static media
  const isStaticMedia =
    path.includes("/ui/") ||
    path.includes("/assets/ui/") ||
    path.endsWith("/sfx/manifest.json") ||
    path.endsWith("/icon.svg") ||
    path.endsWith("/manifest.webmanifest") ||
    path.endsWith("/og-banner.png");

  if (isStaticMedia) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkPromise = fetch(req)
          .then((res) => {
            cachePutSafe(event, req, res);
            return res;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        return networkPromise.then((res) => res || new Response("", { status: 503, statusText: "Offline" }));
      })
    );
    return;
  }

  // 3. Network-first with offline cache fallback for HTML documents & `/data/*.json`
  const isNavigation =
    req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html");

  event.respondWith(
    fetch(req)
      .then((res) => {
        cachePutSafe(event, req, res);
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req, isNavigation ? { ignoreSearch: true } : undefined);
        if (cached) {
          if (!isNavigation) return cached;
          if (path.includes("/wiki")) {
            const scriptsReady = await hasCachedScriptAssets(cached, req.url);
            if (!scriptsReady) {
              return buildOfflineHtmlResponse(
                "PIXTEL Wiki — Đang Ngoại Tuyến",
                "PIXTEL Wiki chưa có bộ nhớ đệm ngoại tuyến",
                "Hãy mở trang PIXTEL Wiki ít nhất 1 lần khi có mạng để lưu dữ liệu bách khoa trên thiết bị.",
                "../"
              );
            }
          } else if (path.includes("/admin")) {
            const scriptsReady = await hasCachedScriptAssets(cached, req.url);
            if (!scriptsReady) {
              return buildOfflineHtmlResponse(
                "PIXTEL Admin — Đang Ngoại Tuyến",
                "Bảng Quản Trị cần kết nối mạng",
                "Vui lòng kết nối Internet để tải giao diện và xác thực máy chủ quản trị PIXTEL.",
                "./"
              );
            }
          }
          return cached;
        }
        if (!isNavigation) return new Response("", { status: 503, statusText: "Offline" });

        if (path.includes("/admin")) {
          const adminDoc = await caches.match("./admin.html");
          if (adminDoc && (await hasCachedScriptAssets(adminDoc, req.url))) {
            return adminDoc;
          }
          return buildOfflineHtmlResponse(
            "PIXTEL Admin — Đang Ngoại Tuyến",
            "Bảng Quản Trị cần kết nối mạng",
            "Vui lòng kết nối Internet để tải giao diện và xác thực máy chủ quản trị PIXTEL.",
            "./"
          );
        }

        if (path.includes("/wiki")) {
          const wikiDoc = await caches.match("./wiki/index.html");
          if (wikiDoc && (await hasCachedScriptAssets(wikiDoc, req.url))) {
            return wikiDoc;
          }
          return buildOfflineHtmlResponse(
            "PIXTEL Wiki — Đang Ngoại Tuyến",
            "PIXTEL Wiki chưa có bộ nhớ đệm ngoại tuyến",
            "Hãy mở trang PIXTEL Wiki ít nhất 1 lần khi có mạng để lưu dữ liệu bách khoa trên thiết bị.",
            "../"
          );
        }

        const rootDoc = await caches.match("./index.html");
        return (
          rootDoc ||
          buildOfflineHtmlResponse(
            "PIXTEL — Đang Ngoại Tuyến",
            "Không có kết nối mạng",
            "PIXTEL hiện chưa sẵn sàng ngoại tuyến trên trình duyệt này. Vui lòng kiểm tra kết nối và thử lại.",
            "./"
          )
        );
      })
  );
});
