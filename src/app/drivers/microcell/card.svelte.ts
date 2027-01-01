// The files on a microcell device's card (decision 218): listed, backed up in the library as a snapshot of the device
// (each file a placement by its path, its bytes an item kept once by hash), put back from one, and erased. Whatever is
// overwritten or erased is read back and kept first (decision 004), and each change has its Undo.
import {
  cardOf,
  cardPlace,
  cardRoom,
  eraseCardFile,
  heldFile,
  isItem,
  isSnapshot,
  listCard,
  onCard,
  songsAmong,
  readCardFile,
  writeCardFile,
  type BundlePage,
  type CardListing,
  type CardSong,
  type CardRoom,
  type DeviceFile,
  type DevicePage,
  type ItemPage,
  type ManifestFiles,
} from '../../../core';
import type { Link } from '../../../core/devices/sdk';
import { sha256 } from '../../../web/codec';
import { changes, undoAction } from '../../changes.svelte';
import { devices } from '../../devices.svelte';
import { notify } from '../../notify.svelte';
import { fileOf } from '../../page-file';
import { session } from '../../session.svelte';
import { allowed } from '../allowed';
import { manifestOf } from './program.svelte';

/** What a device's page says of its card, where its firmware gives its files. */
export const givesOf = (page: { readonly kind: string; readonly driver?: string }): ManifestFiles | undefined =>
  page.kind === 'device' && page.driver ? manifestOf({ driver: page.driver })?.files : undefined;

export interface CardState extends Partial<CardListing> {
  readonly room?: CardRoom;
  readonly busy?: string;
  /** Why it could not be read. */
  readonly problem?: string;
}

/** A snapshot of a device that holds files of its card, by path. */
export interface Backup {
  readonly page: BundlePage & { readonly taken: string };
  readonly files: ReadonlyMap<string, string>;
}

/** A song to send: its folder's files by path, in the order they are written, and what is said of it before it goes. */
export interface SongToSend {
  readonly title: string;
  readonly folder: string;
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly scenes: number;
  readonly tracks: number;
  readonly left: readonly string[];
  readonly instead: readonly string[];
}

const said = <T>(x: T | string): T => {
  if (typeof x === 'string') throw new Error(x);
  return x;
};
const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const plural = (n: number) => `${n} file${n === 1 ? '' : 's'}`;
const hashOf = async (bytes: Uint8Array) => `sha256:${await sha256(bytes)}`;

class Card {
  #all = $state.raw<Readonly<Record<string, CardState>>>({});

  of(page: { readonly name: string }): CardState {
    return this.#all[page.name] ?? {};
  }
  #set(name: string, s: CardState): void {
    this.#all = { ...this.#all, [name]: { ...this.#all[name], ...s } };
  }

  /** The snapshots of a device with files of its card, the newest first. */
  backups(page: DevicePage): Backup[] {
    const folders = givesOf(page)?.folders ?? [];
    return session.pages
      .filter((p): p is BundlePage & { readonly taken: string } => isSnapshot(p) && p.device === page.name)
      .map((p) => ({ page: p, files: cardOf(p.placements, folders) }))
      .filter((b) => b.files.size > 0)
      .sort((a, b) => b.page.taken.localeCompare(a.page.taken));
  }

  async #look(page: DevicePage, link: Link): Promise<void> {
    const room = said(await cardRoom(link));
    const { files, leftOut } = room.there ? said(await listCard(link, givesOf(page)!.folders)) : { files: [], leftOut: 0 };
    this.#set(page.name, { room, files, leftOut, problem: '' });
  }

  /** What is on its card, read. */
  async read(page: DevicePage): Promise<void> {
    if (this.of(page).busy) return;
    this.#set(page.name, { busy: 'Reading…' });
    try {
      said(await devices.withLink(page, async (link) => ({ done: await this.#look(page, link) })));
    } catch (e) {
      this.#set(page.name, { problem: e instanceof Error ? e.message : String(e) });
    } finally {
      this.#set(page.name, { busy: '' });
    }
  }

  /** Work on its card as a task, over one link. */
  #task(page: DevicePage, doing: string, run: (link: Link) => Promise<string>): Promise<boolean> {
    if (this.of(page).busy) {
      notify(`${page.title} is busy: try again in a moment.`, 'warn');
      return Promise.resolve(false);
    }
    this.#set(page.name, { busy: doing });
    return session
      .task(doing, async () => {
        session.said = said(await devices.withLink(page, async (link) => ({ said: await run(link) }))).said;
      })
      .finally(() => this.#set(page.name, { busy: '' }));
  }

  /** Files read from the card and kept in the library; with `all`, they are all it holds but for those in `unread`. */
  async #keep(page: DevicePage, files: ReadonlyMap<string, Uint8Array>, all?: { readonly unread: readonly string[] }) {
    const held = [...files].map(([path, bytes]) => heldFile(path, bytes));
    const { folders } = givesOf(page)!;
    return devices.keep(
      page,
      { facts: [], held, placements: held.map((h) => ({ slot: h.slot, name: h.name })), problems: (all?.unread ?? []).map((p) => `${p} could not be read`) },
      undefined,
      { part: true, ...(all ? { whole: (slot: string) => onCard(slot, folders) && !all.unread.includes(slot) } : {}) },
    );
  }

  /** Every file on its card kept in the library, as a snapshot. */
  backUp(page: DevicePage): Promise<boolean> {
    return this.#task(page, `Backing up ${page.title}’s card…`, async (link) => {
      await this.#look(page, link);
      const { room, files = [], leftOut } = this.of(page);
      if (!room?.there) throw new Error(`Nothing backed up: ${page.title} has no card it can read.`);
      if (!files.length) return `Nothing to back up: ${page.title}’s card has no files yet.`;
      const got = new Map<string, Uint8Array>();
      const unread: string[] = [];
      for (const [i, f] of files.entries()) {
        this.#set(page.name, { busy: `Reading ${i + 1} of ${files.length}…` });
        const bytes = await readCardFile(link, f.path);
        if (typeof bytes === 'string') unread.push(f.path);
        else got.set(f.path, bytes);
      }
      if (!got.size) throw new Error(`Nothing backed up: ${page.title}’s files could not be read.`);
      const kept = await this.#keep(page, got, { unread });
      const missed = unread.length + (leftOut ?? 0);
      return `${plural(got.size)} of ${page.title}’s card ${kept.since ? 'unchanged since the last backup' : 'backed up'}.${missed ? ` Not in it: ${plural(missed)} that could not be read from here.` : ''}`;
    });
  }

  /** A folder of its card read whole, kept as it is, and handed to `take`, which says what became of it (decision 223). */
  takeFolder(page: DevicePage, from: CardSong, take: (files: ReadonlyMap<string, Uint8Array>) => Promise<string>): Promise<boolean> {
    return this.#task(page, `Taking ${from.name} from ${page.title}…`, async (link) => {
      const files = new Map<string, Uint8Array>();
      for (const [i, path] of from.files.entries()) {
        this.#set(page.name, { busy: `Reading ${i + 1} of ${from.files.length}…` });
        const bytes = await readCardFile(link, path);
        if (typeof bytes === 'string') throw new Error(`Nothing taken: ${path} could not be read (${bytes}).`);
        files.set(path, bytes);
      }
      await this.#keep(page, files);
      return take(files);
    });
  }

  /** A file of its card as the library last kept it, by its path; undefined where it never did. */
  async keptFile(page: DevicePage, which: (path: string) => boolean): Promise<Uint8Array | undefined> {
    return (await this.keptFiles(page, which, 1))[0]?.data;
  }

  /** The files of its card the library kept, the newest backup's first: at most `most` of them. */
  async keptFiles(page: DevicePage, which: (path: string) => boolean, most = Infinity): Promise<{ readonly path: string; readonly data: Uint8Array }[]> {
    const out: { path: string; data: Uint8Array }[] = [];
    const seen = new Set<string>();
    for (const { files } of this.backups(page))
      for (const [path, hash] of files) {
        if (out.length >= most) return out;
        const item = which(path) && !seen.has(path + hash) ? session.pages.find((p): p is ItemPage => isItem(p) && p.hash === hash && !!p.attachment) : undefined;
        seen.add(path + hash);
        const data = item && (await fileOf(item));
        if (data) out.push({ path, data });
      }
    return out;
  }

  /** The files of a backup, or those at `paths`, put on the card where it doesn't hold them as they are there; what is on it besides stays. */
  async putBack(page: DevicePage, backup: Backup, paths: readonly string[] = [...backup.files.keys()]): Promise<boolean> {
    const byHash = new Map(session.pages.flatMap((p) => (isItem(p) && p.hash && p.attachment ? [[p.hash, p] as const] : [])));
    const wanted = paths.flatMap((path) => {
      const item = byHash.get(backup.files.get(path) ?? '');
      return item ? [{ path, item: item as ItemPage }] : [];
    });
    const gone = paths.length - wanted.length;
    if (!wanted.length) {
      notify('Nothing to put back: the library no longer has those files.', 'warn');
      return false;
    }
    await this.read(page);
    const { files, problem } = this.of(page);
    if (!files || problem) {
      notify(`Not put back: ${problem || 'its card could not be read'}.`, 'error');
      return false;
    }
    const there = new Set(files.map((f) => f.path));
    const over = wanted.filter((w) => there.has(w.path));
    const yes = await allowed(over.length ? 'destructive' : 'persistent', {
      title: paths.length === 1 ? `Put “${cardPlace(paths[0]!, givesOf(page)!.folders).name}” back on ${page.title}?` : `Put this backup back on ${page.title}?`,
      body: `${plural(wanted.length)} go on its card${over.length ? `; ${over.length === 1 ? 'one is' : `${over.length} are`} there now, and where it differs it is read back and kept in the library before it is replaced` : ''}. Other files on it stay.${gone ? ` ${plural(gone)} of the backup are no longer in the library.` : ''}`,
      confirm: over.length ? 'Replace' : 'Put back',
    });
    if (!yes) return false;
    return this.#task(page, `Putting files on ${page.title}’s card…`, async (link) => {
      // what differs is known, and kept, before anything is written
      const was = new Map<string, Uint8Array>();
      const same = new Set<string>();
      for (const { path } of over) {
        const bytes = said(await readCardFile(link, path));
        if ((await hashOf(bytes)) === backup.files.get(path)) same.add(path);
        else was.set(path, bytes);
      }
      if (was.size) await this.#keep(page, was);
      const todo = wanted.filter((w) => !same.has(w.path));
      const done: string[] = [];
      const refused: string[] = [];
      for (const { path, item } of todo) {
        this.#set(page.name, { busy: `Writing ${done.length + refused.length + 1} of ${todo.length}…` });
        const why = await writeCardFile(link, path, await fileOf(item));
        if (why) refused.push(`${path}: ${why}`);
        else done.push(path);
      }
      if (done.length)
        this.#undoable(
          page,
          `${plural(done.length)} put on ${page.title}’s card`,
          done.map((path) => ({ path, was: was.get(path) ?? null })),
        );
      await this.#look(page, link);
      if (refused.length) throw new Error(`${done.length ? `${plural(done.length)} put back, but not` : 'Not put back:'} ${refused.join('; ')}.`);
      return todo.length
        ? `${plural(done.length)} put back on ${page.title}’s card.`
        : `${page.title}’s card already holds ${same.size === 1 ? 'it as it was' : 'them as they were'}.`;
    });
  }

  /**
   * A song's folder put on the card (decision 222), its files in the order given; one there by its name is replaced, what
   * differs in it kept first and what the new one has no use for erased. All of it, or the folder as it was.
   */
  async putSong(page: DevicePage, song: SongToSend): Promise<boolean> {
    const { title, folder, files } = song;
    await this.read(page);
    const { room, files: there, problem } = this.of(page);
    if (!there || !room || problem) {
      notify(`Not sent: ${problem || 'its card could not be read'}.`, 'error');
      return false;
    }
    if (!room.there) {
      notify(`Not sent: ${page.title} has no card it can read.`, 'error');
      return false;
    }
    const sizes = [...files.values()].map((b) => b.length);
    if (Math.max(...sizes) > givesOf(page)!.largest || sizes.reduce((a, b) => a + b, 0) > room.free) {
      notify(
        `${title} can’t be sent to ${page.title}: ${Math.max(...sizes) > givesOf(page)!.largest ? 'a part of it is larger than a file it takes' : 'its card is full'}.`,
        'error',
      );
      return false;
    }
    const over = there.filter((f) => f.path.startsWith(`${folder}/`)).map((f) => f.path);
    const name = folder.split('/').at(-1)!;
    const yes = await allowed(over.length ? 'destructive' : 'persistent', {
      title: `Send “${title}” to ${page.title}?`,
      body: [
        `It is kept on its card as the song “${name}”: ${counted(song.scenes, 'scene')} on ${counted(song.tracks, 'track')}, played without this app from then on.`,
        ...(over.length ? ['The song there by that name is read back and kept in the library before it is replaced.'] : []),
        ...(song.instead.length ? [`On its own General MIDI sounds instead: ${song.instead.join(', ')}.`] : []),
        ...(song.left.length ? [`Not in it: ${song.left.join(', ')}.`] : []),
      ].join(' '),
      confirm: over.length ? 'Replace' : 'Send',
    });
    if (!yes) return false;
    return this.#task(page, `Sending ${title}…`, async (link) => {
      const was = new Map<string, Uint8Array>();
      for (const path of over) was.set(path, said(await readCardFile(link, path)));
      const same = (path: string) => {
        const [a, b] = [was.get(path), files.get(path)];
        return !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
      };
      const todo = [...files].filter(([path]) => !same(path));
      const gone = over.filter((path) => !files.has(path));
      const lost = new Map([...was].filter(([path]) => !same(path)));
      if (lost.size) await this.#keep(page, lost);
      const done: { path: string; was: Uint8Array | null }[] = [];
      let why: string | null = null;
      for (const [path, bytes] of todo) {
        this.#set(page.name, { busy: `Sending ${done.length + 1} of ${todo.length}…` });
        why = await writeCardFile(link, path, bytes);
        if (why) break;
        done.push({ path, was: was.get(path) ?? null });
      }
      for (const path of why ? [] : gone) {
        why = await eraseCardFile(link, path);
        if (why) break;
        done.push({ path, was: was.get(path)! });
      }
      if (why) {
        const stuck: string[] = [];
        for (const d of [...done].reverse()) if (d.was ? await writeCardFile(link, d.path, d.was) : await eraseCardFile(link, d.path)) stuck.push(d.path);
        await this.#look(page, link);
        throw new Error(`${page.title} didn’t take ${title}: ${why}. ${stuck.length ? `Left on its card: ${stuck.join(', ')}` : 'Its card is as it was'}.`);
      }
      // (undone from the last on: its song.json goes before what it names)
      if (done.length) this.#undoable(page, `${title} sent to ${page.title} as a song`, [...done].reverse());
      await this.#look(page, link);
      // (one without a screen has them by number, in the order of their names)
      const numbered = manifestOf(page)?.controls.some((c) => c.id === 'play.song');
      const at = songsAmong((this.of(page).files ?? []).map((f) => f.path)).map((s) => s.name);
      const choose = numbered ? `choose song ${at.sort((a, b) => (a < b ? -1 : 1)).indexOf(name) + 1}` : `choose “${name}” on its Songs screen`;
      return done.length ? `${title} is on ${page.title}: ${choose} to play it.` : `${page.title} already has ${title} as it is.`;
    });
  }

  /** A file erased from the card, kept first. */
  async erase(page: DevicePage, file: DeviceFile): Promise<boolean> {
    const { name } = cardPlace(file.path, givesOf(page)!.folders);
    const yes = await allowed('destructive', {
      title: `Erase “${name}” from ${page.title}’s card?`,
      body: `${file.path} is erased; it is read back and kept in the library first.`,
      confirm: 'Erase',
    });
    if (!yes) return false;
    return this.#task(page, `Erasing ${name}…`, async (link) => {
      const bytes = await readCardFile(link, file.path);
      if (typeof bytes === 'string') throw new Error(`Nothing was erased: ${file.path} could not be kept (${bytes}).`);
      await this.#keep(page, new Map([[file.path, bytes]]));
      const why = await eraseCardFile(link, file.path);
      if (why) throw new Error(`Not erased: ${why}.`);
      this.#undoable(page, `${name} erased from ${page.title}’s card`, [{ path: file.path, was: bytes }]);
      await this.#look(page, link);
      return `${name} is erased from ${page.title}’s card.`;
    });
  }

  /** A change to the card in the history, undone by writing back what each path held, or erasing it where it held nothing. */
  #undoable(page: DevicePage, what: string, paths: readonly { readonly path: string; readonly was: Uint8Array | null }[]): void {
    const { name, title } = page;
    const change = changes.device(what, async () => {
      const now = devices.pages().find((p) => p.name === name);
      if (!now) throw new Error(`Not undone: ${title} is no longer here.`);
      const got = said(
        await devices.withLink(now, async (link) => {
          const why: string[] = [];
          for (const { path, was } of paths) {
            const problem = was ? await writeCardFile(link, path, was) : await eraseCardFile(link, path);
            if (problem) why.push(`${path}: ${problem}`);
          }
          return { why };
        }),
      );
      await this.read(now);
      if (got.why.length) throw new Error(`Not undone: ${got.why.join('; ')}.`);
    });
    session.offer = undoAction(() => change.id);
  }
}

export const card = new Card();
