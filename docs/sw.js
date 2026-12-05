/* Permet à l'app de fonctionner sans internet : les fichiers de l'app sont gardés sur l'iPhone. */
const CACHE = "aplacados-v1.2.2";
const FICHIERS = ["./", "index.html", "app.css", "js/db.js", "js/app.js", "js/pdf.js", "img/logo-devis.jpg", "manifest.webmanifest",
  "img/header.png", "img/header-glass.png", "img/apple-touch-icon.png", "img/icon-192.png", "img/icon-512.png"];

self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS))); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("aplacados-v") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("message", e => { if (e.data === "activer") self.skipWaiting(); });
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  if (new URL(req.url).pathname.includes("/clients/")) return; // nouvelle app APLACADOS CLIENTS
  const chemin = new URL(req.url).pathname;
  if (req.mode === "navigate" && (chemin.endsWith("/") || chemin.endsWith("/index.html"))) {
    e.respondWith(caches.match("index.html").then(r => r || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});
