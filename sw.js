/* Offline shell only: never cache or intercept data from BPS Web API. */
const CACHE = 'satudata-blora-shell-v14';
const SHELL_FILES = [
  './', './index.html', './manifest.webmanifest',
  './assets/css/style.css', './assets/js/app.js', './assets/js/api.js', './assets/js/config.js',
  './assets/js/csa-ui.js', './assets/js/strategic-indicators.js', './assets/js/splash.js', './assets/js/periods.js', './assets/js/year-comparison.js', './assets/js/csa-data.js', './assets/js/icons.js', './assets/js/router.js', './assets/js/dynamic-data.js', './data/categories.json',
  './assets/img/pwa-192.png', './assets/img/pwa-512.png', './assets/img/favicon.ico', './assets/img/satay-logo.png'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('satudata-blora-shell-') && key !== CACHE).map(key => caches.delete(key)))),
    self.clients.claim()
  ]));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  if(url.origin !== self.location.origin) return; // No interception of remote BPS requests.
  const appBase = new URL('./', self.registration.scope);
  if(!url.pathname.startsWith(appBase.pathname)) return;
  // Network-first mencegah tab/JS tertinggal setelah upload versi baru di cPanel.
  event.respondWith(
    fetch(req).then(response => {
      if(response.ok && response.type === 'basic'){
        const clone=response.clone();
        event.waitUntil(caches.open(CACHE).then(cache=>cache.put(req,clone)));
      }
      return response;
    }).catch(async()=>{
      const cached=await caches.match(req);
      if(cached)return cached;
      if(req.mode==='navigate')return caches.match('./index.html');
      return Response.error();
    })
  );
});
