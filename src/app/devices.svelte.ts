// The devices as the app sees them: MIDI asked for once, the ports watched, each found device matched to its page in
// the library (online), and what each was read holding, this session (current) or last saved (the latest snapshot).
import {
  audioName,
  devicePage,
  discover,
  discoverAudio,
  DRIVERS,
  driverOf,
  isItem,
  isLive,
  isSnapshot,
  keptFrom,
  pageOf,
  pageOfAudio,
  snapshotFiles,
  type AudioFound,
  type AudioPort,
  type BundlePage,
  type DevicePage,
  type DeviceState,
  type Found,
  type Link,
  type Placement,
  type Progress,
  type RemoteControl,
  type ReadOptions,
} from '../core';
import { sha256 } from '../web/codec';
import { connectMidi, midiGranted, type Midi } from '../web/midi';
import { now, session } from './session.svelte';
import { change } from './changes.svelte';
import { playback } from './playback.svelte';

/** What a device holds, as its driver read it: the facts it says of itself and its slots, when, and whether it is kept. */
export interface Holding {
  readonly facts: readonly (readonly [string, string])[];
  readonly placements: readonly Placement[];
  readonly at: string;
  readonly saved: boolean;
}

class Devices {
  midi = $state.raw<Midi | null>(null);
  error = $state('');
  found = $state.raw<readonly Found[]>([]);
  /** Audio interfaces found among the browser's audio inputs and outputs (decision 046), named once an input is allowed. */
  audio = $state.raw<readonly AudioFound[]>([]);
  #watchingAudio = false;
  /** What each device page was read holding this session, and when. */
  live = $state.raw<Readonly<Record<string, { readonly state: DeviceState; readonly at: string }>>>({});
  reading = $state<string | null>(null);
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
  }

  scan(): void {
    this.found = this.midi ? discover(this.midi.ports()) : [];
  }

  /** Lists the audio interfaces, and from then on follows them as they come and go. */
  async scanAudio(): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    if (!this.#watchingAudio) {
      this.#watchingAudio = true;
      navigator.mediaDevices.addEventListener?.('devicechange', () => void this.scanAudio());
    }
    const ports: AudioPort[] = (await navigator.mediaDevices.enumerateDevices())
      .filter((d) => d.kind === 'audioinput' || d.kind === 'audiooutput')
      .map((d) => ({ id: d.deviceId, label: d.label, kind: d.kind === 'audioinput' ? 'input' : 'output' }));
    this.audio = discoverAudio(ports, DRIVERS);
  }

  /** The audio interface a page is, if it is plugged in. */
  audioFor(page: DevicePage): AudioFound | undefined {
    const pages = this.pages();
    return this.audio.find((a) => pageOfAudio(a, pages) === page);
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

  /** Whether a device is plugged in, on its MIDI ports or its audio ports. */
  online(page: DevicePage): boolean {
    return !!this.foundFor(page) || !!this.audioFor(page);
  }

  pages(): DevicePage[] {
    return session.pages.filter((p): p is DevicePage => p.kind === 'device');
  }

  /** The device found on the ports that a page is, if it is plugged in. */
  foundFor(page: DevicePage): Found | undefined {
    const pages = this.pages();
    return this.found.find((f) => pageOf(f, pages) === page);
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

  /** Adds a device found on MIDI ports, on audio ports, or both, as a page. */
  add(found: { readonly midi?: Found; readonly audio?: AudioFound }): Promise<boolean> {
    const name = (found.midi ?? found.audio)?.name ?? 'a device';
    return change(`Adding ${name} to the library…`, () => {
      const file = devicePage(found, now());
      return { say: `Added ${file.path.slice(0, -3)}.`, write: [file] };
    });
  }

  /** Reads a device and saves what it held as a snapshot, keeping in the library what it held that the library lacks. */
  sync(page: DevicePage): Promise<boolean> {
    return session.task(`Reading ${page.title}…`, () => this.#read(page, {}));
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
        () =>
          this.#read(page, {
            download: options.download,
            kept: keptFrom(this.lastSnapshot(page), session.library?.pages.values() ?? []),
            ...(options.only ? { only: options.only, placed: this.holdingOf(page)?.placements ?? [] } : {}),
            signal: stop,
            onProgress: (progress) => {
              this.pull = { device: page.name, download: options.download, progress };
              session.progress = `${page.title}: ${progress.phase} ${progress.done} of ${progress.total}${progress.current ? `, ${progress.current}` : ''}…`;
            },
          }),
      )
      .finally(() => {
        this.pull = null;
        this.#stop = null;
      });
  }

  /**
   * A remote's message sent to a device's output (decision 020): a note or a control change, and nothing else, so a
   * panel can never send SysEx or a program change through here. `at` sends it then, on `performance.now()`'s clock (a
   * sequence's step, decision 063). Returns whether it went out.
   */
  play(page: DevicePage, data: readonly number[], at?: number): boolean {
    const found = this.foundFor(page);
    const output = found?.output && this.midi?.output(found.output.id);
    if (!output || !isLive(data)) return false;
    output.send([...data], at);
    return true;
  }

  /**
   * What a device's input sends, handed to `take` as it arrives, while the device is plugged in: a remote control follows
   * the device with it (its knobs turned, its pads pressed). A function that stops; nothing is heard without an input.
   */
  listen(page: DevicePage, take: (data: Uint8Array) => void): () => void {
    const found = this.foundFor(page);
    return found?.input && this.midi ? this.midi.listen(found.input.id, take) : () => {};
  }

  /**
   * What a device holds now, as its remote control reads it (decision 021): the messages that would set the controls
   * showing it, for a panel to take in. A string says why nothing was read.
   */
  async recall(page: DevicePage, control: RemoteControl, channels: Readonly<Record<string, number>>): Promise<{ messages: number[][]; problems: readonly string[] } | string> {
    if (!control.recall) return 'its remote control reads nothing back';
    return this.withLink(page, (link) => control.recall!(link, channels));
  }

  /**
   * A link to a plugged-in device for the time `run` takes (a driver's documented request and its reply, or a write a
   * decision allows: decision 004), closed after. A string says why there is none.
   */
  async withLink<T>(page: DevicePage, run: (link: Link) => Promise<T>): Promise<T | string> {
    const found = this.foundFor(page);
    if (!this.midi || !found) return `${page.title} is not plugged in`;
    const link = this.midi.linkTo(found);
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
  async audition(page: DevicePage, slot: string): Promise<string | null> {
    const store = driverOf(page.driver)?.samples;
    if (!store?.audition) return `${page.title} can't play a slot on its own speaker`;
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
    const store = driverOf(page.driver)?.samples;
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
   * A device's state saved as a snapshot, what it held that the library lacks kept beside it: after a read, and before a
   * write of what the write overwrites (decision 004).
   */
  async keep(page: DevicePage, state: DeviceState, at = now()): Promise<{ readonly files: readonly { path: string }[]; readonly name: string }> {
    const known = new Set(session.pages.flatMap((p) => (isItem(p) && p.hash ? [p.hash] : [])));
    const snap = await snapshotFiles(page, state, { taken: at, sha256, known, keep: true });
    await session.write(snap.files);
    return snap;
  }

  async #read(page: DevicePage, options: ReadOptions): Promise<void> {
    const found = this.foundFor(page);
    const driver = driverOf(page.driver);
    if (!this.midi || !found || !driver?.read) throw new Error(`${page.title} is not plugged in, or its driver reads nothing yet.`);
    const link = this.midi.linkTo(found);
    if (typeof link === 'string') throw new Error(link);
    this.reading = page.name;
    let state: DeviceState;
    try {
      state = await driver.read(link, options);
    } finally {
      link.close();
      this.reading = null;
    }
    const at = now();
    this.live = { ...this.live, [page.name]: { state, at } };
    const snap = await this.keep(page, state, at);
    const kept = snap.files.filter((f) => f.path.endsWith('.md')).length - 1;
    const slots = state.placements.length;
    session.said = `Read ${page.title}: saved ${snap.name}${slots ? ` (${slots} slot${slots === 1 ? '' : 's'})` : ''}${kept ? `, and kept ${kept} new item${kept === 1 ? '' : 's'}` : ''}.`;
    session.problems = state.problems;
  }
}

export const devices = new Devices();
