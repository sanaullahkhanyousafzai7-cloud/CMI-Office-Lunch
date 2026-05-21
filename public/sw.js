const CACHE_NAME = 'cmi-lunch-cache-v1';
const urlsToCache = [
  '/',
  '/index.html',
  '/?view=self-service'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        // Cache resources on install
        return cache.addAll(urlsToCache).catch(err => {
          console.warn('Caching failed on install', err);
        });
      })
  );
});

self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request)
      .then(response => {
        if (response) {
          return response; // Cache hit
        }
        return fetch(event.request); // Serve from network
      })
  );
});
