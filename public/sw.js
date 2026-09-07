const CACHE_NAME = "ot-upa-insight-v1"
const PRECACHE_PATHS = [
  "/offline",
  "/manifest.webmanifest",
  "/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon-180.png",
]

function isNextInternalRequest(request, url) {
  return (
    request.headers.get("Accept")?.includes("text/x-component") ||
    request.headers.has("RSC") ||
    request.headers.has("Next-Router-State-Tree") ||
    url.pathname.startsWith("/_next/data/")
  )
}

function cacheFirst(request) {
  return caches.match(request).then((cached) => {
    if (cached) return cached
    return fetch(request).then((response) => {
      if (response.ok) {
        void caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone()))
      }
      return response
    })
  })
}

function staleWhileRevalidate(request) {
  return caches.match(request).then((cached) => {
    const network = fetch(request)
      .then((response) => {
        if (response.ok) {
          void caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone()))
        }
        return response
      })
      .catch(() => cached)
    return cached || network
  })
}

self.addEventListener("install", (event) => {
  self.skipWaiting()
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_PATHS)))
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      ),
    ]),
  )
})

self.addEventListener("fetch", (event) => {
  const { request } = event
  if (request.method !== "GET" || (request.cache === "only-if-cached" && request.mode !== "same-origin")) {
    return
  }

  const url = new URL(request.url)
  if (url.origin !== self.location.origin || isNextInternalRequest(request, url) || url.pathname.startsWith("/api/")) {
    return
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(
        () =>
          caches.match("/offline").then(
            (offlinePage) =>
              offlinePage ||
              new Response("<!doctype html><title>Offline</title><h1>Internet terputus</h1>", {
                headers: { "Content-Type": "text/html; charset=utf-8" },
              }),
          ),
      ),
    )
    return
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request))
    return
  }

  if (
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/icon.svg"
  ) {
    event.respondWith(staleWhileRevalidate(request))
  }
})
