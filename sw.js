/*
  Service worker for Waktu Solat Brunei.
  It shows the notifications sent by push/ (even when the site is closed) and
  opens the site when one is tapped. It does not cache anything, so prayer
  times are always fetched fresh.
*/

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", event => {
  let data = {};
  try {
    data = event.data.json();
  } catch {
    // Always show something: browsers cancel the permission after silent pushes
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Waktu Solat Brunei", {
      body: data.body || "Buka untuk lihat waktu solat.",
      tag: data.tag,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      lang: "ms"
    })
  );
});

self.addEventListener("notificationclick", event => {
  event.notification.close();

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(windows => {
      for (const client of windows) {
        if ("focus" in client) return client.focus();
      }
      return self.clients.openWindow("/");
    })
  );
});
