// The devices as the app sees them: MIDI asked for once, the ports watched, each found device matched to its page in
// the library (online), and what each was read holding, this session (current) or last saved (the latest snapshot).
import {
  speakBy,
  speaksByNumber,
  portLabel,
  audioName,
  devicePage,
  discover,
  discoverAudio,
  DRIVERS,
  driverFor,
  isItem,
  isLive,
  isSnapshot,
  impactClassesOf,
  learnedClasses,
  learnedControls,
  messageImpact,
  mostOf,
  impactRank,
  IMPACT_WORDS,
  type Actor,
  type Impact,
  type ImpactClass,
  keptFrom,
  pageOf,
  claimed,
  driverByIdentity,
  driverWords,
  pageOfAudio,
  snapshotFiles,
  holdsOf,
  holdsTheSame,
  changesBetween,
  withKey,
  type HeldChange,
  type AudioFound,
  type BundlePage,
  type DevicePage,
  type DeviceState,
  type Found,
  type Port,
  type ItemPage,
  type Link,
  type Placement,
  type Progress,
  type RemoteControl,
  type ReadOptions,
  isPlayed,
  foundToRead,
  playsBy,
  isOwnInterface,
  fnv1a,
  getsThrough,
  type Reach,
} from '../core';
import { sha256 } from '../web/codec';
import { connectMidi, midiGranted, type Midi, type Tapped } from '../web/local/midi';
import { audioPorts, listsAudio, onAudioChange } from '../web/local/audio';
import { now, session } from './session.svelte';
import { change } from './changes.svelte';
import { setDriver, setFirmware } from './pages.svelte';
import { channelsSet } from './drivers/channels';
import { keptManifest, learnFrom, learnKept } from './learned';
import { verdictFor } from './impacts.svelte';
import { notify } from './notify.svelte';
import { dialogs } from './dialogs.svelte';
import { playback } from './playback.svelte';
import { keepJson, keptJson, keptRecord, keptText } from './kept';

/** What a device holds, as its driver read it: the facts it says of itself and its slots, when, and whether it is kept. */
export interface Holding {
  readonly facts: readonly (readonly [string, string])[];
  readonly placements: readonly Placement[];
  readonly at: string;
  readonly saved: boolean;
}

/** The port this computer's surface comes in on, as a tap names it (decision 182): no port of the browser's. */
export const SURFACE_PORT = 'computer:surface';
export const SURFACE_LABEL = "This computer's keys";

class Devices {
  midi = $state.raw<Midi | null>(null);
  /** Who listens to this computer's surface (its keys and pads, decision 182), as `listen` hands a device's input. */
  #surface = new Set<(data: Uint8Array) => void>();
  /** Who taps every message (`tap`): this computer's surface's as well as the wire's. */
  #surfaceTaps = new Set<(m: Tapped) => void>();

  /**
   * A message this computer's surface plays (decision 182): its keys and pads are its control, as a Launchkey's are a
   * Launchkey's, so what they play comes in where a device's MIDI does: to each listener of its page (the patch's
   * crossings, the chains) and to every tap (the MIDI log, knob learn), said to come in on `SURFACE_PORT`.
   */
  fromSurface(data: readonly number[]): void {
    const bytes = Uint8Array.from(data);
    for (const take of this.#surface) take(bytes);
    if (!this.#surfaceTaps.size) return;
    const m: Tapped = { dir: 'rx', port: SURFACE_LABEL, id: SURFACE_PORT, data: bytes, time: performance.now() };
    for (const take of this.#surfaceTaps) take(m);
  }

  /** Every message over the wire both ways (`Midi.tap`, decision 027) and what this computer's surface plays; a function that stops. */
  tap(take: (m: Tapped) => void): () => void {
    this.#surfaceTaps.add(take);
    const stop = this.midi?.tap(take);
    return () => {
      this.#surfaceTaps.delete(take);
      stop?.();
    };
  }
  error = $state('');
  /** The devices on the MIDI ports, as the drivers find them. */
  #discovered = $state.raw<readonly Found[]>([]);
  /** Which of its ports of one name each device page speaks by, as the person chose it here (decision 081), counted from 1. */
  #speaks = $state<Record<string, number>>(((v) => (v && typeof v === 'object' ? (v as Record<string, number>) : {}))(keptJson('device-ports')));
  /** The devices on the MIDI ports, each speaking by the port the person chose for it, else its driver's. */
  readonly found: readonly Found[] = $derived.by(() => {
    const ports = this.midi?.ports();
    if (!ports) return this.#discovered;
    const pages = this.pages();
    return this.#discovered.map((d) => {
      // a port the generic driver found is its page's driver's where that page was handed over by its identity (decision 126)
      const f = claimed(d, pages);
      const page = pageOf(f, pages);
      const n = page ? this.#speaks[page.name] : undefined;
      return n ? speakBy(f, n, ports) : f;
    });
  });

  /** Which of its ports of one name a device speaks by (`#2` is 2), 0 where it has none alike. */
  speaksBy(found: Found): number {
    return this.midi ? speaksByNumber(found, this.midi.ports()) : 0;
  }

  /** The person's choice of the port a device speaks by, kept in this browser. */
  speakVia(page: DevicePage, n: number): void {
    this.#speaks = { ...this.#speaks, [page.name]: n };
    keepJson('device-ports', this.#speaks);
  }
  /** Audio interfaces found among the browser's audio inputs and outputs (decision 046), named once an input is allowed. */
  audio = $state.raw<readonly AudioFound[]>([]);
  #watchingAudio = false;
  /** What each device page was read holding this session, and when. */
  live = $state.raw<Readonly<Record<string, { readonly state: DeviceState; readonly at: string }>>>({});
  reading = $state<string | null>(null);
  /** How many drivers were learned this visit from what their devices brought (decision 172): a page that draws one reads it again. */
  learned = $state(0);
  /** A pull of a device's samples under way: the device page's name, whether audio is pulled, how far it has come. */
  pull = $state<{ readonly device: string; readonly download: boolean; readonly progress: Progress | null } | null>(null);
  #stop: { aborted: boolean } | null = null;

  /** MIDI with SysEx asked for; quietly only when it was granted before. */
  async connect(quietly = false): Promise<void> {
    if (this.midi) return;
    if (quietly && !(await midiGranted())) return;
    const midi = await connectMidi(() => this.scan());
    if (typeof midi === 'string') {
      this.error = midi;
      return;
    }
    this.error = '';
    this.midi = midi;
    this.scan();
    // what is here as the tab goes is last seen then
    addEventListener('pagehide', () => this.#saw(this.pages().filter((p) => !!this.foundFor(p))));
  }

  scan(): void {
    const was = this.pages().filter((p) => !!this.foundFor(p));
    this.#discovered = this.midi ? discover(this.midi.ports()) : [];
    const here = this.pages().filter((p) => !!this.foundFor(p));
    this.#saw([...was, ...here]);
    // each device read as it connects (or as MIDI is first granted), one after another, unless its page says not to
    const came = here.filter((p) => !was.some((w) => w.name === p.name));
    for (const p of came) if (this.readsOnConnect(p) && driverFor(p)?.read && !this.#arrivals.includes(p.name)) this.#arrivals.push(p.name);
    void this.#readArrivals();
  }

  /** Device pages whose read on connection is turned off, by name, kept in this browser; every other is read as it connects. */
  #noAutoRead = $state<readonly string[]>(((v) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []))(keptJson('device-no-auto-read')));
  /** Whether a device is read as it connects: every one, unless its page said not to. */
  readsOnConnect(page: DevicePage): boolean {
    return keptText('device-read-on-connect') !== 'off' && !this.#noAutoRead.includes(page.name);
  }
  setReadsOnConnect(page: DevicePage, on: boolean): void {
    this.#noAutoRead = on ? this.#noAutoRead.filter((n) => n !== page.name) : [...this.#noAutoRead.filter((n) => n !== page.name), page.name];
    keepJson('device-no-auto-read', this.#noAutoRead);
  }
  /** Each device's last read on connection, by page: when, and what it said or why it failed. Told on its page, never as a toast. */
  autoReads = $state<Record<string, { readonly at: string; readonly said?: string; readonly problem?: string }>>({});
  /** The devices that connected and wait for their read, by page name, the first first. */
  #arrivals: string[] = [];
  #reading = false;
  async #readArrivals(): Promise<void> {
    if (this.#reading) return;
    this.#reading = true;
    try {
      for (let name = this.#arrivals.shift(); name; name = this.#arrivals.shift()) {
        // a read the person started, or a pull, goes first: its device's link is busy until then
        while (this.reading || this.pull) await new Promise((r) => setTimeout(r, 300));
        const page = this.pages().find((p) => p.name === name);
        if (!page || !this.foundFor(page) || !this.readsOnConnect(page)) continue;
        try {
          const { said } = await this.#read(page, {});
          this.autoReads = { ...this.autoReads, [name]: { at: now(), said } };
        } catch (e) {
          this.autoReads = { ...this.autoReads, [name]: { at: now(), problem: e instanceof Error ? e.message : String(e) } };
        }
      }
    } finally {
      this.#reading = false;
    }
  }

  /** When each device page was last seen on its ports here (decision 158), kept in this browser: its Offline line says it. */
  #seen = $state<Record<string, string>>(keptRecord('device-seen') as Record<string, string>);
  #saw(pages: readonly DevicePage[]): void {
    if (!pages.length) return;
    const at = new Date().toISOString();
    this.#seen = { ...this.#seen, ...Object.fromEntries(pages.map((p) => [p.name, at])) };
    keepJson('device-seen', this.#seen);
  }
  /** When a device was last seen here, if ever. */
  seen(page: DevicePage): string | undefined {
    return this.#seen[page.name];
  }

  /** Ports the person said are not theirs (decision 158), by name, kept in this browser: not offered as new again. */
  #ignored = $state<readonly string[]>(((v) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []))(keptJson('device-ignored')));
  /** The name a device found and not added goes by: its MIDI port's, else its audio's. */
  #nameOf = (found: { readonly midi?: Found | undefined; readonly audio?: AudioFound | undefined }): string => (found.midi ?? found.audio)?.name ?? '';
  ignored(found: { readonly midi?: Found | undefined; readonly audio?: AudioFound | undefined }): boolean {
    return this.#ignored.includes(this.#nameOf(found));
  }
  /** Not mine: never offered again; `undefined` offers every one again. */
  ignore(found: { readonly midi?: Found | undefined; readonly audio?: AudioFound | undefined } | undefined): void {
    this.#ignored = found ? [...new Set([...this.#ignored, this.#nameOf(found)])] : [];
    keepJson('device-ignored', this.#ignored.length ? this.#ignored : undefined);
  }
  /** How many ports are said not to be the person's. */
  get ignoredCount(): number {
    return this.#ignored.length;
  }

  /** Lists the audio interfaces, and from then on follows them as they come and go. */
  async scanAudio(): Promise<void> {
    if (!listsAudio()) return;
    if (!this.#watchingAudio) {
      this.#watchingAudio = true;
      onAudioChange(() => void this.scanAudio());
    }
    this.audio = discoverAudio(await audioPorts(), DRIVERS);
  }

  /** The audio interface a page is, if it is plugged in; by its name, as `foundFor`. */
  audioFor(page: DevicePage): AudioFound | undefined {
    const pages = this.pages();
    return this.audio.find((a) => pageOfAudio(a, pages)?.name === page.name);
  }

  /** The library's page an audio interface is, if it was added. */
  pageForAudio(found: AudioFound): DevicePage | undefined {
    return pageOfAudio(found, this.pages());
  }

  /** The audio interface a device found on MIDI is too, by its driver and its name: the EP-133's USB audio beside its MIDI. */
  companion(midi: Found): AudioFound | undefined {
    const name = audioName(midi.name).toLowerCase();
    const same = (a: AudioFound) => a.name.toLowerCase().startsWith(name) || name.startsWith(a.name.toLowerCase());
    const mine = this.audio.filter((a) => a.driver === midi.driver && !this.pageForAudio(a));
    return mine.find(same) ?? (mine.length === 1 ? mine[0] : undefined);
  }

  /** How many devices are plugged in, on MIDI or audio: an interface counted once when it is also a device found on MIDI. */
  onlineCount(): number {
    const viaMidi = new Set(this.found.map((f) => this.pageFor(f)).filter(Boolean));
    return this.found.length + this.audio.filter((a) => !this.companionOf(a) && !viaMidi.has(this.pageForAudio(a))).length;
  }

  /** The device found on MIDI an audio interface is too, if any: the inverse of `companion`. */
  companionOf(audio: AudioFound): Found | undefined {
    return this.found.find((f) => this.companion(f) === audio);
  }

  /** Whether a device is plugged in, on its MIDI ports or its audio ports, or MIDI reaches it through a cable (decision 213); this computer always is (decision 149's `host`). */
  online(page: DevicePage): boolean {
    return !!driverFor(page)?.host || !!this.foundFor(page) || !!this.audioFor(page) || !!this.reach(page, 'to') || !!this.reach(page, 'from');
  }

  /** How MIDI gets to a device over the loaded setup's cables, or from it (decision 213): the setups', which know them. */
  reachOf: (page: DevicePage, way: 'to' | 'from') => Reach | undefined = () => undefined;
  /** The way MIDI goes to a device with no port of its own here, or from it, through the devices the loaded setup cables it to. */
  reach(page: DevicePage, way: 'to' | 'from'): Reach | undefined {
    return this.midi && !this.foundFor(page) ? this.reachOf(page, way) : undefined;
  }
  /** Whether MIDI can be sent to a device now: on a port of its own, or through a cable. */
  takes(page: DevicePage): boolean {
    return !!this.portsOf(page)?.output;
  }
  /** Why nothing is sent to a device now, in words. */
  whyNot(page: DevicePage): string {
    return page.port === undefined && driverFor(page)?.generic
      ? `nothing here reaches ${page.title}: it has no port on this computer, and no cable of the loaded setup brings it MIDI`
      : `${page.title} is not plugged in`;
  }

  /** This computer's own audio interfaces kept as pages (decision 078): the soundcard's, shown under it, never among the devices. */
  interfacePages(): DevicePage[] {
    return this.pages().filter((p) => isOwnInterface(driverFor(p)));
  }

  /** The audio interfaces plugged in that no driver of their own claims and no page keeps: this computer's, offered under it. */
  unclaimedAudio(): AudioFound[] {
    return this.audio.filter((a) => isOwnInterface(a.driver) && !this.pageForAudio(a));
  }

  /**
   * The MIDI ports no device found speaks for (a system's Midi Through, a program's virtual port): this computer's own, by
   * name once, with how many inputs and outputs go by it where a system names a device's ports alike (Android).
   */
  ownPorts(): readonly { readonly name: string; readonly inputs: number; readonly outputs: number }[] {
    if (!this.midi) return [];
    const ids = new Set(this.found.flatMap((f) => [f.input?.id, f.output?.id, ...(f.others ?? []).flatMap((o) => [o.input?.id, o.output?.id])]));
    const { inputs, outputs } = this.midi.ports();
    const count = new Map<string, { inputs: number; outputs: number }>();
    const tally = (p: { id: string; name: string }, way: 'inputs' | 'outputs') => {
      if (ids.has(p.id)) return;
      const c = count.get(p.name) ?? { inputs: 0, outputs: 0 };
      c[way]++;
      count.set(p.name, c);
    };
    for (const p of inputs) tally(p, 'inputs');
    for (const p of outputs) tally(p, 'outputs');
    return [...count].map(([name, c]) => ({ name, ...c }));
  }

  /** The person's devices: every device page but this computer's, which a setup names `computer` (decision 167). */
  pages(): DevicePage[] {
    return session.pages.filter((p): p is DevicePage => p.kind === 'device' && !driverFor(p as DevicePage)?.host);
  }

  /** The device a port is, by its id and its way (`rx` an input, `tx` an output): the one it speaks for, not its other ports (decision 081). */
  foundAt(dir: 'rx' | 'tx', id: string): Found | undefined {
    return this.found.find((f) => (dir === 'rx' ? f.input?.id : f.output?.id) === id);
  }

  /** A port's label, its name numbered where others share it (`L6max #2`), by its way and id. */
  portLabel(dir: 'rx' | 'tx', id: string | undefined): string {
    if (!id || !this.midi) return id ?? '';
    const ports = this.midi.ports();
    return portLabel(dir === 'rx' ? ports.inputs : ports.outputs, id);
  }

  /**
   * The device found on the ports that a page is, if it is plugged in. The page goes by its name: the library read again
   * (a sync, a snapshot kept) makes every page anew, and what follows a device holds the one it began with.
   */
  foundFor(page: DevicePage): Found | undefined {
    const pages = this.pages();
    return this.found.find((f) => pageOf(f, pages)?.name === page.name);
  }

  /** The library's page a found device is, if it was added. */
  pageFor(found: Found): DevicePage | undefined {
    return pageOf(found, this.pages());
  }

  /** The latest snapshot of a device in the library. */
  lastSnapshot(page: DevicePage): (BundlePage & { readonly taken: string }) | undefined {
    return session.pages
      .filter((p): p is BundlePage & { readonly device: string; readonly taken: string } => isSnapshot(p) && p.device === page.name)
      .sort((a, b) => b.taken.localeCompare(a.taken))[0];
  }

  /** What a device holds as last known (decision 017): its latest snapshot when it is as fresh as this session's read, else the read. */
  holdingOf(page: DevicePage): Holding | null {
    const live = this.live[page.name];
    const last = this.lastSnapshot(page);
    if (last && (!live || last.taken >= live.at))
      return { facts: Object.entries((last.meta.facts as Record<string, string> | undefined) ?? {}), placements: last.placements, at: last.taken, saved: true };
    return live ? { facts: live.state.facts.map((f) => [f.label, f.value] as const), placements: live.state.placements, at: live.at, saved: false } : null;
  }

  /**
   * What is on a device, slot by slot, as it was last read or is held live: each slot's name and the library's page kept
   * for it (by its hash) when there is one. The tree's "On it" and the device page's both read this.
   */
  onIt(page: DevicePage): { readonly placement: Placement; readonly page?: ItemPage }[] {
    const placements = this.holdingOf(page)?.placements ?? [];
    if (!placements.length) return [];
    const byHash = new Map(session.pages.filter(isItem).flatMap((x) => (x.hash ? [[x.hash, x] as const] : [])));
    return placements.map((placement) => ({ placement, page: placement.item ? byHash.get(placement.item) : undefined }));
  }

  /** Adds a device found on MIDI ports, on audio ports, or both, as a page. */
  add(found: { readonly midi?: Found; readonly audio?: AudioFound }): Promise<boolean> {
    const name = (found.midi ?? found.audio)?.name ?? 'a device';
    const added = change(`Adding ${name} to the library…`, () => {
      const file = devicePage(found, now());
      return { say: `Added ${file.path.slice(0, -3)}.`, write: [file] };
    });
    // a device added is one that connected: read as it would have been (its page's own say-so on it to come)
    return added.then((ok) => {
      const page = ok && found.midi ? this.pageFor(found.midi) : undefined;
      if (page && this.readsOnConnect(page) && driverFor(page)?.read && !this.#arrivals.includes(page.name)) {
        this.#arrivals.push(page.name);
        void this.#readArrivals();
      }
      return ok;
    });
  }

  /** Reads a device and saves what it held as a snapshot, keeping in the library what it held that the library lacks. */
  sync(page: DevicePage): Promise<boolean> {
    return session.task(`Reading ${page.title}…`, async () => {
      const { said, problems } = await this.#read(page, {});
      session.problems = problems;
      return said;
    });
  }

  /**
   * Reads a sampler's library (the EP-133's `/sounds`) into a snapshot: every slot by its name, and with `download` each
   * slot's audio as a WAV recording, except what the library kept unchanged from the last snapshot or holds by hash.
   * With `only`, those slots alone are named and pulled, every other placed as the last snapshot had it (decision 047).
   * Its progress is `pull`; `cancelPull()` stops it between requests, and what was read until then is saved.
   */
  pullSamples(page: DevicePage, options: { readonly download: boolean; readonly only?: readonly string[] }): Promise<boolean> {
    if (this.pull) return Promise.resolve(false);
    const stop = { aborted: false };
    this.#stop = stop;
    this.pull = { device: page.name, download: options.download, progress: null };
    return session
      .task(
        options.only ? `Pulling ${options.only.join(', ')} from ${page.title}…` : options.download ? `Pulling ${page.title}'s samples…` : `Listing ${page.title}'s samples…`,
        async () => {
          const { said, problems } = await this.#read(page, {
            samples: true,
            download: options.download,
            kept: keptFrom(this.lastSnapshot(page), session.library?.pages.values() ?? []),
            ...(options.only ? { only: options.only, placed: this.holdingOf(page)?.placements ?? [] } : {}),
            signal: stop,
            onProgress: (progress) => {
              this.pull = { device: page.name, download: options.download, progress };
              session.progress = `${page.title}: ${progress.phase} ${progress.done} of ${progress.total}${progress.current ? `, ${progress.current}` : ''}…`;
            },
          });
          session.problems = problems;
          return said;
        },
      )
      .finally(() => {
        this.pull = null;
        this.#stop = null;
      });
  }

  /**
   * What the messages sent to a device do there (decision 073): its driver's classes on the channels set, then the
   * controls the person learned on its page, each of the impact they gave it.
   */
  classesOf(page: DevicePage): ImpactClass[] {
    const driver = driverFor(page);
    return [...(driver ? impactClassesOf(driver, channelsSet(page)) : []), ...learnedClasses(learnedControls(page.meta, channelsSet(page)))];
  }

  /** A message's impact on a device, and on those it goes through to reach it (decision 213), with the classes that say so. */
  impactOf(page: DevicePage, data: readonly number[]): { readonly impact: Impact; readonly classes: readonly ImpactClass[] } {
    // (what goes through others is heard by them too: the greatest impact of any)
    const past = this.reach(page, 'to')?.past ?? [];
    const each = [page, ...this.pages().filter((p) => past.includes(p.name))].map((p) => messageImpact(data, this.classesOf(p)));
    return each.length === 1 ? each[0]! : { impact: mostOf(each.map((e) => e.impact)), classes: each.flatMap((e) => e.classes) };
  }

  /**
   * Whether messages may go to a device as `by`'s (decision 073), judged by their greatest impact: at once, once the
   * person says yes to a question saying what they do (`context` first), or not at all, said. Then `play` them with
   * `asked` true.
   */
  async allows(page: DevicePage, messages: readonly (readonly number[])[], by: Actor = 'person', context = ''): Promise<boolean> {
    const judged = messages.map((m) => this.impactOf(page, m));
    const impact = mostOf(judged.map((j) => j.impact));
    const verdict = verdictFor(by, impact);
    if (verdict === 'do') return true;
    const word = IMPACT_WORDS[impact].label.toLowerCase();
    if (verdict === 'never') {
      notify(`Not sent to ${page.title}: ${word} is past what Settings → Acting on devices allows ${by === 'agent' ? 'an agent' : 'you'} here.`, 'warn');
      return false;
    }
    const says = [...new Set(judged.flatMap((j) => j.classes.filter((c) => c.impact === impact).map((c) => c.says)))].join(' ') || `It ${IMPACT_WORDS[impact].says}.`;
    return dialogs.ask({
      title: `Send to ${page.title}? It is ${word}.`,
      body: `${context ? `${context} ` : ''}${says}`,
      confirm: 'Send',
      danger: impactRank(impact) >= impactRank('destructive'),
    });
  }

  /**
   * A device's port pair by its role (decision 164): a sibling's by its role (`music`), else the one its driver speaks by.
   * `played`, the one its notes are played on: its driver's playing sibling where it has one. One with no port of its own
   * has those of the device it is cabled to (decision 213).
   */
  portsOf(page: DevicePage, role?: string): { readonly input?: Port; readonly output?: Port } | undefined {
    const found = this.foundFor(page);
    if (!found) return this.#reachedPorts(page);
    const r = role === 'played' ? playsBy(found.driver) : role;
    if (!r) return found;
    return found.others?.find((o) => o.role === r);
  }

  /** The ports a device is reached by through a cable: those of the device that has one, the ones its own notes are played on. */
  #reachedPorts(page: DevicePage): { readonly input?: Port; readonly output?: Port } | undefined {
    const port = (way: 'to' | 'from') => {
      const by = this.reach(page, way)?.by;
      const carrier = by === undefined ? undefined : this.pages().find((p) => p.name === by);
      return carrier && this.foundFor(carrier) ? this.portsOf(carrier, 'played')?.[way === 'to' ? 'output' : 'input'] : undefined;
    };
    const [output, input] = [port('to'), port('from')];
    return output || input ? { ...(input ? { input } : {}), ...(output ? { output } : {}) } : undefined;
  }

  /**
   * A message sent to a device's output (decisions 020 and 073): a note, a control change or a program change, as
   * `isLive` holds, so nothing sends SysEx through here; and only as far as the actor's allowance goes, an impact that
   * must be asked about sent only once `asked` says the person said yes. `at` sends it then, on `performance.now()`'s
   * clock (a sequence's step, decision 063). `port` names a sibling's port by its role, or `played`; where none is
   * named, a note, its pressure and bend go to the port its notes are played on (decision 164). Returns whether it went out.
   */
  play(page: DevicePage, data: readonly number[], at?: number, by: Actor = 'person', asked = false, port?: string): boolean {
    const pair = this.portsOf(page, port ?? (isPlayed(data) ? 'played' : undefined));
    const output = pair?.output && this.midi?.output(pair.output.id);
    if (!output || !isLive(data)) return false;
    const reach = this.reach(page, 'to');
    if (reach && !getsThrough(reach, data)) return false;
    const verdict = verdictFor(by, this.impactOf(page, data).impact);
    if (verdict === 'never' || (verdict === 'ask' && !asked)) return false;
    output.send([...data], at);
    return true;
  }

  /**
   * What a device's input sends, handed to `take` as it arrives, while the device is plugged in: a remote control follows
   * the device with it (its knobs turned, its pads pressed). On its main port, or a sibling's by role, or `played`
   * (decision 164). A function that stops; nothing is heard without an input.
   */
  listen(page: DevicePage, take: (data: Uint8Array) => void, port?: string): () => void {
    // this computer's surface is its input (decision 182): heard as a device's is, MIDI connected or not
    if (driverFor(page)?.host) {
      this.#surface.add(take);
      return () => void this.#surface.delete(take);
    }
    const input = this.portsOf(page, port)?.input;
    return input && this.midi ? this.midi.listen(input.id, take) : () => {};
  }

  /**
   * What a device holds now, as its remote control reads it (decision 021): the messages that would set the controls
   * showing it, for a panel to take in. A string says why nothing was read.
   */
  async recall(page: DevicePage, control: RemoteControl, channels: Readonly<Record<string, number>>): Promise<{ messages: number[][]; problems: readonly string[] } | string> {
    if (!control.recall) return 'its remote control reads nothing back';
    return this.withLink(page, (link) => control.recall!(link, channels));
  }

  /** A link over the ports a found device's driver sends its requests to (decision 227); a string says why there is none. */
  #linkTo(found: Found): ReturnType<Midi['linkTo']> {
    const to = foundToRead(found);
    return typeof to === 'string' ? to : this.midi!.linkTo(to);
  }

  /**
   * A link to a plugged-in device for the time `run` takes (a driver's documented request and its reply, or a write a
   * decision allows: decision 004), closed after. A string says why there is none.
   */
  async withLink<T>(page: DevicePage, run: (link: Link) => Promise<T>): Promise<T | string> {
    const found = this.foundFor(page);
    if (!this.midi || !found) return `${page.title} is not plugged in`;
    const link = this.#linkTo(found);
    if (typeof link === 'string') return link;
    try {
      return await run(link);
    } finally {
      link.close();
    }
  }

  /** The slot sounding on a device's own speaker, by device, until it is stopped or another plays. */
  sounding = $state<Readonly<Record<string, string>>>({});

  /**
   * A slot played on a sampler's own speaker (decision 047), by its driver's `audition`, a read that writes nothing; what
   * was sounding there stopped first. Says why not, in words, or nothing.
   */
  async audition(page: DevicePage, slot: string, by: Actor = 'person'): Promise<string | null> {
    const store = driverFor(page)?.samples;
    if (!store?.audition) return `${page.title} can't play a slot on its own speaker`;
    // a slot played is a trigger (decision 073): heard, nothing changed; an allowance may still hold it back
    if (verdictFor(by, 'trigger') === 'never') return `playing a slot is a trigger, past what ${by === 'agent' ? 'an agent' : 'you'} may do here (Settings → Acting on devices)`;
    if (this.reading || this.pull) return `${page.title} is busy being read`;
    const was = this.sounding[page.name];
    const got = await this.withLink(page, async (link) => {
      if (was && store.silence) await store.silence(link, was);
      return store.audition!(link, slot);
    });
    const problem = typeof got === 'string' ? got : null;
    const { [page.name]: _, ...rest } = this.sounding;
    this.sounding = problem ? rest : { ...rest, [page.name]: slot };
    if (!problem) this.#begin(page, slot);
    return problem;
  }

  /** A slot sounding made the app's one playback (decision 067): stopped from the transport, ended when it is silenced. */
  #begin(page: DevicePage, slot: string): void {
    let end: () => void = () => {};
    const ended = new Promise<void>((r) => (end = r));
    const t0 = performance.now();
    this.#ends.set(page.name, end);
    // (a handle replaced by a later slot on the same device only ends; the later one sounds on)
    const still = () => this.#ends.get(page.name) === end && this.sounding[page.name] === slot;
    playback.begin(
      { key: `slot:${page.name}:${slot}`, title: `Slot ${slot}`, through: `${page.title}’s speaker`, page: page.name, kind: 'slot', seconds: 0 },
      { seconds: 0, ended, at: () => (performance.now() - t0) / 1000, stop: () => (still() ? void this.silence(page) : end()) },
    );
  }
  #ends = new Map<string, () => void>();

  /** What `audition` started on a device, stopped. */
  async silence(page: DevicePage): Promise<void> {
    const slot = this.sounding[page.name];
    const store = driverFor(page)?.samples;
    const { [page.name]: _, ...rest } = this.sounding;
    this.sounding = rest;
    this.#ends.get(page.name)?.();
    this.#ends.delete(page.name);
    if (slot && store?.silence) await this.withLink(page, (link) => store.silence!(link, slot));
  }

  /** Stops the pull under way after the request in flight. */
  cancelPull(): void {
    if (this.#stop) this.#stop.aborted = true;
  }

  /**
   * The parameters' values a device's state knows now, set by `states` (decision 074): kept in a snapshot beside what it
   * holds. Assumed values are left out: a snapshot keeps what was known.
   */
  knownOf: (page: DevicePage) => Readonly<Record<string, number>> = () => ({});

  /** What a read says its parameters are (decision 227), taken into its state by `states`. */
  readAs: (page: DevicePage, values: Readonly<Record<string, number>>) => void = () => {};

  /**
   * A device's state kept as a span of its history (decision 087): what it held that the library lacks kept beside it,
   * after a read and before a write of what the write overwrites (decision 004). Where it holds what its last snapshot
   * held, that snapshot's `until` moves to now and nothing else is written; otherwise a new snapshot begins. With `part`,
   * the state is of some slots alone (a synth's patch before it is replaced): the others and the facts are the last
   * snapshot's. Snapshots are the app's own record, outside the history of changes the person undoes.
   */
  async keep(
    page: DevicePage,
    state: DeviceState,
    at = now(),
    options: { readonly part?: boolean; readonly whole?: (slot: string) => boolean } = {},
  ): Promise<{ readonly files: readonly { path: string }[]; readonly name: string; readonly changes: readonly HeldChange[] | null; readonly since?: string }> {
    const last = this.lastSnapshot(page);
    const was = last ? holdsOf(last) : undefined;
    const whole: DeviceState =
      options.part && was
        ? {
            ...state,
            facts: state.facts.length ? state.facts : Object.entries(was.facts).map(([label, value]) => ({ label, value })),
            placements: [...was.placements.filter((p) => !options.whole?.(p.slot) && !state.placements.some((q) => q.slot === p.slot)), ...state.placements],
          }
        : state;
    const parameters = { ...(options.part && was ? was.parameters : {}), ...this.knownOf(page) };
    const known = new Set(session.pages.flatMap((p) => (isItem(p) && p.hash ? [p.hash] : [])));
    const snap = await snapshotFiles(page, whole, { taken: at, sha256, known, keep: true, parameters });
    if (last && was && !state.problems.length && holdsTheSame(was, snap.held)) {
      const moved = withKey(await session.textOf(last.name), 'until', at);
      if ('text' in moved) {
        await session.write([{ path: `${last.name}.md`, data: moved.text }]);
        return { files: [], name: last.name, changes: [], since: last.taken };
      }
    }
    await session.write(snap.files);
    return { ...snap, changes: was ? changesBetween(was, snap.held) : null };
  }

  /** Reads a device into a snapshot: what it says of the read, and the read's problems. */
  async #read(page: DevicePage, options: ReadOptions): Promise<{ readonly said: string; readonly problems: readonly string[] }> {
    const found = this.foundFor(page);
    const driver = driverFor(page);
    if (!this.midi || !found || !driver?.read) throw new Error(`${page.title} is not plugged in, or its driver reads nothing yet.`);
    const link = this.#linkTo(found);
    if (typeof link === 'string') throw new Error(link);
    this.reading = page.name;
    let state: DeviceState;
    try {
      state = await driver.read(link, {
        channels: channelsSet(page),
        keptManifest: keptManifest(page.driver, fnv1a),
        fetchText,
        placed: this.lastSnapshot(page)?.placements ?? [],
        ...options,
      });
    } finally {
      link.close();
      this.reading = null;
    }
    const at = now();
    this.live = { ...this.live, [page.name]: { state, at } };
    if (state.values) this.readAs(page, state.values);
    const snap = await this.keep(page, state, at);
    // the release it said it runs kept on its page, as last read (decision 077)
    if (state.firmware && state.firmware !== page.firmware) await setFirmware(page, state.firmware, `${page.title} runs ${state.firmware}, as read.`);
    // the controls it runs, where its driver keeps others: its driver learned from the manifest it brought (decision 172)
    if (learnFrom(page.driver, state)) this.learned++;
    // a device the generic driver read is its own driver's where its identity says so (decision 126): its page handed over
    const own = driver.generic && state.identity ? driverByIdentity(state.identity) : undefined;
    if (own) await setDriver(page, own.id, `${page.title} answered as ${driverWords(own)}: its page is that driver's now.`);
    const kept = Math.max(0, snap.files.filter((f) => f.path.endsWith('.md')).length - 1);
    const slots = state.placements.length;
    const items = kept ? `, and kept ${kept} new item${kept === 1 ? '' : 's'}` : '';
    const said = snap.since
      ? `Read ${page.title}: unchanged since ${snap.since.slice(0, 16).replace('T', ' ')}.`
      : snap.changes
        ? `Read ${page.title}: ${snap.changes.length} change${snap.changes.length === 1 ? '' : 's'} since it was last read${items}.`
        : `Read ${page.title}: its history begins${slots ? ` with ${slots} slot${slots === 1 ? '' : 's'}` : ''}${items}.`;
    return { said, problems: state.problems };
  }
}

// the drivers learned on an earlier visit (decision 172), before any page asks for one
learnKept();

/** A document a read may look up where its maker publishes it (decision 172): fetched as this app fetches releases. */
async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { mode: 'cors', cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url}: ${res.status} ${res.statusText}`);
  return res.text();
}

export const devices = new Devices();
