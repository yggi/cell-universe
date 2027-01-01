// The packs on a Circuit Tracks over USB (decision 225): listed, one opened to see its projects, patches and samples, each
// taken into the library and put on the device, a project's patterns and scenes too, and a whole pack sent, backed up and
// put back. Everything runs in one file session, opened for it and closed again; what is overwritten or erased is read and
// kept in the library first (decision 004), and each change has its Undo.
import {
  bankPatches,
  BANKS,
  compositionOf,
  endSession,
  fileNameOf,
  freeName,
  heldOf,
  inSession,
  isItem,
  isPackSlot,
  isSnapshot,
  OPEN_ELSEWHERE,
  OWN_PATCHES,
  ownPatches,
  PACK_PARTS,
  packLabel,
  packNameOf,
  packOfFiles,
  packPages,
  packPlace,
  packSlot,
  patternLabel,
  patternsOf,
  PER_BANK,
  piecePage,
  placeLabel,
  projectName,
  PROJECT_BYTES,
  PROJECT_FORMAT,
  putFiles,
  putOwnPatch,
  putPatch,
  putPattern,
  putScene,
  readMidi,
  readOwnPatch,
  readPackIndex,
  readPatchSysex,
  slug,
  summedProject,
  TRACKS_FILES,
  CIRCUIT_TRACKS,
  CIRCUIT_TRACKS_MODEL,
  driverFor,
  wantedOf,
  type BundlePage,
  type DevicePage,
  type Impact,
  type ItemPage,
  type LibraryPage,
  type PackFileRead,
  type PackIndex,
  type PackPart,
  type Pattern,
  type Placement,
  type Put,
  type Wanted,
  type Was,
} from '../../../core';
import { pageHash } from '../../../core/format/names';
import { writePage } from '../../../core/format/page';
import { crc32, crcText } from '../../../core/circuit/files';
import type { Link } from '../../../core/devices/sdk';
import { sha256 } from '../../../web/codec';
import { specOf } from '../../../web/packs';
import { renditionOf } from '../../../web/renditions';
import { changes, keep, undoAction } from '../../changes.svelte';
import { devices } from '../../devices.svelte';
import { notify } from '../../notify.svelte';
import { fileOf } from '../../page-file';
import { route } from '../../route.svelte';
import { now, session } from '../../session.svelte';
import { allowed } from '../allowed';

const FILES = TRACKS_FILES;
/** An own-synth patch of Circuit Hacks as the library keeps one. */
export const OWN_PATCH_FORMAT = 'circuit-hacks-patch';

/** A pack opened: what it holds, its patches by name, and the banks they were read from. */
export interface OpenPack extends PackIndex {
  readonly banks: ReadonlyMap<number, Uint8Array>;
}

export interface PacksState {
  readonly packs?: readonly { readonly pack: number; readonly name: string }[];
  /** The pack the device had loaded as it was last asked. */
  readonly loaded?: number;
  readonly open?: OpenPack;
  /** The project looked into: its number in the open pack, and its bytes. */
  readonly project?: { readonly n: number; readonly bytes: Uint8Array };
  readonly busy?: string;
  readonly problem?: string;
}

/** A pack as a snapshot of its device has it: each file's place and its placement. */
export interface PackBackup {
  readonly page: BundlePage & { readonly taken: string };
  readonly files: readonly Placement[];
}

/** What is to be put in a pack, and how it is asked. */
interface Putting {
  readonly title: string;
  readonly body?: string;
  readonly confirm?: string;
  readonly said: string;
  readonly wanted: readonly Wanted[] | ((link: Link, index: PackIndex | null) => Promise<readonly Wanted[]>);
  /** Whether something is replaced or erased, as far as is known before it is asked. */
  readonly over: boolean;
  readonly name?: string;
}

const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const said = <T>(x: T | string): T => {
  if (typeof x === 'string') throw new Error(x);
  return x;
};

/** Whether a page is a Circuit Tracks project to put on one: a pack's, or one a backup kept. */
export const isProject = (p: LibraryPage): p is ItemPage | BundlePage => 'attachment' in p && !!p.attachment && 'format' in p && p.format === PROJECT_FORMAT;
export const isOwnPatch = (p: LibraryPage): p is ItemPage => isItem(p) && p.format === OWN_PATCH_FORMAT && !!p.attachment;
/** Whether a device keeps Circuit Hacks' own-synth patches, by the layers of the line its page says it runs. */
export const keepsOwn = (page: DevicePage): boolean => !!driverFor(page)?.firmware?.layers.includes(OWN_PATCHES);

class Packs {
  #all = $state.raw<Readonly<Record<string, PacksState>>>({});

  of(page: { readonly name: string }): PacksState {
    return this.#all[page.name] ?? {};
  }
  #set(name: string, s: PacksState): void {
    this.#all = { ...this.#all, [name]: { ...this.#all[name], ...s } };
  }

  /** What a pack is called here: `3 · Dusty`, the internal memory by what it is. */
  title(page: DevicePage, pack: number): string {
    if (pack === 0) return 'Internal memory';
    const name = this.of(page).packs?.find((p) => p.pack === pack)?.name;
    return name ? `${pack} · ${packLabel(name)}` : `Pack ${pack}`;
  }

  /** Work in a file session on a device as a task; what it says is told once it is done. */
  #task(page: DevicePage, doing: string, run: (link: Link) => Promise<string>): Promise<boolean> {
    if (this.of(page).busy || devices.reading || devices.pull) {
      notify(`${page.title} is busy: try again in a moment.`, 'warn');
      return Promise.resolve(false);
    }
    this.#set(page.name, { busy: doing, problem: '' });
    return session
      .task(doing, async () => {
        const warned: string[] = [];
        try {
          const got = await devices.withLink(page, async (link) => {
            // (asked outside a session, as the device answers it)
            const state = await link.request(FILES.STATE_QUERY, FILES.isStateReply, 1000);
            if (state) this.#set(page.name, { loaded: FILES.loadedPackOf(state) });
            const out = await inSession(
              link,
              FILES,
              async () => {
                const packs = said(await FILES.listPacks(link));
                this.#set(page.name, { packs: [...packs].sort((a, b) => a.pack - b.pack) });
                return { said: await run(link) };
              },
              (why) => warned.push(why),
            );
            return out;
          });
          session.said = said(got).said;
        } catch (e) {
          const why = e instanceof Error ? e.message : String(e);
          this.#set(page.name, { problem: why });
          throw e;
        } finally {
          if (warned.length) notify(`${page.title}: ${warned.join('; ')}.`, 'warn');
        }
      })
      .finally(() => this.#set(page.name, { busy: '' }));
  }

  /** Whether what stopped it last was a session open already, which the person may end here. */
  blocked = (page: DevicePage): boolean => this.of(page).problem === OPEN_ELSEWHERE;

  /** A session left open on it ended (Components', or one cut off). */
  async endOther(page: DevicePage): Promise<void> {
    await session.task('Ending the file session…', async () => {
      const got = await devices.withLink(page, async (link) => ({ ended: await endSession(link, FILES) }));
      const ended = said(got).ended;
      if (typeof ended === 'string') throw new Error(ended);
      this.#set(page.name, { problem: '' });
      session.said = ended ? `The file session on ${page.title} is ended.` : `No file session was open on ${page.title}.`;
    });
  }

  /** Its packs listed. */
  read(page: DevicePage): Promise<boolean> {
    return this.#task(page, 'Reading its packs…', async () => {
      const n = this.of(page).packs?.length ?? 0;
      return `${page.title} has ${counted(n, 'pack')}.`;
    });
  }

  async #file(link: Link, part: PackPart, pack: number, n: number): Promise<Uint8Array> {
    const bytes = said(await FILES.readFile(link, PACK_PARTS[part].type, pack, n));
    if (!bytes) throw new Error('the device says it holds nothing');
    return bytes;
  }

  /** A pack's files listed and its banks read, and shown. */
  async #look(page: DevicePage, link: Link, pack: number): Promise<OpenPack> {
    const index = said(await readPackIndex(link, FILES, pack));
    const banks = new Map<number, Uint8Array>();
    for (const b of index.files.banks) banks.set(b.n, await this.#file(link, 'banks', pack, b.n));
    const open = { ...index, banks };
    this.#set(page.name, { open });
    return open;
  }

  /** A pack opened: what is in it. */
  open(page: DevicePage, pack: number): Promise<boolean> {
    this.#set(page.name, { project: undefined });
    return this.#task(page, `Reading ${this.title(page, pack)}…`, async (link) => {
      await this.#look(page, link, pack);
      return '';
    });
  }
  close(page: DevicePage): void {
    this.#set(page.name, { open: undefined, project: undefined });
  }

  /** A project of the open pack read, its patterns and scenes shown. */
  look(page: DevicePage, n: number): Promise<boolean> {
    const { open } = this.of(page);
    if (!open) return Promise.resolve(false);
    return this.#task(page, `Reading project ${n + 1}…`, async (link) => {
      this.#set(page.name, { project: { n, bytes: await this.#file(link, 'projects', open.pack, n) } });
      return '';
    });
  }
  lookAway(page: DevicePage): void {
    this.#set(page.name, { project: undefined });
  }

  // ---- kept in the library

  /** The snapshots of a device that hold files of a pack, the newest first, each once while nothing in it changed. */
  backups(page: DevicePage, pack: number): PackBackup[] {
    const all = session.pages
      .filter((p): p is BundlePage & { readonly taken: string } => isSnapshot(p) && p.device === page.name)
      .sort((a, b) => a.taken.localeCompare(b.taken))
      .map((p) => ({ page: p, files: p.placements.filter((x) => packPlace(x.slot)?.pack === pack) }))
      .filter((b) => b.files.length);
    const sum = (b: PackBackup) =>
      b.files
        .map((f) => `${f.slot} ${f.item}`)
        .sort()
        .join();
    return all.filter((b, i) => i === 0 || sum(b) !== sum(all[i - 1]!)).reverse();
  }

  /** Files of a pack kept as a snapshot of the device beside what was kept before; with `whole`, all the pack holds. */
  async #keep(page: DevicePage, pack: number, files: readonly Was[], whole?: { readonly unchanged: readonly Placement[]; readonly unread: readonly string[] }) {
    const read = files.flatMap((f) => (f.bytes ? [{ held: heldOf({ pack, part: f.part, n: f.n }, f.file, f.bytes), crc: crcText(crc32(f.bytes)) }] : []));
    const name = this.of(page).packs?.find((p) => p.pack === pack)?.name;
    const facts = Object.fromEntries(devices.holdingOf(page)?.facts ?? []);
    if (name) facts[`Pack ${pack}`] = packLabel(name);
    return devices.keep(
      page,
      {
        facts: Object.entries(facts).map(([label, value]) => ({ label, value: String(value) })),
        held: read.map((r) => r.held),
        placements: [...read.map((r) => ({ slot: r.held.slot, name: r.held.name, crc: r.crc })), ...(whole?.unchanged ?? [])],
        problems: whole?.unread ?? [],
      },
      undefined,
      { part: true, ...(whole ? { whole: (slot: string) => packPlace(slot)?.pack === pack } : {}) },
    );
  }

  /** Every file of a pack, those the library has already by their CRC-32 left unread. */
  backUp(page: DevicePage, pack: number): Promise<boolean> {
    return this.#task(page, `Backing up ${this.title(page, pack)}…`, async (link) => {
      const index = said(await readPackIndex(link, FILES, pack));
      const last = new Map((devices.holdingOf(page)?.placements ?? []).filter((p) => isPackSlot(p.slot)).map((p) => [p.slot, p]));
      const here = new Set(session.pages.flatMap((p) => (isItem(p) && p.hash ? [p.hash] : [])));
      const all = (Object.keys(PACK_PARTS) as PackPart[]).flatMap((part) => index.files[part].map((f) => ({ part, ...f })));
      if (!all.length) return `${this.title(page, pack)} is empty: nothing to back up.`;
      const got: Was[] = [];
      const unchanged: Placement[] = [];
      const unread: string[] = [];
      for (const [i, f] of all.entries()) {
        this.#set(page.name, { busy: `Reading ${i + 1} of ${all.length}…` });
        const slot = packSlot({ pack, part: f.part, n: f.n });
        const was = last.get(slot);
        const name = heldOf({ pack, part: f.part, n: f.n }, f.file, new Uint8Array()).name;
        if (was?.crc && was.item && here.has(was.item) && was.name === name) {
          const crc = await FILES.fileCrc(link, PACK_PARTS[f.part].type, pack, f.n);
          if (typeof crc === 'number' && crcText(crc) === was.crc) {
            unchanged.push(was);
            continue;
          }
        }
        const bytes = await FILES.readFile(link, PACK_PARTS[f.part].type, pack, f.n);
        if (bytes instanceof Uint8Array) got.push({ part: f.part, n: f.n, file: f.file, bytes });
        else unread.push(`${f.file}: ${bytes ?? 'it holds nothing'}`);
      }
      if (!got.length && !unchanged.length) throw new Error(`Nothing backed up: ${unread.join('; ')}.`);
      await this.#keep(page, pack, got, { unchanged, unread });
      return `${this.title(page, pack)} is ${got.length ? 'backed up' : 'unchanged since its last backup'}: ${counted(got.length + unchanged.length, 'file')}.${unread.length ? ` Not in it: ${unread.join('; ')}.` : ''}`;
    });
  }

  // ---- taken into the library

  /** A pack taken whole as the library keeps one: a page for it, and one for each of its projects, patches and samples. */
  async takePack(page: DevicePage, pack: number): Promise<void> {
    let to = '';
    const ok = await this.#task(page, `Taking ${this.title(page, pack)}…`, async (link) => {
      const index = said(await readPackIndex(link, FILES, pack));
      const all = (['samples', 'banks', 'projects'] as const).flatMap((part) => index.files[part].map((f) => ({ part, ...f })));
      const files: PackFileRead[] = [];
      for (const [i, f] of all.entries()) {
        this.#set(page.name, { busy: `Reading ${i + 1} of ${all.length}…` });
        files.push({ part: f.part, n: f.n, file: f.file, bytes: await this.#file(link, f.part, pack, f.n) });
      }
      const name = pack ? packLabel(this.of(page).packs?.find((p) => p.pack === pack)?.name ?? `Pack ${pack}`) : `${page.title} internal`;
      const read = await packOfFiles(pack, name, files);
      if ('problems' in read) throw new Error(read.problems.join('; '));
      const s = freeName(`packs/${slug(name, 'pack')}`, (n) => session.taken(n)).slice('packs/'.length);
      const pages = await packPages({ ...read, color: 'blue' }, { slug: s, sha256, added: now(), source: `[[${page.name}]]` });
      await keep({ say: `Took ${name} from ${page.title}: ${counted(all.length, 'file')}.`, write: pages });
      to = `packs/${s}`;
      return session.said;
    });
    if (ok && to) route.go('bundles', to);
  }

  /** One project, patch or sample taken as a page of its own. */
  take(page: DevicePage, what: 'projects' | 'patches' | 'samples' | 'own', n: number): Promise<boolean> {
    const { open } = this.of(page);
    if (!open) return Promise.resolve(false);
    const { pack } = open;
    const where = `${this.title(page, pack)}`;
    const common = {
      dir: page.name.split('/').pop()!,
      sha256,
      added: now(),
      source: `[[${page.name}]]`,
      from: `${where} on [[${page.name}]]`,
      taken: (name: string) => session.taken(name),
    };
    const kept = async (made: { readonly name: string; readonly files: Parameters<typeof keep>[0]['write'] & {} }, title: string) => {
      await keep({ say: `Took ${title} from ${where}.`, creates: [`${made.name}.md`], write: made.files });
      return session.said;
    };
    // (a patch is in the bank read as the pack was opened)
    if (what === 'patches' || what === 'own') {
      const bank = open.banks.get(Math.floor(n / PER_BANK));
      const patch = what === 'patches' && bank ? bankPatches(bank)[n % PER_BANK] : undefined;
      const own = what === 'own' && bank ? ownPatches(bank)[n % PER_BANK] : undefined;
      return session.task('Taking a patch…', async () => {
        if (patch) await kept(await piecePage({ what, slot: n, of: patch } as Parameters<typeof piecePage>[0], common), patch.name || `Patch ${n + 1}`);
        else if (own) {
          const title = own.name || `Own-synth patch ${n + 1}`;
          const held = {
            slot: packSlot({ pack, part: 'banks', n: Math.floor(n / PER_BANK) }),
            name: title,
            kind: 'data' as const,
            format: OWN_PATCH_FORMAT,
            ext: 'ctm',
            bytes: own.bytes,
          };
          await kept(await ownPatchPage(held, common), title);
        } else throw new Error(`Patch ${n + 1} is empty.`);
      });
    }
    return this.#task(page, `Taking ${what === 'projects' ? 'project' : 'sample'} ${n + 1}…`, async (link) => {
      const bytes = await this.#file(link, what, pack, n);
      const label = open.files[what].find((f) => f.n === n)?.label ?? '';
      const piece = what === 'projects' ? { what, slot: n, of: { name: label || projectName(bytes), ncs: bytes } } : { what, slot: n, of: { name: label, wav: bytes } };
      return kept(await piecePage(piece, common), (piece.of as { name: string }).name || `${what === 'projects' ? 'Project' : 'Sample'} ${n + 1}`);
    });
  }

  // ---- put on the device

  /**
   * Files put in a pack: asked first, where the person's settings say so, with what it costs; what differs there is kept
   * before the first write; and undone by putting back what each place held.
   */
  async #put(page: DevicePage, pack: number, p: Putting): Promise<boolean> {
    const loaded = this.of(page).loaded === pack;
    const impact: Impact = p.over ? 'destructive' : 'persistent';
    const yes = await allowed(impact, {
      title: p.title,
      body: [
        ...(p.body ? [p.body] : []),
        ...(p.over ? ['What is there is read and kept in the library first.'] : []),
        loaded
          ? 'It is the loaded pack: the device loads it again afterwards, and what isn’t saved of its project is lost.'
          : 'The device stops playing and its pads are locked until it is done.',
      ].join(' '),
      confirm: p.confirm ?? (p.over ? 'Replace' : 'Put'),
    });
    if (!yes) return false;
    return this.#task(page, `${p.confirm === 'Erase' ? 'Erasing' : 'Writing'}…`, async (link) => {
      const there = this.of(page).packs?.some((x) => x.pack === pack);
      const index = there ? said(await readPackIndex(link, FILES, pack)) : null;
      const wanted = typeof p.wanted === 'function' ? await p.wanted(link, index) : p.wanted;
      const done = said(await this.#write(page, link, pack, wanted, p.name));
      if (done.changed.length || done.made || done.named) this.#undoable(page, p.said, pack, done);
      await this.#after(page, link, pack);
      if (done.problem) throw new Error(`${done.changed.length ? `${counted(done.changed.length, 'file')} written, then it stopped. ` : ''}${done.problem}.`);
      return done.changed.length || done.made || done.named ? `${p.said}.` : `${this.title(page, pack)} already holds it as it is.`;
    });
  }

  #write(page: DevicePage, link: Link, pack: number, wanted: readonly Wanted[], name?: string): Promise<Put | string> {
    // (the loaded pack keeps its name: naming it would load its project again over what isn't saved)
    const rename = name && this.of(page).loaded !== pack ? { name } : {};
    return putFiles(link, FILES, CIRCUIT_TRACKS_MODEL, pack, wanted, {
      ...rename,
      keep: async (was) => void (await this.#keep(page, pack, was)),
      onProgress: (doing, n, total) => this.#set(page.name, { busy: `${doing === 'comparing' ? 'Comparing' : 'Writing'} ${n + 1} of ${total}…` }),
    });
  }

  /** What is shown of the device read again after a write, in the same session. */
  async #after(page: DevicePage, link: Link, pack: number): Promise<void> {
    const packs = said(await FILES.listPacks(link));
    this.#set(page.name, { packs: [...packs].sort((a, b) => a.pack - b.pack) });
    const { open, project } = this.of(page);
    if (open?.pack !== pack) return;
    if (!packs.some((p) => p.pack === pack)) return this.close(page);
    const now = await this.#look(page, link, pack);
    if (!project) return;
    if (now.files.projects.some((f) => f.n === project.n)) this.#set(page.name, { project: { n: project.n, bytes: await this.#file(link, 'projects', pack, project.n) } });
    else this.lookAway(page);
  }

  #undoable(page: DevicePage, what: string, pack: number, done: Put): void {
    const { name, title } = page;
    const change = changes.device(what, async () => {
      const here = devices.pages().find((p) => p.name === name);
      if (!here) throw new Error(`Not undone: ${title} is no longer here.`);
      if (this.of(here).busy) throw new Error(`Not undone: ${title} is busy.`);
      let problem = '';
      this.#set(name, { busy: 'Undoing…' });
      const ok = await devices
        .withLink(here, (link) =>
          inSession(link, FILES, async () => {
            const packs = said(await FILES.listPacks(link));
            this.#set(name, { packs });
            if (done.changed.length || done.named) {
              const back = said(await this.#write(here, link, pack, done.changed, done.named));
              problem = back.problem ?? '';
            }
            // a pack this made is taken away again, where nothing else has come into it
            if (done.made && !problem) {
              const index = said(await readPackIndex(link, FILES, pack));
              if (!index.files.projects.length && !index.files.banks.length && !index.files.samples.length) problem = (await FILES.erasePack(link, pack)) ?? '';
            }
            await this.#after(here, link, pack);
            return true as const;
          }),
        )
        .finally(() => this.#set(name, { busy: '' }));
      if (typeof ok === 'string') throw new Error(`Not undone: ${ok}.`);
      if (problem) throw new Error(`Not undone: ${problem}.`);
    });
    session.offer = undoAction(() => change.id);
  }

  #has(page: DevicePage, part: PackPart, n: number): { readonly file: string; readonly label: string } | undefined {
    return this.of(page).open?.files[part].find((f) => f.n === n);
  }

  /** A project page's file put in a slot of the open pack. */
  async putProject(page: DevicePage, n: number, from: ItemPage | BundlePage): Promise<boolean> {
    const pack = this.of(page).open!.pack;
    const was = this.#has(page, 'projects', n);
    const bytes = await fileOf(from);
    return this.#put(page, pack, {
      title: `Put “${from.title}” in project ${n + 1} of ${this.title(page, pack)}?`,
      body: `${was ? `It replaces ${was.label || `project ${n + 1}`}. ` : ''}It plays this pack’s patches and samples, by their slots.${!keepsOwn(page) && bytes.length > PROJECT_BYTES ? ' It was saved by Circuit Hacks, whose extra lanes this device may leave out.' : ''}`,
      over: !!was,
      said: `${from.title} is project ${n + 1} of ${this.title(page, pack)}`,
      wanted: [{ part: 'projects', n, file: fileNameOf('projects', n, from.title), bytes }],
    });
  }

  /** A recording put in a sample slot of the open pack, rendered as the device takes one. */
  async putSample(page: DevicePage, n: number, from: ItemPage): Promise<boolean> {
    const pack = this.of(page).open!.pack;
    const was = this.#has(page, 'samples', n);
    const r = await renditionOf(session.store!, from, CIRCUIT_TRACKS);
    const why = 'problem' in r ? r.problem : r.clipped ? `it clips ${r.clipped} samples; lower its gain` : '';
    if ('problem' in r || why) {
      notify(`${from.title} can’t be put on ${page.title}: ${why}.`, 'error');
      return false;
    }
    return this.#put(page, pack, {
      title: `Put “${from.title}” in sample ${n + 1} of ${this.title(page, pack)}?`,
      ...(was ? { body: `It replaces ${was.label || `sample ${n + 1}`} for every project of the pack that plays it.` } : {}),
      over: !!was,
      said: `${from.title} is sample ${n + 1} of ${this.title(page, pack)}`,
      wanted: [{ part: 'samples', n, file: fileNameOf('samples', n, from.title), bytes: r.wav }],
    });
  }

  /** A bank of the open pack changed in one record: the bank as it is on the device then, never as it was last shown. */
  #bank(pack: number, n: number, edit: (bank: Uint8Array | null, r: number) => Uint8Array): Putting['wanted'] {
    const b = Math.floor(n / PER_BANK);
    return async (link, index) => {
      const there = index?.files.banks.find((f) => f.n === b);
      const was = there ? await this.#file(link, 'banks', pack, b) : null;
      return [{ part: 'banks', n: b, file: there?.file ?? fileNameOf('banks', b, ''), bytes: edit(was, n % PER_BANK) }];
    };
  }

  /** A patch page, or an own-synth patch, put in a patch slot of the open pack; the other of the two stays. */
  async putPatch(page: DevicePage, n: number, from: ItemPage, own = false): Promise<boolean> {
    const pack = this.of(page).open!.pack;
    const bytes = await fileOf(from);
    const patch = own ? readOwnPatch(bytes) : readPatchSysex(bytes);
    if (!patch || 'problem' in patch || ('sound' in patch && !patch.sound)) {
      notify(`${from.title} isn’t a patch ${page.title} plays${patch && 'problem' in patch ? `: ${patch.problem}` : ''}.`, 'error');
      return false;
    }
    const body = 'body' in patch ? patch.body : patch.bytes;
    const was = this.patchName(page, n, own);
    const kind = own ? 'own-synth patch' : 'patch';
    return this.#put(page, pack, {
      title: `Put “${from.title}” in ${kind} ${n + 1} of ${this.title(page, pack)}?`,
      ...(was !== undefined ? { body: `It replaces ${was || `${kind} ${n + 1}`}. Projects saved with it keep their own copy.` } : {}),
      over: was !== undefined,
      said: `${from.title} is ${kind} ${n + 1} of ${this.title(page, pack)}`,
      wanted: this.#bank(pack, n, (bank, r) => (own ? putOwnPatch(bank, r, body) : putPatch(bank, r, body))),
    });
  }

  /** A patch slot's name in the open pack; undefined where it is empty. */
  patchName(page: DevicePage, n: number, own = false): string | undefined {
    const bank = this.of(page).open?.banks.get(Math.floor(n / PER_BANK));
    return bank ? (own ? ownPatches(bank) : bankPatches(bank))[n % PER_BANK]?.name : undefined;
  }

  /** A slot of the open pack erased, kept first. */
  erase(page: DevicePage, what: 'projects' | 'patches' | 'samples' | 'own', n: number): Promise<boolean> {
    const pack = this.of(page).open!.pack;
    const bank = what === 'patches' || what === 'own';
    const one = { projects: 'Project', patches: 'Patch', samples: 'Sample', own: 'Own-synth patch' }[what];
    const name = (bank ? this.patchName(page, n, what === 'own') : this.#has(page, what, n)?.label) || `${one} ${n + 1}`;
    return this.#put(page, pack, {
      title: `Erase “${name}” from ${this.title(page, pack)}?`,
      over: true,
      confirm: 'Erase',
      said: `${name} is erased from ${this.title(page, pack)}`,
      wanted: bank
        ? this.#bank(pack, n, (b, r) => (what === 'own' ? putOwnPatch(b, r, null) : putPatch(b, r, null)))
        : [{ part: what, n, file: this.#has(page, what, n)!.file, bytes: null }],
    });
  }

  /** The project looked into changed by `edit`, from its bytes as they are on the device when it is written. */
  #edit(page: DevicePage, say: Pick<Putting, 'title' | 'body' | 'said' | 'over'>, edit: (ncs: Uint8Array) => Uint8Array): Promise<boolean> {
    const { open, project } = this.of(page);
    const { pack } = open!;
    return this.#put(page, pack, {
      ...say,
      wanted: async (link, index) => {
        const there = index?.files.projects.find((f) => f.n === project!.n);
        if (!there) throw new Error(`Project ${project!.n + 1} is no longer there.`);
        return [{ part: 'projects', n: project!.n, file: there.file, bytes: summedProject(edit(await this.#file(link, 'projects', pack, project!.n))) }];
      },
    });
  }

  /** Patterns put in a row on a track of the project looked into, from its pattern `index` on. */
  #patterns(page: DevicePage, track: number, index: number, blocks: readonly Uint8Array[], title: string, note = ''): Promise<boolean> {
    const last = index + blocks.length - 1;
    const where = `${placeLabel(track, index)}${blocks.length > 1 ? ` to ${last + 1}` : ''}`;
    return this.#edit(
      page,
      {
        title: `Put “${title}” in ${where}?`,
        body: `What ${blocks.length > 1 ? 'those patterns hold' : 'that pattern holds'} of ${this.#projectTitle(page)} is replaced; its sounds and the rest stay.${note}`,
        over: true,
        said: `${title} is ${where} of ${this.#projectTitle(page)}`,
      },
      (ncs) => blocks.reduce((b, block, i) => putPattern(b, track, index + i, block), ncs),
    );
  }

  #projectTitle(page: DevicePage): string {
    const { project, open } = this.of(page);
    return open?.files.projects.find((f) => f.n === project?.n)?.label || (project ? projectName(project.bytes) || `project ${project.n + 1}` : 'the project');
  }

  /** A score's notes put as patterns of a track, two bars of sixteenths each, and what has no place in them said first. */
  async putScore(page: DevicePage, track: number, index: number, from: ItemPage): Promise<boolean> {
    const midi = readMidi(await fileOf(from));
    const made = 'problem' in midi ? midi : patternsOf(midi, track, 8 - index);
    if ('problem' in made) {
      notify(`${from.title} can’t be put as a pattern: ${made.problem}.`, 'error');
      return false;
    }
    return this.#patterns(page, track, index, made.blocks, from.title, made.left.length ? ` Left out: ${made.left.join(', ')}.` : '');
  }

  /** A pattern of a project put in the place of another of a track of its kind. */
  putPattern(page: DevicePage, index: number, pattern: Pattern, track: number, block: Uint8Array, from: string): Promise<boolean> {
    return this.#patterns(page, track, index, [block], `${patternLabel(pattern)} of ${from}`);
  }

  /** A scene of a project put in the place of one of the project looked into, its patterns in those it has free. */
  async putScene(page: DevicePage, to: number, from: Uint8Array, scene: number, title: string, over: boolean): Promise<boolean> {
    const { project } = this.of(page);
    const tried = putScene(project!.bytes, to, from, scene);
    if ('problem' in tried) {
      notify(`Scene ${scene + 1} of ${title} can’t be put in ${this.#projectTitle(page)}: ${tried.problem}.`, 'error');
      return false;
    }
    const fresh = tried.chains.filter((c) => !c.there).reduce((n, c) => n + c.last - c.first + 1, 0);
    return this.#edit(
      page,
      {
        title: `Put scene ${scene + 1} of “${title}” in scene ${to + 1}?`,
        body: `${over ? `Scene ${to + 1} of ${this.#projectTitle(page)} is replaced; the patterns it played stay. ` : ''}${fresh ? `Its ${counted(fresh, 'pattern')} ${fresh === 1 ? 'goes' : 'go'} where ${this.#projectTitle(page)} has none.` : 'Its patterns are there already.'} It plays this project’s sounds.`,
        over,
        said: `Scene ${scene + 1} of ${title} is scene ${to + 1} of ${this.#projectTitle(page)}`,
      },
      (ncs) => {
        const put = putScene(ncs, to, from, scene);
        if ('problem' in put) throw new Error(put.problem);
        return put.ncs;
      },
    );
  }

  /** A pack of the library sent as a pack of the device: every slot of it, one it leaves empty erased. */
  async sendPack(page: DevicePage, pack: number, from: BundlePage): Promise<boolean> {
    let spec: Awaited<ReturnType<typeof specOf>> | undefined;
    const ok = await session.task(`Making ${from.title}…`, async () => {
      spec = await specOf(session.store!, session.library!, compositionOf(from), (s) => (session.progress = `Making renditions… ${s}`));
      session.said = '';
    });
    if (!ok || !spec) return false;
    if ('problems' in spec) {
      notify(`${from.title} can’t be sent: ${spec.problems.join('; ')}.`, 'error');
      return false;
    }
    const made = spec;
    const there = this.of(page).packs?.find((p) => p.pack === pack);
    return this.#put(page, pack, {
      title: `Send “${from.title}” to ${page.title} as pack ${pack}?`,
      body: there
        ? `It takes the place of ${packLabel(there.name)}: what that has and this hasn’t is erased.${keepsOwn(page) ? ' Circuit Hacks’ own-synth patches in it stay.' : ''}${this.of(page).loaded === pack ? ' It keeps its name while it is loaded.' : ''}`
        : 'A new pack is made for it.',
      over: !!there,
      confirm: there ? 'Replace' : 'Send',
      said: `${from.title} is pack ${pack} of ${page.title}`,
      name: packNameOf(pack, from.title),
      wanted: async (link, index) => {
        const banks = new Map<number, Uint8Array>();
        for (const b of index?.files.banks ?? []) if (b.n < BANKS) banks.set(b.n, await this.#file(link, 'banks', pack, b.n));
        return wantedOf(made, index, banks);
      },
    });
  }

  /** A backup's files put back where they differ; what has come into the pack since stays. */
  async putBack(page: DevicePage, pack: number, backup: PackBackup): Promise<boolean> {
    const byHash = new Map(session.pages.flatMap((p) => (isItem(p) && p.hash && p.attachment ? [[p.hash, p] as const] : [])));
    const files = backup.files.flatMap((f) => {
      const [item, place] = [byHash.get(f.item ?? ''), packPlace(f.slot)];
      return item && place ? [{ item, place, name: f.name ?? '' }] : [];
    });
    if (!files.length) {
      notify('Nothing to put back: the library no longer has those files.', 'warn');
      return false;
    }
    const gone = backup.files.length - files.length;
    const there = this.of(page).packs?.some((p) => p.pack === pack);
    const label = (backup.page.meta.facts as Record<string, string> | undefined)?.[`Pack ${pack}`];
    return this.#put(page, pack, {
      title: `Put this backup of ${label ?? this.title(page, pack)} back?`,
      body: `${counted(files.length, 'file')} go on it where it differs; what came into it since stays.${gone ? ` ${counted(gone, 'file')} of it ${gone === 1 ? 'is' : 'are'} no longer in the library.` : ''}`,
      over: !!there,
      said: `The backup of ${label ?? this.title(page, pack)} is back on ${page.title}`,
      ...(label && !there ? { name: packNameOf(pack, label) } : {}),
      wanted: async () => {
        const out: Wanted[] = [];
        for (const { item, place, name } of files) {
          // (a file the device had named itself was kept under what it is: it gets its own name again)
          const own = heldOf(place, '', new Uint8Array()).name === name;
          out.push({ part: place.part, n: place.n, file: fileNameOf(place.part, place.n, own ? '' : name), bytes: await fileOf(item) });
        }
        return out;
      },
    });
  }

  /** A pack erased whole, all of it kept first; never the loaded one. */
  async erasePack(page: DevicePage, pack: number): Promise<boolean> {
    const title = this.title(page, pack);
    if (this.of(page).loaded === pack) {
      notify(`${title} is the pack ${page.title} has loaded: load another on it first.`, 'warn');
      return false;
    }
    const yes = await allowed('destructive', {
      title: `Erase ${title} from ${page.title}?`,
      body: 'All of it is read and kept in the library first; then the pack is gone from its card.',
      confirm: 'Erase',
    });
    if (!yes) return false;
    return this.#task(page, `Erasing ${title}…`, async (link) => {
      // (asked again as the task began: a pack loaded since is left)
      if (this.of(page).loaded === pack) throw new Error(`${title} was loaded since: nothing was erased.`);
      const name = this.of(page).packs!.find((p) => p.pack === pack)!.name;
      const index = said(await readPackIndex(link, FILES, pack));
      const was: Was[] = [];
      const all = (Object.keys(PACK_PARTS) as PackPart[]).flatMap((part) => index.files[part].map((f) => ({ part, ...f })));
      for (const [i, f] of all.entries()) {
        this.#set(page.name, { busy: `Keeping ${i + 1} of ${all.length}…` });
        was.push({ part: f.part, n: f.n, file: f.file, bytes: await this.#file(link, f.part, pack, f.n) });
      }
      if (was.length) await this.#keep(page, pack, was);
      const why = await FILES.erasePack(link, pack);
      if (why) throw new Error(`Not erased: ${why}.`);
      this.#undoable(page, `${title} erased from ${page.title}`, pack, { changed: was, same: 0, named: name, made: false });
      await this.#after(page, link, pack);
      return `${title} is erased from ${page.title}.`;
    });
  }
}

/** An own-synth patch as a page beside its `.ctm` file, as Circuit Hacks' own app saves one. */
async function ownPatchPage(
  held: { readonly name: string; readonly format: string; readonly ext: string; readonly bytes: Uint8Array },
  o: { readonly dir: string; readonly added: string; readonly source: string; readonly from: string; readonly taken: (name: string) => boolean },
) {
  const name = freeName(`data/${o.dir}/${slug(held.name, 'own-synth-patch')}`, o.taken);
  const attachment = `${name.split('/').pop()}.${held.ext}`;
  const frontmatter = {
    kind: 'data',
    title: held.name,
    tags: ['circuit-tracks', 'circuit-hacks'],
    added: o.added,
    source: o.source,
    format: held.format,
    attachment,
    hash: await pageHash(sha256, held.bytes),
  };
  return {
    name,
    files: [
      { path: `data/${o.dir}/${attachment}`, data: held.bytes },
      { path: `${name}.md`, data: writePage({ frontmatter, body: `An own-synth patch of Circuit Hacks, from ${o.from}.\n` }) },
    ],
  };
}

export const packs = new Packs();
