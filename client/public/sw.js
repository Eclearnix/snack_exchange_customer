const CACHE_NAME = 'se-counter-pwa-v9';

const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#047857" />
    <title>Snack Exchange POS — Offline</title>
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        background: #f1f5f9;
        color: #0f172a;
        font-family: Inter, system-ui, -apple-system, sans-serif;
      }
      .card {
        width: 100%;
        max-width: 380px;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 24px;
        padding: 28px 24px;
        text-align: center;
        box-shadow: 0 20px 45px rgba(15, 23, 42, 0.12);
      }
      .icon {
        width: 56px;
        height: 56px;
        margin: 0 auto 16px;
        border-radius: 16px;
        background: #fffbeb;
        border: 1px solid #fde68a;
        color: #d97706;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 26px;
      }
      h1 { font-size: 18px; font-weight: 800; color: #0f172a; }
      p { margin-top: 8px; font-size: 13px; color: #475569; line-height: 1.5; }
      .pill {
        margin-top: 16px;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 7px 14px;
        border-radius: 9999px;
        background: #ecfdf5;
        border: 1px solid #a7f3d0;
        color: #065f46;
        font-size: 12px;
        font-weight: 700;
      }
      .dot {
        width: 8px;
        height: 8px;
        border-radius: 9999px;
        background: #047857;
        animation: pulse 1.2s infinite ease-in-out;
      }
      .btn {
        margin-top: 18px;
        width: 100%;
        padding: 11px 16px;
        border: none;
        border-radius: 12px;
        background: #047857;
        color: #ffffff;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
      }
      @keyframes pulse {
        0%, 100% { opacity: 0.35; transform: scale(0.9); }
        50% { opacity: 1; transform: scale(1.15); }
      }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="icon">!</div>
      <h1>Network connection Failed</h1>
      <p>Network connection Failed.. trying to reconnect..</p>
      <div class="pill">
        <span class="dot"></span>
        <span>Reconnecting automatically...</span>
      </div>
      <button class="btn" onclick="tryReconnect()">Retry Connection</button>
    </div>
    <script>
      function tryReconnect() {
        if (navigator.onLine) {
          window.location.reload();
        }
      }
      window.addEventListener('online', function () {
        window.location.reload();
      });
      setInterval(function () {
        if (navigator.onLine) {
          fetch('/api/health', { cache: 'no-store' })
            .then(function (r) { if (r.ok || r.status < 500) window.location.reload(); })
            .catch(function () {});
        }
      }, 3500);
    </script>
  </body>
</html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(['/']).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/socket.io')) return;

  // Cache-first for static product images, videos, icons, and hashed Vite assets
  if (
    url.pathname.startsWith('/videos/') ||
    url.pathname.startsWith('/images/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/assets/')
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(request, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  // Network-first for app shell & routes, with cached shell or offline card fallback
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(request, copy));
        }
        return res;
      })
      .catch(async () => {
        const cached = (await caches.match(request)) || (await caches.match('/'));
        if (cached) return cached;
        if (request.mode === 'navigate') {
          return new Response(OFFLINE_FALLBACK_HTML, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        }
        return Response.error();
      })
  );
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : 'New QR order received.' };
  }

  const title = payload.title || 'New QR Order';
  const options = {
    body: payload.body || 'Tap to view & accept the incoming order.',
    icon: '/images/snack-exchange-logo.jpg',
    badge: '/images/snack-exchange-logo.jpg',
    tag: payload.tag || `qr-order-${Date.now()}`,
    renotify: true,
    requireInteraction: true,
    vibrate: [200, 100, 200],
    data: { url: payload.url || '/customer/orders-hub' },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/customer/orders-hub';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) {
            return client.navigate(targetUrl);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
