// Offline support. Page and code: network first, so updates arrive. Big tracker files: cache first.
const CACHE = 'sthira-38e59d8'
const FILES = 'sthira-files-1' // tracker and voice files: large, and kept when the app updates
const CORE = ['./', 'index.html', 'coach.js', 'progress.js', 'plans.js', 'meditate.js', 'music.js', 'drive.js', 'config.js', 'privacy.html', 'hi.js', 'voice.js', 'voice/en.json', 'voice/hi.json', 'steady.js', 'figures.js', 'manifest.webmanifest', 'icons/icon-192.png']
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())) })
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== FILES).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin) return
  const keep = (name, res) => { if (res.ok) { const copy = res.clone(); caches.open(name).then(async c => {
    // a new recording replaces the old one for that language
    const lang = /\/voice\/(\w+)-\w+\.bin$/.exec(url.pathname)?.[1]
    if (lang) for (const k of await c.keys()) if (k.url.includes(`/voice/${lang}-`)) await c.delete(k)
    await c.put(req, copy)
  }) } return res }
  if (/\/(vendor|model)\/|\.bin$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => keep(FILES, r))))
  } else {
    e.respondWith(fetch(req).then(r => keep(CACHE, r)).catch(() => caches.match(req).then(hit => hit || caches.match('index.html'))))
  }
})
