const CACHE = "schoolplus-v1";   // change v1 to v2 if you ever need to force everyone to refresh

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(["offline.html", "icon-192.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never save database or login traffic: records are always live
  if (url.hostname.endsWith("supabase.co")) return;

  // Pinned libraries on the CDN never change: use the saved copy
  if (url.hostname === "cdn.jsdelivr.net") {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    })));
    return;
  }
  if (url.origin !== location.origin) return;

  // Our own pages: fresh from the network, but fall back to the saved copy when slow or offline
  e.respondWith(new Promise(resolve => {
    let settled = false;
    const timer = setTimeout(() => {
      caches.match(req).then(hit => { if (hit && !settled) { settled = true; resolve(hit); } });
    }, 4000);
    fetch(req).then(res => {
      clearTimeout(timer);
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      if (!settled) { settled = true; resolve(res); }
    }).catch(() => {
      clearTimeout(timer);
      caches.match(req).then(hit => {
        if (!settled) {
          settled = true;
          resolve(hit || (req.mode === "navigate" ? caches.match("offline.html") : Response.error()));
        }
      });
    });
  }));
});