// The app offline, for the field (decision 002): installed with the page and every file it names (the build's script, its
// styles, its icons); then every request of this origin goes to the network first and is kept, and with no network what
// was kept answers. The library itself is never here: it lives in OPFS or a picked folder.
const CACHE = 'cell-universe-app';

async function precache() {
  const cache = await caches.open(CACHE);
  const page = await fetch('./', { cache: 'no-cache' });
  const html = await page.clone().text();
  await cache.put('./', page);
  const named = [...html.matchAll(/(?:src|href)="((?!https?:|\/|#|data:)[^"]+)"/g)].map((m) => m[1]);
  await cache.addAll([...new Set(named)]);
}

self.addEventListener('install', (e) => e.waitUntil(precache().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
        }
        return response;
      })
      .catch(async () => (await caches.match(e.request)) ?? (e.request.mode === 'navigate' ? await caches.match('./') : undefined) ?? Response.error()),
  );
});
