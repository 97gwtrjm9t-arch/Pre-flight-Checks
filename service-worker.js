
const CACHE = 'perfcalc-v1';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './airports.json',
  './performance.json',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png'
];
self.addEventListener('install', e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)));
});
self.addEventListener('activate', e=>{ e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', e=>{
  e.respondWith(
    caches.match(e.request).then(r=> r || fetch(e.request).then(resp=>{
      return caches.open(CACHE).then(cache=>{ cache.put(e.request, resp.clone()); return resp; });
    }).catch(()=> caches.match('./index.html')))
  );
});
