// The service worker (decision 011) keeps the app and nothing else its origin serves: a SilverBullet space beside the
// app (decision 060) goes to the network untouched, and what an earlier version kept of one is let go. Run here in a
// context of its own, with a cache and a network of the test's.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const CODE = readFileSync(join(import.meta.dirname, '..', 'public', 'sw.js'), 'utf8');

function worker(at: string, kept: readonly string[] = []) {
  const held = new Map(kept.map((url) => [url, new Response('old')]));
  const cache = {
    keys: () => Promise.resolve([...held.keys()].map((url) => ({ url }))),
    delete: (r: { url: string }) => Promise.resolve(held.delete(r.url)),
    put: (r: { url: string }, response: Response) => Promise.resolve(void held.set(r.url, response)),
  };
  const on: Record<string, (e: unknown) => void> = {};
  const self = {
    location: new URL(at),
    clients: { claim: () => Promise.resolve() },
    addEventListener: (what: string, take: (e: unknown) => void) => (on[what] = take),
  };
  runInNewContext(CODE, {
    self,
    URL,
    Response,
    fetch: () => Promise.resolve(new Response('new')),
    caches: { open: () => Promise.resolve(cache), match: () => Promise.resolve(undefined) },
  });
  const waits: Promise<unknown>[] = [];
  const waitUntil = (p: Promise<unknown>) => void waits.push(p);
  return {
    held,
    /** Whether the worker answers a request; one it leaves goes to the network as if there were no worker. */
    async asks(url: string, method = 'GET'): Promise<boolean> {
      let answered: Promise<Response> | undefined;
      on.fetch!({ request: { url, method, mode: 'cors' }, respondWith: (r: Promise<Response>) => (answered = r), waitUntil });
      await answered;
      await Promise.all(waits);
      return !!answered;
    },
    async activate(): Promise<void> {
      on.activate!({ waitUntil });
      await Promise.all(waits);
    },
  };
}

describe('the service worker keeps the app alone (decision 011)', () => {
  it.each(['https://universe.example.ts.net/', 'https://yggi.github.io/cell-universe/'])('keeps the app’s files at %s', async (base) => {
    const w = worker(`${base}sw.js`);
    const files = ['', 'index.html', 'version.json', 'backend.json', 'manifest.webmanifest', 'icon-192.png', 'assets/index-abc123.js'].map((f) => base + f);
    for (const url of files) expect(await w.asks(url), url).toBe(true);
    expect([...w.held.keys()]).toEqual(files);
  });

  it('leaves the rest to the network: a space, the server’s own pages, a write, another site', async () => {
    const base = 'https://universe.example.ts.net';
    const w = worker(`${base}/sw.js`);
    for (const path of ['/sb', '/sb/', '/sb/.fs', '/sb/.fs/recordings/kick.wav', '/sb/service_worker.js', '/spaces/other/.fs', '/.dashboard', '/.auth'])
      expect(await w.asks(base + path), path).toBe(false);
    expect(await w.asks(`${base}/version.json`, 'POST')).toBe(false);
    expect(await w.asks('https://example.com/assets/x.js')).toBe(false);
    expect(await worker('https://yggi.github.io/cell-universe/sw.js').asks('https://yggi.github.io/other/index.html')).toBe(false);
    expect(w.held.size).toBe(0);
  });

  it('lets go of what an earlier version kept of a space', async () => {
    const base = 'https://universe.example.ts.net';
    const w = worker(`${base}/sw.js`, [`${base}/`, `${base}/assets/index-abc123.js`, `${base}/sb/.fs`, `${base}/sb/.fs/notes/plan.md`]);
    await w.activate();
    expect([...w.held.keys()]).toEqual([`${base}/`, `${base}/assets/index-abc123.js`]);
  });
});
