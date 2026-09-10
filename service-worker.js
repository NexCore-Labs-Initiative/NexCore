/* Improved Service Worker — robust caching, offline fallback, and runtime strategies */
const CACHE_VERSION = 'v3.5.0';
const CACHE_BUILD = '20261205.intelligence-enhancements.1';
const CACHE_PREFIX = 'nexcore-cache-';
const CACHE_NAME = `${CACHE_PREFIX}${CACHE_VERSION}-${CACHE_BUILD}`;
const IMAGE_CACHE_PREFIX = 'nexcore-images-';
const IMAGE_CACHE = `${IMAGE_CACHE_PREFIX}${CACHE_VERSION}-${CACHE_BUILD}`;

const PRECACHE_URLS = [
  '/assets/css/intelligence.css',
  '/assets/js/intelligence-core.js',
  '/assets/js/intelligence.js',
  '/careers',
  '/careers.html',
  '/ar/careers',
  '/ar/careers.html',
  '/assets/css/careers.css',
  '/assets/js/careers.js',
  '/',
  '/index.html',
  '/ar',
  '/ar/index.html',
  '/hub',
  '/hub.html',
  '/ar/hub',
  '/ar/hub.html',
  '/initiatives',
  '/initiatives.html',
  '/ar/initiatives',
  '/ar/initiatives.html',
  '/contribute',
  '/contribute.html',
  '/ar/contribute',
  '/ar/contribute.html',
  '/how-to-use',
  '/how-to-use.html',
  '/ar/how-to-use',
  '/ar/how-to-use.html',
  '/pricing',
  '/pricing.html',
  '/ar/pricing',
  '/ar/pricing.html',
  '/pricing-policy',
  '/pricing-policy.html',
  '/ar/pricing-policy',
  '/ar/pricing-policy.html',
  '/faq',
  '/faq.html',
  '/ar/faq',
  '/ar/faq.html',
  '/roadmap',
  '/roadmap.html',
  '/ar/roadmap',
  '/ar/roadmap.html',
  '/history',
  '/history.html',
  '/ar/history',
  '/ar/history.html',
  '/releases',
  '/releases.html',
  '/ar/releases',
  '/ar/releases.html',
  '/terms',
  '/terms.html',
  '/ar/terms',
  '/ar/terms.html',
  '/privacy-policy',
  '/privacy-policy.html',
  '/ar/privacy-policy',
  '/ar/privacy-policy.html',
  '/intelligence',
  '/intelligence.html',
  '/ar/intelligence',
  '/ar/intelligence.html',

  '/project',
  '/project.html',
  '/ar/project',
  '/ar/project.html',
  '/account',
  '/account.html',
  '/ar/account',
  '/ar/account.html',
  '/auth',
  '/auth.html',
  '/ar/auth',
  '/ar/auth.html',
  '/dashboard',
  '/dashboard.html',
  '/ar/dashboard',
  '/ar/dashboard.html',
  '/admin-users',
  '/admin-users.html',
  '/ar/admin-users',
  '/ar/admin-users.html',
  '/embed',
  '/embed.html',
  '/order-confirmation',
  '/order-confirmation.html',
  '/ar/order-confirmation',
  '/ar/order-confirmation.html',
  '/offline',
  '/offline.html',
  '/ar/offline',
  '/ar/offline.html',
  '/googleb60d962a5a64f048.html',

  '/assets/css/style.css',
  '/assets/css/team-id-cards.css',
  '/assets/css/ai-chat.css',
  '/assets/css/arabic.css',
  '/assets/css/admin-button.css',
  '/assets/css/unminified-css.css',
  '/assets/css/cookies.css',
  '/assets/css/project-categories.css',
  '/assets/css/roadmap.css',
  '/assets/css/initiatives.css',
  '/assets/css/initiatives-admin.css',
  '/assets/css/contribute.css',
  '/assets/css/history.css?v=20261205.2',
  '/assets/js/script.js',
  '/assets/js/team-id-cards.js',
  '/assets/js/ai-chat.js',
  '/assets/js/auth-ui-db.js',
  '/assets/js/unminified-js.js',
  '/assets/js/newsletter.js',
  '/assets/js/cookie-consent.js',
  '/assets/js/cookies.js',
  '/assets/js/project-categories.js',
  '/assets/js/roadmap.js',
  '/assets/js/initiatives.js',
  '/assets/js/initiatives-admin.js',
  '/assets/js/contribute.js',
  '/assets/js/history.js?v=20261205.1',
  '/assets/js/supabase-client.js',
  '/assets/js/count-up.js',
  '/assets/js/github-contributions.js',
  '/assets/data/releases.json',
  '/version.js',

  '/assets/images/nexcore-appicon.webp',
  '/assets/images/nexcore-logo.webp',
  '/assets/images/nexcore-icon.png',
  '/assets/images/ceopic.webp',
  '/assets/images/team-id-ncl-0001.png',
  '/assets/images/team-id-ncl-0002.png',
  '/assets/images/oman.webp',
  '/assets/images/development-history-poster.webp',
  '/assets/images/nexcore-word.webp',

  '/manifest.json',
  '/sitemap.xml',
  '/robots.txt'
];

// Maximum entries for runtime caches
const MAX_IMAGE_ENTRIES = 60;

// Utility: trim cache to size
async function trimCache(cacheName, maxItems) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxItems) {
    await cache.delete(keys[0]);
    await trimCache(cacheName, maxItems);
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();

  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Try to addAll, but fall back to individually adding to avoid failing install on single 404
    try {
      await cache.addAll(PRECACHE_URLS);
    } catch (err) {
      console.warn('Precaching failed, attempting individual cache adds', err);
      for (const url of PRECACHE_URLS) {
        try { await cache.add(url); } catch (e) { /* ignore individual failures */ }
      }
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Enable navigation preload if supported
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.enable(); } catch (e) { /* ignore */ }
    }

    // Cleanup old caches for both app and image caches.
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => {
          const isAppCache = k.startsWith(CACHE_PREFIX);
          const isImageCache = k.startsWith(IMAGE_CACHE_PREFIX);
          if (!isAppCache && !isImageCache) return false;
          return k !== CACHE_NAME && k !== IMAGE_CACHE;
        })
        .map((k) => caches.delete(k))
    );

    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Ignore non-GET requests
  if (request.method !== 'GET') return;
  // Never persist private editorial responses or management pages.
  if ((url.pathname.startsWith('/api/admin/') || url.pathname.startsWith('/api/integrations/')) || /\/study-hub-admin(?:\.html)?$/.test(url.pathname)) return;

  // External video stays network-only and is never added to a NexCore cache.
  if (url.hostname === 'www.youtube-nocookie.com' || url.hostname.endsWith('.youtube.com') || url.hostname.endsWith('.googlevideo.com')) {
    return;
  }

  // Intelligence manages short-lived public search caching itself. Never persist
  // AI usage responses or serve an old catalogue indefinitely from the PWA cache.
  if (url.origin === self.location.origin && url.pathname === '/api/ai') return;

  // Navigation requests (HTML): network-first with fallback to cache => good for SPAs and content updates
  if (request.mode === 'navigate' || (request.headers.get('accept') || '').includes('text/html')) {
    event.respondWith((async () => {
      try {
        const preloadResp = await event.preloadResponse;
        if (preloadResp) {
          if (url.origin === self.location.origin && preloadResp.ok) {
            const cache = await caches.open(CACHE_NAME);
            cache.put(request, preloadResp.clone());
          }
          return preloadResp;
        }

        const networkResp = await fetch(request);
        if (url.origin === self.location.origin && networkResp.ok) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(request, networkResp.clone());
        }
        return networkResp;
      } catch (err) {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request)
          || await cache.match(url.pathname)
          || await cache.match('/index.html')
          || await cache.match('/offline.html');
        return cached || Response.error();
      }
    })());
    return;
  }

  // Images: cache-first, with runtime limit
  if (request.destination === 'image') {
    event.respondWith((async () => {
      const cache = await caches.open(IMAGE_CACHE);
      const cached = await cache.match(request) || await caches.match(request, { cacheName: CACHE_NAME });
      if (cached) return cached;
      try {
        const resp = await fetch(request);
        if (resp && resp.ok) {
          cache.put(request, resp.clone());
          trimCache(IMAGE_CACHE, MAX_IMAGE_ENTRIES);
        }
        return resp;
      } catch (err) {
        // Return a tiny transparent placeholder image (1x1) to prevent broken UI
        return new Response(
          '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>',
          { headers: { 'Content-Type': 'image/svg+xml' } }
        );
      }
    })());
    return;
  }

  // For CSS/JS: stale-while-revalidate for same-origin only; cross-origin should use network-first
  if (request.destination === 'style' || request.destination === 'script' || request.destination === 'worker') {
    // If this is a cross-origin asset (CDN), prefer network (don't cache CDN responses here)
    if (url.origin !== self.location.origin) {
      event.respondWith((async () => {
        try {
          const resp = await fetch(request);
          return resp;
        } catch (err) {
          // If network fails, try to fall back to a local cached asset or offline page
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match(request)) || await caches.match('/offline.html') || Response.error();
        }
      })());
      return;
    }

    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      const networkPromise = fetch(request).then((resp) => {
        if (resp && resp.ok) cache.put(request, resp.clone());
        return resp;
      }).catch(() => null);
      return cached || (await networkPromise) || caches.match('/offline.html');
    })());
    return;
  }

  // Default: try cache, then network
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const resp = await fetch(request);
      if (resp && resp.ok && (request.url.startsWith(self.location.origin))) {
        cache.put(request, resp.clone());
      }
      return resp;
    } catch (err) {
      return caches.match('/offline.html');
    }
  })());
});

// Allow the page to notify the SW to skip waiting on update
self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
