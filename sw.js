const CACHE_NAME = 'paddy-guard-v2.0.0';
const OFFLINE_URL = '/offline.html';

// Assets to cache on install
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/admin.html',
  '/farmer.html',
  '/region.html',
  '/offline.html',
  '/css/style.css',
  '/js/login.js',
  '/js/admin.js',
  '/js/farmer.js',
  '/js/region.js',
  '/manifest.json',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
];

// Install event - cache static assets
self.addEventListener('install', (event) => {
  console.log('[Service Worker] Installing...');
  
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[Service Worker] Caching static assets');
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => {
        console.log('[Service Worker] Skip waiting');
        return self.skipWaiting();
      })
      .catch((error) => {
        console.error('[Service Worker] Installation failed:', error);
      })
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  console.log('[Service Worker] Activating...');
  
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName !== CACHE_NAME) {
              console.log('[Service Worker] Deleting old cache:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => {
        console.log('[Service Worker] Claiming clients');
        return self.clients.claim();
      })
  );
});

// Fetch event - network first, then cache
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  
  // Skip non-GET requests
  if (request.method !== 'GET') {
    return;
  }
  
  // Skip chrome extensions
  if (url.protocol === 'chrome-extension:') {
    return;
  }
  
  // API requests - network only with offline fallback
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Clone and cache successful responses
          if (response.ok) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return response;
        })
        .catch(() => {
          // Try to get from cache if offline
          return caches.match(request)
            .then((cached) => {
              if (cached) {
                return cached;
              }
              // Return offline indicator
              return new Response(
                JSON.stringify({ 
                  error: 'Offline', 
                  offline: true,
                  message: 'You are currently offline. Please check your connection.' 
                }),
                { 
                  headers: { 'Content-Type': 'application/json' },
                  status: 503
                }
              );
            });
        })
    );
    return;
  }
  
  // Images - cache first, then network
  if (request.destination === 'image' || url.pathname.startsWith('/uploads/')) {
    event.respondWith(
      caches.match(request)
        .then((cached) => {
          if (cached) {
            return cached;
          }
          
          return fetch(request)
            .then((response) => {
              if (response.ok) {
                const responseClone = response.clone();
                caches.open(CACHE_NAME).then((cache) => {
                  cache.put(request, responseClone);
                });
              }
              return response;
            })
            .catch(() => {
              // Return placeholder image for offline
              return new Response('', { status: 404 });
            });
        })
    );
    return;
  }

  // HTML, JS, and CSS should update immediately during active development.
  if (request.mode === 'navigate' || ['document', 'script', 'style'].includes(request.destination)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return response;
        })
        .catch(() => {
          return caches.match(request).then((cached) => {
            if (cached) return cached;
            if (request.mode === 'navigate') return caches.match(OFFLINE_URL);
            return new Response('Offline', { status: 503 });
          });
        })
    );
    return;
  }
  
  // Static assets - cache first, then network
  event.respondWith(
    caches.match(request)
      .then((cached) => {
        if (cached) {
          // Return cached and update in background
          fetch(request)
            .then((response) => {
              if (response.ok) {
                caches.open(CACHE_NAME).then((cache) => {
                  cache.put(request, response);
                });
              }
            })
            .catch(() => {});
          
          return cached;
        }
        
        // Not in cache, fetch from network
        return fetch(request)
          .then((response) => {
            if (response.ok) {
              const responseClone = response.clone();
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(request, responseClone);
              });
            }
            return response;
          })
          .catch(() => {
            // Show offline page for navigation requests
            if (request.mode === 'navigate') {
              return caches.match(OFFLINE_URL);
            }
            return new Response('Offline', { status: 503 });
          });
      })
  );
});

// Background sync for offline photo uploads
self.addEventListener('sync', (event) => {
  console.log('[Service Worker] Background sync:', event.tag);
  
  if (event.tag === 'sync-photos') {
    event.waitUntil(syncPhotos());
  }
  
  if (event.tag === 'sync-yields') {
    event.waitUntil(syncYields());
  }
});

async function syncPhotos() {
  try {
    const cache = await caches.open('pending-uploads');
    const requests = await cache.keys();
    
    for (const request of requests) {
      if (request.url.includes('pending-photo')) {
        const response = await cache.match(request);
        const data = await response.json();
        
        // Try to upload
        const uploadResponse = await fetch('/api/photos/upload.php', {
          method: 'POST',
          headers: {
            'Authorization': data.token
          },
          body: data.formData
        });
        
        if (uploadResponse.ok) {
          await cache.delete(request);
          console.log('[Service Worker] Photo synced successfully');
        }
      }
    }
  } catch (error) {
    console.error('[Service Worker] Photo sync failed:', error);
  }
}

async function syncYields() {
  try {
    const cache = await caches.open('pending-uploads');
    const requests = await cache.keys();
    
    for (const request of requests) {
      if (request.url.includes('pending-yield')) {
        const response = await cache.match(request);
        const data = await response.json();
        
        // Try to upload
        const uploadResponse = await fetch('/api/plots/update_yield.php', {
          method: 'POST',
          headers: {
            'Authorization': data.token,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(data.payload)
        });
        
        if (uploadResponse.ok) {
          await cache.delete(request);
          console.log('[Service Worker] Yield synced successfully');
        }
      }
    }
  } catch (error) {
    console.error('[Service Worker] Yield sync failed:', error);
  }
}

// Push notifications
self.addEventListener('push', (event) => {
  console.log('[Service Worker] Push received:', event);
  
  const options = {
    body: event.data ? event.data.text() : 'New update available',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-72x72.png',
    vibrate: [200, 100, 200],
    tag: 'paddy-guard-notification',
    requireInteraction: false
  };
  
  event.waitUntil(
    self.registration.showNotification('Paddy Guard', options)
  );
});

// Notification click
self.addEventListener('notificationclick', (event) => {
  console.log('[Service Worker] Notification clicked');
  
  event.notification.close();
  
  event.waitUntil(
    clients.openWindow('/')
  );
});

// Message handling for cache updates
self.addEventListener('message', (event) => {
  console.log('[Service Worker] Message received:', event.data);
  
  if (event.data.action === 'skipWaiting') {
    self.skipWaiting();
  }
  
  if (event.data.action === 'clearCache') {
    event.waitUntil(
      caches.keys().then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => caches.delete(cacheName))
        );
      })
    );
  }
});
