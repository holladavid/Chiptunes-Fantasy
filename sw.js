// ==========================================
// CHIPTUNES FANTASY - OFFLINE SERVICE WORKER
// ==========================================
// Network-first: online kommt immer der aktuelle Stand, jede erfolgreiche Antwort landet
// zusätzlich im Cache. Offline antwortet der Cache:
// - App-Grundgerüst: beim Installieren vollständig vorab gecacht (precache-manifest.js)
// - Tracks und Fonts: verfügbar, sobald sie einmal geladen wurden
// Die Liste erzeugt `npm run precache`.

importScripts('precache-manifest.js');

const CACHE_PREFIX = 'chiptunes-fantasy-';
const CACHE_NAME = `${CACHE_PREFIX}${self.PRECACHE_REVISION}`;
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const scopeUrl = (path) => new URL(path, self.location.href).href;

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        // 'reload' umgeht den HTTP-Cache, damit kein veralteter Stand vorab gecacht wird.
        await cache.addAll(self.PRECACHE_FILES.map((file) => new Request(scopeUrl(file), { cache: 'reload' })));
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const names = await caches.keys();
        await Promise.all(names
            .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
            .map((name) => caches.delete(name)));
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET' || request.headers.has('range')) return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin && !FONT_HOSTS.includes(url.hostname)) return;
    event.respondWith(networkFirst(event));
});

async function networkFirst(event) {
    const { request } = event;
    const cache = await caches.open(CACHE_NAME);
    try {
        const response = await fetch(request);
        // Nur vollständige Antworten speichern (keine 404, keine 206, keine Redirects);
        // "opaque" sind Font-Stylesheets ohne CORS.
        if ((response.status === 200 && !response.redirected) || response.type === 'opaque') {
            event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
        }
        return response;
    } catch (error) {
        const navigation = request.mode === 'navigate';
        const cached = await cache.match(request, { ignoreSearch: navigation, ignoreVary: true })
            || (navigation && await cache.match(scopeUrl('index.html')));
        if (cached) return cached;
        throw error;
    }
}
