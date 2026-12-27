const CACHE_NAME = "ai-gf-pwa-v5";
const STATIC_ASSETS = [
  "/",
  "/icon.svg",
  "/icon-192x192.png",
  "/icon-512x512.png",
  "/assets/aistudio/file_000000004f4c9208806bd5fdad9e0380_20fae752.png",
  "/assets/aistudio/file_0000000027c892089022741ac6c19af5_70d4ac4a.png",
  "/assets/aistudio/file_00000000f368921199e7f94344b518ff_a641ad41.png",
  "/assets/aistudio/file_000000005fc492118798c6563da17be0_2085a0c3.png",
  "/assets/aistudio/file_0000000013409208b63a40d5e2e2e944_914a479b.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (url.pathname.startsWith("/models/")) return;

  // Network-first for HTML navigations and Next.js JS/CSS chunks to prevent hydration mismatches
  if (req.mode === "navigate" || url.pathname.startsWith("/_next/")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && !url.pathname.includes("webpack-hmr")) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || (req.mode === "navigate" ? caches.match("/") : undefined)))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(
      (cached) =>
        cached ||
        fetch(req)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached)
    )
  );
});
