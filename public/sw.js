// The app offline, for the field (decision 002): installed with the page and every file it names (the build's script, its
// styles, its icons); then every request of this origin goes to the network first and is kept, and with no network what
// was kept answers. The library itself is never here: it lives in OPFS or a picked folder. What else this origin serves
// beside the app (a SilverBullet space and its files under `/sb/`, its other spaces and pages, decision 060) goes to the
// network untouched: the app keeps a library's files itself, within its own bound (decision 083).
const CACHE = 'cell-universe-app';

/** Whether an address is the app's own: its page, a file beside it (`version.json`, `backend.json`, an icon) or one of its `assets/`. */
function ours(address) {
  const url = new URL(address);
  const scope = new URL('./', self.location.href);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return false;
  return /^(assets\/.+|[^./][^/]*\.[a-z0-9]+|)$/i.test(url.pathname.slice(scope.pathname.length));
}

/** What an earlier version of this worker kept that isn't the app's (a second copy of a library's pages and files) let go. */
async function tidy() {
  const cache = await caches.open(CACHE);
  await Promise.all((await cache.keys()).filter((r) => !ours(r.url)).map((r) => cache.delete(r)));
}

async function precache() {
  const cache = await caches.open(CACHE);
  const page = await fetch('./', { cache: 'no-cache' });
  const html = await page.clone().text();
  await cache.put('./', page);
  const named = [...html.matchAll(/(?:src|href)="((?!https?:|\/|#|data:)[^"]+)"/g)].map((m) => m[1]);
  await cache.addAll([...new Set(named)]);
}

self.addEventListener('install', (e) => e.waitUntil(precache().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(Promise.all([self.clients.claim(), tidy()])));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !ours(e.request.url)) return;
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
