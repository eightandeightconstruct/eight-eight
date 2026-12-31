self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function toSafePortalUrl(raw) {
  if (typeof raw !== 'string') return '/portal/notifications';
  if (!raw.startsWith('/portal')) return '/portal/notifications';
  if (raw.startsWith('//')) return '/portal/notifications';
  return raw;
}

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: 'Eight&Eight Alert', body: event.data ? event.data.text() : 'You have a new notification.' };
  }

  const title = typeof payload.title === 'string' && payload.title.trim() ? payload.title.trim() : 'Eight&Eight Alert';
  const body = typeof payload.body === 'string' ? payload.body : 'Open the portal to review this update.';
  const url = toSafePortalUrl(payload.url);
  const tag = typeof payload.tag === 'string' && payload.tag ? payload.tag : 'eightandeight-alert';
  const severity = payload.severity || 'info';

  const options = {
    body,
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-192x192.png',
    tag,
    renotify: true,
    vibrate: severity === 'urgent' ? [200, 80, 200, 80, 200] : [140, 60, 140],
    requireInteraction: severity === 'urgent',
    data: { url },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = toSafePortalUrl(event.notification.data && event.notification.data.url);
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.navigate(targetUrl).then(() => client.focus()).catch(() => client.focus());
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});