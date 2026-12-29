const CACHE = 'forja-__VERSION__'
const FILES = __FILES__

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
