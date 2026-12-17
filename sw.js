const CACHE_NAME = "syqorva-shell-v14";
const PRECACHE_ASSETS = [
  "/assets/images/syqorva-mark.jpg",
  "/assets/images/icon-192.png",
  "/assets/images/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS)).catch(() => null)
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (
    event.request.mode === "navigate" ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/assets/js/config.js") ||
    url.origin !== self.location.origin
  ) {
    return;
  }

  const req =
    url.pathname.endsWith(".js") || url.pathname.endsWith(".css")
      ? new Request(event.request, { cache: "no-cache" })
      : event.request;

  event.respondWith(
    fetch(req).catch(() => caches.match(event.request))
  );
});
