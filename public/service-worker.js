const CACHE_NAME = 'smart-repair-pro-v7';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './assets/aistudio/Gemini_Generated_Image_f3f4858e3ad0205a_973c523f.png',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

// Perform install steps and activate immediately
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        return cache.addAll(ASSETS_TO_CACHE).catch(err => {
          console.warn('Skipped caching some static assets:', err);
        });
      })
      .then(() => self.skipWaiting())
  );
});

// Clean up all old caches on activation and claim active clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('Purging old PWA cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Support direct messages from the app (e.g. force skip waiting or clear cache)
self.addEventListener('message', (event) => {
  if (event.data) {
    if (event.data.type === 'SKIP_WAITING') {
      self.skipWaiting();
    }
    if (event.data.type === 'CLEAR_CACHE') {
      caches.keys().then((keys) => {
        return Promise.all(keys.map((k) => caches.delete(k)));
      }).then(() => {
        self.clients.claim();
      });
    }
  }
});

// Intercept fetch requests
self.addEventListener('fetch', (event) => {
  // Only handle GET requests
  if (event.request.method !== 'GET') return;
  
  const url = new URL(event.request.url);
  
  // Skip external Google APIs, Firebase auth, Firestore, and internal backend API routes
  if (
    url.origin !== self.location.origin || 
    url.pathname.startsWith('/api/') || 
    url.pathname.includes('googleapis.com') ||
    url.pathname.includes('firebase')
  ) {
    return;
  }

  // 1. Navigation / HTML Requests: ALWAYS NETWORK-FIRST
  // This guarantees that refreshing the page always fetches the newest application code!
  const isNavigation = event.request.mode === 'navigate' || 
                       (event.request.headers.get('accept') && event.request.headers.get('accept').includes('text/html'));

  if (isNavigation) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseClone);
            });
          }
          return networkResponse;
        })
        .catch(() => {
          // If offline, serve cached index.html
          return caches.match(event.request).then((cached) => {
            return cached || caches.match('./index.html') || caches.match('./');
          });
        })
    );
    return;
  }

  // 2. Static Assets (JS, CSS, icons, images): Stale-While-Revalidate with active network refresh
  event.respondWith(
    caches.match(event.request)
      .then((cachedResponse) => {
        const fetchPromise = fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseToCache);
            });
          }
          return networkResponse;
        }).catch(() => {
          // Network failed, nothing to do if cached response exists
          return cachedResponse;
        });

        // Return cached response immediately if available, while updating cache in background
        return cachedResponse || fetchPromise;
      })
  );
});
