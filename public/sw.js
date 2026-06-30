// VANGUARD TACTICAL COMMANDER: PROGRESSIVE SERVICE WORKER

const CACHE_NAME = 'lifesaver-tactical-v1';
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/manifest.json'
];

// Install Service Worker
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE).catch(() => {
        // Ignore caching failures in development environment
      });
    })
  );
});

// Activate and Clear Old Caches
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME) {
            return caches.delete(cache);
          }
        })
      );
    })
  );
});

// Fetch Interceptor for offline capability
self.addEventListener('fetch', (event) => {
  // Let network requests go through first, fallback to cache if offline
  event.respondWith(
    fetch(event.request).catch(() => {
      return caches.match(event.request);
    })
  );
});

// Handle push notification requests from client or mock server
self.addEventListener('push', (event) => {
  let data = {
    title: 'Tactical Direct Alert',
    body: 'The clock is ticking. Return to command base immediately.',
    icon: 'https://img.icons8.com/color/192/000000/alarm-clock.png',
    vibrate: [200, 100, 200],
    tag: 'tactical-push'
  };

  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.icon,
      badge: 'https://img.icons8.com/color/192/000000/alarm-clock.png',
      vibrate: data.vibrate,
      tag: data.tag,
      data: data.data || {}
    })
  );
});

// Handle clicking on notifications
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  // Focus or open application window
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes('/') && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
    })
  );
});

// Communication link with foreground React Client for direct state trigger
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'TRIGGER_NOTIFICATION') {
    const { title, body, icon, urgency } = event.data;
    
    // Choose custom vibrate pattern based on urgency
    let vibratePattern = [100, 50, 100];
    if (urgency === 'CRITICAL') vibratePattern = [400, 100, 400, 100, 400];
    else if (urgency === 'HIGH') vibratePattern = [200, 100, 200];

    self.registration.showNotification(title, {
      body: body,
      icon: icon || 'https://img.icons8.com/color/192/000000/alarm-clock.png',
      badge: 'https://img.icons8.com/color/192/000000/alarm-clock.png',
      vibrate: vibratePattern,
      tag: 'state-reminders',
      requireInteraction: urgency === 'CRITICAL' || urgency === 'HIGH'
    });
  }
});
