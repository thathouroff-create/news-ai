'use strict';

const APP_VERSION = '4.8.2';
const CACHE_NAME = 'news-ai-v' + APP_VERSION;
const STATIC_ASSETS = [
  './',
  './index.html',
  './styles.css?v=4.8.2',
  './js/theme-boot.js?v=4.8.2',
  './js/icons.js?v=4.8.2',
  './js/shared-core.js?v=4.8.2',
  './js/core.js?v=4.8.2',
  './js/storage.js?v=4.8.2',
  './js/ranking.js?v=4.8.2',
  './js/ui.js?v=4.8.2',
  './js/app.js?v=4.8.2',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/apple-touch-icon.png'
];

// High-cardinality query-keyed translation APIs are already bounded in localStorage['news_tr'] (<=300).
// Caching them in CacheStorage causes unbounded origin quota growth and cross-query poisoning.
const BYPASS_CACHE_HOSTS = new Set([
  'translate.googleapis.com',
  'api.mymemory.translated.net'
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (event.data === 'CLEAR_OFFLINE_DATA' || (event.data && event.data.type === 'CLEAR_OFFLINE_DATA')) {
    event.waitUntil(
      caches.open(CACHE_NAME)
        .then((cache) => cache.keys().then((reqs) => Promise.all(
          reqs
            .filter((r) => {
              try {
                const u = new URL(r.url);
                return /\/data\/[^/]+\.json$/i.test(u.pathname) || u.hostname === 'api.open-meteo.com';
              } catch { return false; }
            })
            .map((r) => cache.delete(r))
        )))
        .then(() => {
          if (event.ports && event.ports[0]) {
            event.ports[0].postMessage({ ok: true });
          }
        })
        .catch(() => {
          if (event.ports && event.ports[0]) {
            event.ports[0].postMessage({ ok: false });
          }
        })
    );
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((n) => n.startsWith('news-ai-') && n !== CACHE_NAME).map((n) => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

function fetchWithTimeout(request, ms) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer = null;
  return new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      if (controller) {
        try { controller.abort(); } catch {}
      }
      reject(new Error('timeout'));
    }, ms);
    const opts = controller ? { signal: controller.signal } : undefined;
    fetch(request, opts)
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

// Scoped CacheStorage helpers (never search sibling PWAs on shared github.io origin)
function matchOwnCache(req, options) {
  return caches.open(CACHE_NAME).then((cache) => cache.match(req, options));
}

function putOwnCache(event, req, response) {
  const clone = response.clone();
  const writePromise = caches.open(CACHE_NAME)
    .then((cache) => cache.put(req, clone))
    .catch(() => {});
  if (event && typeof event.waitUntil === 'function') {
    event.waitUntil(writePromise);
  }
  return writePromise;
}

function hasContentType(response, pattern) {
  const ct = (response && response.headers && response.headers.get('content-type')) || '';
  return pattern.test(ct);
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;

  // Never intercept cross-origin images or high-cardinality translation endpoints
  if (event.request.destination === 'image' && url.origin !== self.location.origin) {
    return;
  }
  if (BYPASS_CACHE_HOSTS.has(url.hostname)) {
    return;
  }

  // Canonicalize ./data/*.json?t=... (meta.json, <CAT>.json, latest.json) so CacheStorage holds only the newest validated snapshots
  if (url.origin === self.location.origin && /\/data\/[A-Za-z0-9_-]+\.json$/.test(url.pathname)) {
    const canonicalReq = new Request(url.origin + url.pathname);
    event.respondWith(
      fetchWithTimeout(event.request, 4500)
        .then((response) => {
          if (response && response.status === 200 && hasContentType(response, /application\/json/i)) {
            putOwnCache(event, canonicalReq, response);
          }
          return response;
        })
        .catch(() => matchOwnCache(canonicalReq).then((r) =>
          r || new Response(JSON.stringify({ error: 'offline', items: [], data: {} }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
          })
        ))
    );
    return;
  }

  // External API calls (CBR currency rates, Open-Meteo weather) — exact URL matching (no ignoreSearch poisoning)
  if (url.origin !== self.location.origin) {
    event.respondWith(
      fetchWithTimeout(event.request, 5000)
        .then((response) => {
          if (response && response.status === 200 && hasContentType(response, /json|javascript/i)) {
            putOwnCache(event, event.request, response);
          }
          return response;
        })
        .catch(() => matchOwnCache(event.request).then((r) =>
          r || new Response(JSON.stringify({ error: 'offline' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
          })
        ))
    );
    return;
  }

  // Explicit Network-First for HTML document navigations -> fallback ONLY to cached index.html
  if (event.request.mode === 'navigate' || event.request.destination === 'document') {
    event.respondWith(
      fetchWithTimeout(event.request, 3500)
        .then((response) => {
          if (response && response.status === 200 && hasContentType(response, /text\/html/i)) {
            const copyForCache = response.clone();
            const copyForCheck = response.clone();
            const cachePromise = copyForCheck.text()
              .then((txt) => {
                if (txt.indexOf('?v=' + APP_VERSION) >= 0) {
                  return putOwnCache(null, './index.html', copyForCache);
                }
                return null;
              })
              .catch(() => {});
            if (typeof event.waitUntil === 'function') {
              event.waitUntil(cachePromise);
            }
          }
          return response;
        })
        .catch(() => matchOwnCache('./index.html').then((r) =>
          r || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
        ))
    );
    return;
  }

  // Same-origin versioned static assets (?v=4.8.2 or /icons/) — Cache-First for instant boot
  const isVersionedOrIcon = url.origin === self.location.origin &&
    (url.search === '?v=' + APP_VERSION || url.pathname.indexOf('/icons/') >= 0);

  if (isVersionedOrIcon) {
    event.respondWith(
      matchOwnCache(event.request).then((cached) => {
        if (cached) return cached;
        return fetchWithTimeout(event.request, 4000)
          .then((response) => {
            if (response && response.status === 200) {
              putOwnCache(event, event.request, response);
            }
            return response;
          })
          .catch(() => {
            if (event.request.destination === 'image') return Response.error();
            return new Response('', { status: 503, statusText: 'Offline' });
          });
      })
    );
    return;
  }

  // Other same-origin non-versioned non-document assets (e.g. manifest.json) — exact-key match
  event.respondWith(
    fetchWithTimeout(event.request, 3500)
      .then((response) => {
        if (response && response.status === 200) {
          putOwnCache(event, event.request, response);
        }
        return response;
      })
      .catch(() => matchOwnCache(event.request).then((r) => {
        if (r) return r;
        if (event.request.destination === 'image') return Response.error();
        return new Response('', { status: 503, statusText: 'Offline' });
      }))
  );
});
