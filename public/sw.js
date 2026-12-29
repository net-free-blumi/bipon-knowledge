/**
 * Service worker מינימלי: דף "אין חיבור" במקום מסך שגיאה של הדפדפן.
 * לא שומר שום תוכן מהמאגר במכשיר, ולא נוגע בנתיבי ההתחברות של Firebase.
 */
const CACHE = 'bipon-offline-v1'
const OFFLINE = '/offline.html'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request(OFFLINE, { cache: 'reload' }))).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(Promise.all([
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
    self.registration.navigationPreload?.enable(),
  ]).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return
  if (new URL(e.request.url).pathname.startsWith('/__/')) return
  e.respondWith((async () => {
    try {
      return (await e.preloadResponse) || (await fetch(e.request))
    } catch {
      return (await caches.match(OFFLINE)) || Response.error()
    }
  })())
})
