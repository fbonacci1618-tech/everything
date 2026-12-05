/* APLACADOS CLIENTS : met l'application en cache pour un démarrage rapide (les données viennent de Supabase). */
const CACHE = "aplacados-clients-v1";
const BASE = new URL(self.registration.scope).pathname;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll([BASE, BASE + "manifest.webmanifest", BASE + "logo.png", BASE + "apple-touch-icon.png"])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("aplacados-clients-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || !url.pathname.startsWith(BASE)) return;
  // Pages : réseau d'abord (toujours la dernière version), cache si hors ligne
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then(r => { const copie = r.clone(); caches.open(CACHE).then(c => c.put(req, copie)); return r; })
      .catch(() => caches.match(req).then(r => r || caches.match(BASE))));
    return;
  }
  // Fichiers de l'app (noms uniques) : cache d'abord
  if (url.pathname.includes("/_next/static/")) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { const copie = res.clone(); caches.open(CACHE).then(c => c.put(req, copie)); return res; })));
    return;
  }
  e.respondWith(caches.match(req).then(r => { const reseau = fetch(req).then(res => { const copie = res.clone(); caches.open(CACHE).then(c => c.put(req, copie)); return res; }).catch(() => r); return r || reseau; }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(ws => ws.length ? ws[0].focus() : self.clients.openWindow(e.notification.data?.url || BASE)));
});
