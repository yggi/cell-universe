// A SilverBullet space over its HTTP API (decision 058): its listing and its pages, fetched with the person's own
// sign-in to SilverBullet in this browser, a cookie sent because the app is served on the space's own origin by the
// local stack (`tools/local/`). SilverBullet sends no CORS headers, so a space on another origin can't be read from here.
import { isSpacePage, type SpaceFile } from '../core';

/** How many files are fetched at once. */
const AT_ONCE = 8;
const HEADERS = { 'X-Sync-Mode': 'true' };

async function get(url: string): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { headers: HEADERS, credentials: 'include', cache: 'no-cache' });
  } catch {
    throw new Error(
      `SilverBullet at ${new URL(url).origin} can't be reached from here: it isn't running, or it is on another origin than this app, which it doesn't allow. Serve the app beside it (tools/local) and add the space as /sb.`,
    );
  }
  if (res.status === 401 || res.status === 403 || res.redirected)
    throw new Error(`SilverBullet asks you to sign in: open ${url.replace(/\/\.fs.*$/, '/')} in this browser, sign in, and come back.`);
  if (!res.ok) throw new Error(`SilverBullet answered ${res.status} for ${url}.`);
  return res;
}

/** A file's path in a space as a URL's path: each segment encoded. */
const fsUrl = (space: string, path: string) => `${space}/.fs/${path.split('/').map(encodeURIComponent).join('/')}`;

/** A space's listing: every file in it, the pages of the library and their attachments. */
export async function spaceListing(space: string): Promise<SpaceFile[]> {
  const res = await get(`${space}/.fs`);
  const list: unknown = await res.json().catch(() => null);
  if (!Array.isArray(list)) throw new Error(`${space} answered with no listing: is it a SilverBullet space?`);
  return (list as SpaceFile[]).filter((f) => f && typeof f.name === 'string');
}

/** The listed files that are pages of the library. */
export const spacePageFiles = (files: readonly SpaceFile[]): SpaceFile[] => files.filter(isSpacePage);

/** One file of a space, as bytes: an attachment fetched when it is wanted (a recording heard, a score played). */
export async function spaceFile(space: string, path: string): Promise<Uint8Array> {
  return new Uint8Array(await (await get(fsUrl(space, path))).arrayBuffer());
}

/** Each listed page's text, fetched a few at a time, with progress. */
export async function spaceTexts(
  space: string,
  files: readonly SpaceFile[],
  progress?: (done: number, of: number) => void,
): Promise<{ readonly path: string; readonly text: string }[]> {
  const out: { path: string; text: string }[] = new Array(files.length);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < files.length) {
      const i = next++;
      const f = files[i]!;
      const res = await get(fsUrl(space, f.name));
      out[i] = { path: f.name, text: await res.text() };
      progress?.(++done, files.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, files.length) }, worker));
  return out;
}
