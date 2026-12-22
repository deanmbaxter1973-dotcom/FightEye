const CACHE = 'fighteye-v300-cache-v1';
const ASSETS = ['./', './index.html', './styles.css?v=300', './app.js?v=300', './data/events.js?v=300', './data/events-api.json', './manifest.json', './assets/fighteye-logo.jpg', './assets/prestige-martial-arts.webp', './assets/hero.jpg', './assets/competition-arena.webp', './assets/icon-192.png', './assets/icon-512.png', './assets/apple-touch-icon.png'];
const assetUrls = new Set(ASSETS.map(path => new URL(path, self.registration.scope).href));
const scopeUrl = new URL(self.registration.scope);
const shellUrl = new URL('./index.html', self.registration.scope).href;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([...assetUrls].map(url => new Request(url,{cache:'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('fighteye-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if(url.origin !== scopeUrl.origin) return;
  const navigation = request.mode === 'navigate' && (url.pathname === scopeUrl.pathname || url.pathname === new URL(shellUrl).pathname);
  const staticAsset = request.mode !== 'navigate' && assetUrls.has(url.href);
  // Do not cache live API responses, personal requests, or cross-origin content.
  if(!navigation && !staticAsset) return;
  event.respondWith((async()=>{
    if(navigation){
      // Fetch the latest document online. Keep the installed, coherent shell
      // unchanged for offline use until the next worker has cached its release.
      try{return await fetch(request,{cache:'no-store'})}catch{
        try{const cache=await caches.open(CACHE);return (await cache.match(shellUrl)) || Response.error()}catch{return Response.error()}
      }
    }
    let cache,cached;
    try{cache=await caches.open(CACHE);cached=await cache.match(request)}catch{}
    // Event data can change in a weekly refresh without a new app release.
    const catalogue=url.pathname===new URL('./data/events.js',scopeUrl).pathname||url.pathname===new URL('./data/events-api.json',scopeUrl).pathname;
    if(cached&&!catalogue)return cached;
    try{
      const response=await fetch(request,{cache:catalogue?'no-store':'no-cache'});
      if(response.ok&&cache){try{await cache.put(request,response.clone())}catch{}}
      return response.ok?response:(cached||response);
    }catch{return cached||Response.error()}
  })());
});
