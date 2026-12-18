/* Keeps Dispatch's own files on the device, so it opens without a connection (posts being written are kept by the app
   itself). Requests to Google pass straight through. Each file is fetched fresh when there's a connection. */
const CACHE = "dispatch-1";
const SHELL = ["./", "index.html", "app.css", "app.js", "google.js", "manifest.webmanifest", "icon-180.png", "icon-512.png", "../logbook/app.css"];

self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("dispatch-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if(e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if(r.ok){ const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match("index.html"))));
});
