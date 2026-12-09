const CACHE_NAME = "pixtel-pwa-v4.5-perf";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./wiki/index.html",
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
        return fetch(req).then((res) => {
          cachePutSafe(event, req, res);
          return res;
        });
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
        return networkPromise.then((res) => res || Response.error());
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
      .catch(() =>
        caches.match(req, isNavigation ? { ignoreSearch: true } : undefined).then((cached) => {
          if (cached) return cached;
          if (!isNavigation) return Response.error();
          if (path.includes("/admin")) {
            return caches.match("./admin.html");
          }
          if (path.includes("/wiki")) {
            return caches.match("./wiki/index.html").then((wikiDoc) => wikiDoc || caches.match("./index.html"));
          }
          return caches.match("./index.html");
        })
      )
  );
});
