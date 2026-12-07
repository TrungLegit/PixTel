const CACHE_NAME = "pixtel-pwa-v4.4-perf";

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

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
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

  const urlObj = new URL(req.url);
  const isSfxAsset = urlObj.pathname.includes("/sfx/");
  const isHashedAsset = urlObj.pathname.includes("/assets/") && !urlObj.pathname.includes("/assets/ui/");

  // Cache-first fast path for immutable `/sfx/` audio buffers and Vite-hashed `/assets/*` bundles
  if (isSfxAsset || isHashedAsset) {
    event.respondWith(
      caches.match(req, isSfxAsset ? { ignoreSearch: true } : undefined).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone));
          }
          return res;
        });
      })
    );
    return;
  }

  // Network-first with offline cache fallback for HTML/JS/CSS app shell
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((cached) => {
          if (cached) return cached;
          if (urlObj.pathname.includes("/wiki")) {
            return caches.match("./wiki/index.html").then((wikiDoc) => wikiDoc || caches.match("./index.html"));
          }
          return caches.match("./index.html");
        })
      )
  );
});
