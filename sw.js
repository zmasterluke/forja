const CACHE = 'forja-367e3dbae8e5'
const FILES = ["assets/archivo-extra-wdth-normal-BQFh15pT.woff2","assets/archivo-latin-ext-wdth-normal-DoIm6L5f.woff2","assets/archivo-latin-wdth-normal-BiZWqQLQ.woff2","assets/index-BUWPQeJ2.css","assets/index-BiTYjNv0.js","icon-192.png","icon-512.png","icon-maskable-512.png","icon.svg","index.html","manifest.webmanifest"]

self.addEventListener('install', (e) => {
  // "reload" ignora o cache HTTP, para nunca misturar arquivos de versões diferentes.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('forja-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('message', (e) => { if (e.data === 'atualizar') self.skipWaiting() })
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  e.respondWith((async () => {
    const c = await caches.open(CACHE)
    const hit = await c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true, ignoreVary: true })
    return hit ?? fetch(e.request)
  })())
})
