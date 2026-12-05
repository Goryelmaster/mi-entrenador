// Guarda la app en el celular para que abra sin internet.
const CACHE = "mi-entrenador-v11";
const FILES = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k.startsWith("mi-entrenador")).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Páginas: primero internet (máx. 4 s), si falla usa lo guardado.
async function networkFirst(req, cache) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    let res;
    try { res = await fetch(req, { cache: "no-store", signal: ctrl.signal }); }
    finally { clearTimeout(t); }
    if (res && res.ok) cache.put(req, res.clone());
    if (res && res.ok) return res;
    throw new Error("bad");
  } catch (err) {
    const hit = (await cache.match(req, { ignoreSearch: true })) || (await cache.match("./index.html"));
    if (hit) return hit;
    return Response.error();
  }
}

// Resto: primero lo guardado; si hay internet, actualiza en segundo plano (incluye la tipografía de Google Fonts).
async function staleWhileRevalidate(req, cache, sameOrigin) {
  const hit = await cache.match(req, { ignoreSearch: sameOrigin });
  const net = fetch(req, { cache: "no-cache" }).then(res => {
    if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
    return res;
  }).catch(() => hit);
  return hit || net;
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === location.origin;
  const ok = sameOrigin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!ok) return;
  const isPage = sameOrigin && (req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith("index.html"));
  e.respondWith(caches.open(CACHE).then(cache => isPage ? networkFirst(req, cache) : staleWhileRevalidate(req, cache, sameOrigin)));
});
