// A SilverBullet space over its HTTP API (decision 058): its listing and its pages, fetched with the person's own
// sign-in to SilverBullet in this browser, a cookie sent because the app is served on the space's own origin by the
// local stack (`tools/local/`). SilverBullet sends no CORS headers, so a space on another origin can't be read from here.
import { isSpacePage, type SpaceFile } from '../core';

/** How many files are fetched at once. */
const AT_ONCE = 8;
const HEADERS = { 'X-Sync-Mode': 'true' };

/** What stops a whole space being read: it can't be reached, or the person isn't signed in. */
class SpaceRefused extends Error {}

async function get(url: string): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { headers: HEADERS, credentials: 'include', cache: 'no-cache' });
  } catch {
    throw new SpaceRefused(
      `SilverBullet at ${new URL(url).origin} can't be reached from here: it isn't running, or it is on another origin than this app, which it doesn't allow. Serve the app beside it (tools/local) and add the space as /sb.`,
    );
  }
  if (res.status === 401 || res.status === 403 || res.redirected)
    throw new SpaceRefused(`SilverBullet asks you to sign in: open ${url.replace(/\/\.fs.*$/, '/')} in this browser, sign in, and come back.`);
  if (!res.ok) throw new Error(`SilverBullet answered ${res.status} for ${url}.`);
  return res;
}

/** A space's listing, the files that are pages of the library. */
export async function spaceListing(space: string): Promise<SpaceFile[]> {
  const res = await get(`${space}/.fs`);
  const list: unknown = await res.json().catch(() => null);
  if (!Array.isArray(list)) throw new Error(`${space} answered with no listing: is it a SilverBullet space?`);
  return (list as SpaceFile[]).filter((f) => f && typeof f.name === 'string' && isSpacePage(f));
}

/**
 * Each listed page's text, fetched a few at a time, with progress. A file that fails on its own is named in `skipped`
 * and the rest still read; a space that can't be reached or wants a sign-in fails the whole read.
 */
export async function spaceTexts(
  space: string,
  files: readonly SpaceFile[],
  progress?: (done: number, of: number) => void,
): Promise<{ readonly texts: { readonly path: string; readonly text: string }[]; readonly skipped: string[] }> {
  const out: ({ path: string; text: string } | undefined)[] = new Array(files.length);
  const skipped: string[] = [];
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < files.length) {
      const i = next++;
      const f = files[i]!;
      try {
        const res = await get(`${space}/.fs/${f.name.split('/').map(encodeURIComponent).join('/')}`);
        out[i] = { path: f.name, text: await res.text() };
      } catch (e) {
        if (e instanceof SpaceRefused) throw e;
        skipped.push(`${f.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
      progress?.(++done, files.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, files.length) }, worker));
  return { texts: out.filter((t) => t !== undefined), skipped };
}
