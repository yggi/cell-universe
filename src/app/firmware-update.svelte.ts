// A device's firmware updated from here (decision 161, cell-universe#180), where its driver says a route its maker
// documents (`Driver.updates`): its releases looked up on a click; one installed only once the person said so (decision
// 073: transformative, never an agent's), its file fetched, checked against its hash and signature, kept in the library
// and the device read first (decision 004), then sent over the device's link, its reboot waited for, the release it
// came back on read and kept by the unit's own word. The release it ran stays in its other slot: the way back.
import { driverOf, releasePage, releaseFiles, type DevicePage, type FirmwareUpdates, type UnitUpdates, type UpdateOffer } from '../core';
import { sha256, verifyP256 } from '../web/codec';
import { change } from './changes.svelte';
import { devices } from './devices.svelte';
import { dialogs } from './dialogs.svelte';
import { now, session } from './session.svelte';

/** A device's releases as last looked up, by its page: the offers, or why there are none. */
export const looked = $state<Record<string, { readonly offers: readonly UpdateOffer[]; readonly at: string } | { readonly problem: string }>>({});

const getJson = async (url: string): Promise<unknown> => {
  const res = await fetch(url, { mode: 'cors', cache: 'no-cache' });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
};

/** Its releases looked up at its maker's index, `next` too where asked. */
export function lookForReleases(page: DevicePage, next: boolean): Promise<boolean> {
  const updates = driverOf(page.driver)?.updates;
  if (!updates) return Promise.resolve(false);
  return session.task(`Looking for ${page.title}’s releases…`, async () => {
    const got = await updates.offers(getJson, page.driver, { next });
    looked[page.name] = typeof got === 'string' ? { problem: got } : { offers: got, at: now() };
    if (typeof got === 'string') throw new Error(got);
    return got.length ? `${got.length} build${got.length === 1 ? '' : 's'} of ${page.title}’s firmware found.` : `No release of ${page.title}’s firmware is published yet.`;
  });
}

/** The page as the library holds it now: a write in between makes it a new one, which the devices know it by. */
const fresh = (page: DevicePage): DevicePage => devices.pages().find((p) => p.name === page.name) ?? page;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The device's word on its updates once it answers again after its reboot, within `ms`; null where it didn't. */
async function whenBack(page: DevicePage, updates: FirmwareUpdates, ms: number): Promise<UnitUpdates | null> {
  for (const end = Date.now() + ms; Date.now() < end;) {
    await pause(1000);
    devices.scan();
    const s = await devices.withLink(fresh(page), (link) => updates.status(link));
    if (typeof s !== 'string') return s;
  }
  return null;
}

/** The words a dialog asks with. */
export function installWords(page: DevicePage, offer: UpdateOffer, runs: string | undefined) {
  const updates = driverOf(page.driver)?.updates;
  return {
    title: `Install ${offer.version} on ${page.title}?`,
    body: `Its firmware is replaced by microcell ${offer.version} for the ${offer.board} board (${offer.chip}): fetched, checked against its hash and signature, kept in the library, ${page.title} read first, then sent over its configuration port and started. It is kept only once it runs and passes its own checks; else ${page.title} goes back to what it runs now${runs ? ` (${runs})` : ''}. Its settings stay.`,
    list: [
      `Only for the ${offer.board} board: another board's pins are not its.`,
      ...(offer.channel === 'next' ? [`A build of main (${offer.date ?? 'undated'}), not a release: signed with the development key.`] : []),
      ...(updates?.flasher ? [`If it can't be sent, ${updates.flasher} flashes it whole over USB.`] : []),
    ],
    confirm: 'Install',
    danger: true,
  };
}

/** An offer installed, once the person said so; whether it went through. */
export async function install(page: DevicePage, offer: UpdateOffer, runs: string | undefined, progress: (words: string) => void = () => {}): Promise<boolean> {
  const driver = driverOf(page.driver);
  const updates = driver?.updates;
  if (!driver || !updates) return false;
  if (!(await dialogs.ask(installWords(page, offer, runs)))) return false;
  const title = `${driver.name} firmware ${offer.version} (${offer.board})`;

  // fetched and checked before anything else
  const fetchedBytes: { bytes?: Uint8Array } = {};
  const fetched = await session.task(`Fetching ${title}…`, async () => {
    const res = await fetch(offer.file.url, { mode: 'cors' });
    if (!res.ok) throw new Error(`${offer.file.url}: ${res.status}`);
    const got = new Uint8Array(await res.arrayBuffer());
    if (got.length !== offer.file.size) throw new Error(`${title}: ${got.length} bytes where its release says ${offer.file.size}; not installed.`);
    if ((await sha256(got)) !== offer.file.sha256) throw new Error(`${title}: not the file its release names (SHA-256); not installed.`);
    const sig = offer.file.signature;
    const point = sig && updates.keys[sig.key];
    if (!sig || !point) throw new Error(`${title}: ${sig ? `signed by a key this app doesn't know (${sig.key})` : 'not signed'}; not installed.`);
    if (!(await verifyP256(point, sig.value, got))) throw new Error(`${title}: its signature does not verify against the ${sig.key} key; not installed.`);
    fetchedBytes.bytes = got;
  });
  const image = fetchedBytes.bytes;
  if (!fetched || !image) return false;

  // kept first, and the device read (decision 004): the file it is sent, what it holds now
  const release = { line: offer.line, version: offer.version, file: { url: offer.file.url, format: 'bin' as const, size: offer.file.size, fetchable: true }, seen: offer.seen };
  const keptAlready = session.library?.pages.get(releasePage(page.driver, release));
  if (!keptAlready) {
    const kept = await change(`Keeping ${title}…`, async () => {
      const k = await releaseFiles(page.driver, release, image, {
        sha256,
        added: now(),
        title,
        why: `Kept as it was installed from here on ${page.title} (decision 161), its signature checked (${offer.file.signature?.key} key).`,
      });
      return { say: `Kept ${title} in ${k.name}.`, write: k.files };
    });
    if (!kept) return false;
  }
  if (driver.read && !(await devices.sync(fresh(page)))) return false;

  return session.task(`Installing ${offer.version} on ${page.title}…`, async (own) => {
    const say = (w: string) => {
      own.progress = w;
      progress(w);
    };
    const sent = await devices.withLink(fresh(page), async (link) => {
      const s = await updates.status(link);
      if (typeof s === 'string') return s;
      if (s.pending) return `what it runs (${s.version}) still waits to be kept: let it pass its checks or go back first`;
      if (offer.file.size > s.slot) return `the image (${offer.file.size} bytes) is bigger than its spare slot (${s.slot}): flash it whole over USB once`;
      say(`sending ${offer.version}, ${image.length} bytes…`);
      return updates.write(link, { bytes: image, sha256: offer.file.sha256, signature: offer.file.signature!.value }, (n, total) => say(`sent ${Math.round((100 * n) / total)}%`));
    });
    if (sent !== null) throw new Error(`${offer.version} was not installed on ${page.title}: ${sent}. It runs what it ran.`);
    say('written and checked by it; waiting for it to start…');
    const back = await whenBack(page, updates, 45000);
    if (!back) throw new Error(`${page.title} has not answered in 45 s since it took ${offer.version}. Plug it in again: unless it is kept, it goes back to what it ran.`);
    if (back.version !== offer.version) throw new Error(`${page.title} came back on ${back.version}, not ${offer.version}: the new firmware did not start, and what it ran runs.`);
    if (back.pending) {
      const kept = await devices.withLink(fresh(page), (link) => updates.keep(link));
      if (kept !== null) throw new Error(`${page.title} runs ${offer.version} but did not take the word to keep it (${kept}): it goes back to what it ran within a minute.`);
      say('confirmed; waiting for its own checks…');
      let passed = false;
      for (let i = 0; i < 20 && !passed; i++) {
        await pause(1500);
        const s = await devices.withLink(fresh(page), (link) => updates.status(link));
        passed = typeof s !== 'string' && !s.pending;
      }
      if (!passed) throw new Error(`${page.title} runs ${offer.version}, but it has not passed its own checks in 30 s: it goes back to what it ran.`);
    }
    if (driver.read) await devices.sync(fresh(page));
    return `${page.title} runs ${offer.version}, kept.`;
  });
}
