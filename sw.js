/* True Spectral service worker — scope-relative so root and /truespectral/ deploys both work */
const VERSION = 'ts-v6';
const BASE = self.registration.scope;
const CORE = [
  '', 'index.html', 'styles.css', 'audio.js', 'film.js', 'app.js', 'voice.js', 'demo.js',
  'intake.js', 'auth.js', 'user.js', 'bot.js', 'pwa.js', 'manifest.json',
  'assets/favicon.svg', 'assets/icon-192.png', 'assets/icon-512.png',
  'assets/apple-touch-icon.png', 'assets/icon-maskable-512.png',
  'assets/sans.woff2', 'assets/serif.woff2', 'assets/italic.woff2',
  'assets/mono.woff2', 'assets/echo.woff2'
].map(p => new URL(p, BASE).href);
const HOME_KEY = new URL('index.html', BASE).href;
const SHELL_URL = new URL('', BASE).href;

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(VERSION).then(async c => {
      await Promise.all(CORE.map(async url => {
        const res = await fetch(url, { cache: 'reload' });
        const ct = res.headers.get('content-type') || '';
        if (res.ok && !(url.endsWith('.js') && ct.includes('text/html'))) {
          await c.put(url, res);
        }
      }));
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.headers.has('range')) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then(c => c.put(HOME_KEY, copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(req)) || (await caches.match(SHELL_URL)) || caches.match(HOME_KEY))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        const ct = res.headers.get('content-type') || '';
        if (res.ok && res.type === 'basic' && !(url.pathname.endsWith('.js') && ct.includes('text/html'))) {
          const copy = res.clone();
          caches.open(VERSION).then(c => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
