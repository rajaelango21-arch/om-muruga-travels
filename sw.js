const CACHE_NAME = "omt-booking-v3";
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(["./", "./index.html"])));
  self.skipWaiting();
});
self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

/* Real background push notifications */
self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; }
  catch (_) { payload = {body: event.data ? event.data.text() : ""}; }
  const title = payload.title || "OM MURUGA TRAVELS – New Booking!";
  const options = {
    body: payload.body || "புதிய Booking வந்துள்ளது. Driver App திறந்து பாருங்கள்.",
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    tag: payload.tag || "omt-new-booking",
    renotify: true,
    requireInteraction: true,
    data: {url: payload.url || "./OM_MURUGA_TRAVELS_Driver_App.html"}
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL(event.notification.data && event.notification.data.url || "./OM_MURUGA_TRAVELS_Driver_App.html", self.location.origin).href;
  event.waitUntil((async()=>{
    const clientsList = await self.clients.matchAll({type:"window",includeUncontrolled:true});
    for (const client of clientsList) {
      if (client.url.startsWith(self.location.origin)) { await client.focus(); return; }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
/* Preserve the existing offline fetch fallback */
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  event.respondWith(fetch(event.request).catch(() =>
    caches.match(event.request).then(response => response || caches.match("./"))
  ));
});
