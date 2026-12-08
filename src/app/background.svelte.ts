// Background recording (decision 088, cell-universe#116): one or more inputs recorded at once for as long as it runs,
// whatever the app shows, started and stopped from the audio tab and shown on the bar's audio icon. Each input's tracks
// are its driver's where its maker documents them (a LiveTrak's channels), else one channel a mono track and two a
// stereo one; each track a file in OPFS while it runs, then a recording page, the tracks of more than one a multitrack
// bundle with a mix (decision 084), the whole one change with one Undo. A reload stops it; what it wrote is kept on
// disk and offered again. Before it runs, the inputs ticked can be previewed (decision 108): opened and listened to,
// each channel's lane, scope and meter live, nothing written.

import { audioName, linkTo, multitrackPage, peaksOfWav, RECORD_BOUNDS, roomSeconds, samplePages, slug, tracksOf, type LibraryFile, type WavFormat } from '../core';
import { sha256 } from '../web/codec';
import { keepPeaks } from '../web/peaks';
import { BACKGROUND_DIR, leftBackground, previewInputs, roomLeft, startBackground, type Background, type BackgroundFile, type Previewing } from '../web/recorder/background';
import { dropTake, readTake } from '../web/recorder/capture';
import { change } from './changes.svelte';
import { devices } from './devices.svelte';
import { route } from './route.svelte';
import { now, session } from './session.svelte';

/** An input offered: the system's default (`id` empty) or an interface's, with the device it is where it was added. */
export interface BackgroundChoice {
  readonly id: string;
  readonly label: string;
  readonly device?: string;
}

const CHOSEN = 'cell-universe:background-inputs';
const readChosen = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(CHOSEN) ?? '[""]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [''];
  } catch {
    return [''];
  }
};

/** A recording's title: its start in the person's words. */
export const recordingTitle = (at: string) => `Recording ${at.replace('T', ' ').replace(/:\d\d(\.\d+)?Z$/, '')}`;

/** A clock's reading, h:mm:ss. */
/** The lanes' history, entries a second. */
export const HISTORY_RATE = 10;

export const clock = (s: number) => {
  const t = Math.max(0, Math.floor(s));
  return `${Math.floor(t / 3600)}:${String(Math.floor((t / 60) % 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

class BackgroundRecorder {
  /** The inputs ticked, by id: kept in this browser. */
  chosen = $state<string[]>(readChosen());
  format = $state<WavFormat>('pcm24');
  running = $state<Background | null>(null);
  /** The inputs ticked, opened to be seen before recording: nothing written. */
  previewing = $state.raw<Previewing | null>(null);
  #previewTimer: ReturnType<typeof setInterval> | undefined;
  starting = $state(false);
  /** Seconds recorded, by the first input's frames. */
  seconds = $state(0);
  /** The loudest sample of each channel of each input since the meters last fell, 0 to 1. */
  levels = $state<number[][]>([]);
  /** Each input's channels' peaks over the last minute, ten a second, and the next to be written (decision 093). */
  history = $state.raw<{ rings: Float32Array[][]; ends: number[] }>({ rings: [], ends: [] });
  /** Seconds the room left holds, where the browser says. */
  room = $state<number | undefined>(undefined);
  /** What it said last: why it stopped, or what went wrong. */
  said = $state('');
  /** Files a closed tab left, waiting to be kept or dropped. */
  left = $state<{ path: string; size: number }[]>([]);
  #title = '';
  #timer: ReturnType<typeof setInterval> | undefined;

  /** The inputs offered: the default, and each interface with an input. */
  get choices(): BackgroundChoice[] {
    const list: BackgroundChoice[] = [{ id: '', label: "The system's default input" }];
    for (const a of devices.audio)
      if (a.input) {
        const page = devices.pageForAudio(a);
        list.push({ id: a.input.id, label: page?.title ?? a.name, ...(page ? { device: page.name } : {}) });
      }
    return list;
  }

  toggle(id: string): void {
    this.chosen = this.chosen.includes(id) ? this.chosen.filter((x) => x !== id) : [...this.chosen, id].slice(-RECORD_BOUNDS.inputs);
    try {
      localStorage.setItem(CHOSEN, JSON.stringify(this.chosen));
    } catch {
      // a private window: the choice lasts this visit
    }
    // a preview follows the inputs ticked
    if (this.previewing) void this.preview(false).then(() => this.preview(true));
  }

  /** The driver's tracks for an input's channels, where it says them. */
  #tracksFor(id: string) {
    const found = devices.audio.find((a) => a.input?.id === id);
    return (channels: number) => found?.driver.recordTracks?.(channels) ?? tracksOf(channels);
  }

  async start(): Promise<void> {
    if (this.running || this.starting) return;
    const ids = this.chosen.filter((id) => id === '' || devices.audio.some((a) => a.input?.id === id));
    if (!ids.length) return void (this.said = 'Choose an input first.');
    this.#endPreview(); // the inputs are opened again to be recorded
    this.starting = true;
    this.said = '';
    const at = now();
    this.#title = recordingTitle(at);
    try {
      const rec = await startBackground({
        inputs: ids.map((id) => ({ ...(id ? { deviceId: id } : {}), tracks: this.#tracksFor(id) })),
        format: this.format,
        channels: RECORD_BOUNDS.channels,
        prefix: at.replace(/[:.]/g, '-'),
        onlevel: (k, frames, peaks) => {
          const rate = this.running?.inputs[k]?.rate ?? 48000;
          if (k === 0) this.seconds = frames / rate;
          this.#level(k, frames / rate, peaks);
        },
        onend: (why, message) => {
          this.said = why === 'length' ? 'It reached its longest and stopped; its tracks are kept.' : `It stopped: ${message ?? 'an error'}. Its tracks are kept.`;
          void this.stop();
        },
      });
      this.running = rec;
      this.levels = rec.inputs.map((i) => Array.from({ length: i.channels }, () => 0));
      this.history = { rings: rec.inputs.map((i) => Array.from({ length: i.channels }, () => new Float32Array(60 * HISTORY_RATE))), ends: rec.inputs.map(() => 0) };
      this.seconds = 0;
      void this.#measureRoom();
      this.#timer = setInterval(() => void this.#measureRoom(), 5000);
    } catch (e) {
      this.said = e instanceof Error ? e.message : String(e);
    } finally {
      this.starting = false;
    }
  }

  /** An input's peaks at a moment (s from its start): its meters, and its lanes' history by tenths of a second. */
  #level(k: number, seconds: number, peaks: ArrayLike<number>): void {
    const was = this.levels[k] ?? [];
    // the meters fall by 20 dB a second at 30 frames a second, and jump to a louder peak at once
    this.levels[k] = Array.from(peaks, (p, c) => Math.max(p, (was[c] ?? 0) * 0.86));
    // the lanes' history: the loudest of each tenth of a second, the bins skipped silent
    const bin = Math.floor(seconds * HISTORY_RATE);
    const h = this.history;
    const rings = h.rings[k];
    if (!rings) return;
    const end = h.ends[k] ?? 0;
    for (let c = 0; c < rings.length; c++) {
      const ring = rings[c]!;
      for (let b = Math.max(end, bin - ring.length + 1); b < bin; b++) ring[b % ring.length] = 0;
      const slot = bin % ring.length;
      ring[slot] = bin >= end ? (peaks[c] ?? 0) : Math.max(ring[slot]!, peaks[c] ?? 0);
    }
    const ends = [...h.ends];
    ends[k] = Math.max(end, bin + 1);
    this.history = { rings: h.rings, ends };
  }

  /** The inputs ticked previewed, or let go: their lanes, scopes and meters live, nothing written (decision 108). */
  async preview(on = !this.previewing): Promise<void> {
    if (!on || this.running) return this.#endPreview();
    if (this.previewing || this.starting) return;
    const ids = this.chosen.filter((id) => id === '' || devices.audio.some((a) => a.input?.id === id));
    if (!ids.length) return void (this.said = 'Choose an input first.');
    this.said = '';
    this.starting = true;
    try {
      const p = await previewInputs({ inputs: ids.map((id) => (id ? { deviceId: id } : {})), channels: RECORD_BOUNDS.channels });
      if (this.running) return p.close();
      this.previewing = p;
      this.levels = p.inputs.map((i) => Array.from({ length: i.channels }, () => 0));
      this.history = { rings: p.inputs.map((i) => Array.from({ length: i.channels }, () => new Float32Array(60 * HISTORY_RATE))), ends: p.inputs.map(() => 0) };
      const t0 = performance.now();
      const buf = new Float32Array(4096);
      // each channel's loudest of its newest 4096 samples, ten times a second, as the worker's levels come while recording
      this.#previewTimer = setInterval(() => {
        const s = (performance.now() - t0) / 1000;
        p.inputs.forEach((input, k) => {
          const peaks = new Float32Array(input.channels);
          for (let c = 0; c < input.channels; c++) {
            input.tap.read(buf, c);
            let top = 0;
            for (let i = 0; i < buf.length; i++) top = Math.max(top, Math.abs(buf[i]!));
            peaks[c] = top;
          }
          this.#level(k, s, peaks);
        });
      }, 1000 / HISTORY_RATE);
    } catch (e) {
      this.said = e instanceof Error ? e.message : String(e);
    } finally {
      this.starting = false;
    }
  }

  #endPreview(): void {
    clearInterval(this.#previewTimer);
    this.previewing?.close();
    this.previewing = null;
  }

  async #measureRoom(): Promise<void> {
    const rec = this.running;
    if (!rec) return;
    const free = await roomLeft();
    const channels = rec.inputs.reduce((n, i) => n + i.channels, 0);
    this.room = free === undefined ? undefined : roomSeconds(free, rec.inputs[0]?.rate ?? 48000, channels, this.format === 'float32' ? 32 : 24);
  }

  /** Stopped, and its tracks kept in the library. */
  async stop(): Promise<void> {
    const rec = this.running;
    if (!rec) return;
    this.running = null;
    clearInterval(this.#timer);
    const files = await rec.stop();
    const groups = files.map((fs, k) => ({ label: rec.inputs[k]!.label, device: this.#device(rec.inputs[k]!.label), files: fs }));
    await this.#keep(this.#title, groups);
  }

  /** The device page an input is, by its label (decision 046), where it was added. */
  #device(label: string): string | undefined {
    const found = devices.audio.find((a) => a.input?.label === label || (!!a.input && a.name === audioName(label)));
    return found ? devices.pageForAudio(found)?.name : undefined;
  }

  /** Each file a recording page, those of more than one track a multitrack bundle; one change, the files then let go. */
  #keep(title: string, groups: readonly { label: string; device?: string | undefined; files: readonly Pick<BackgroundFile, 'path' | 'track'>[] }[]): Promise<boolean> {
    const all = groups.flatMap((g) => g.files);
    if (!all.length) return Promise.resolve(false);
    let after = () => {};
    return change('Keeping the recording…', async () => {
      const home = `recordings/${slug(title, 'recording')}`;
      const write: LibraryFile[] = [];
      const names: string[] = [];
      const kept: { hash: string; bytes: Uint8Array }[] = [];
      const taken = (n: string) => session.taken(n) || write.some((f) => f.path === `${n}.md`);
      const many = groups.length > 1;
      for (const g of groups)
        for (const f of g.files) {
          const bytes = await readTake(f.path);
          const name = many ? `${g.label} ${f.track}` : f.track;
          const got = await samplePages(
            { name: `${name}.wav`, bytes },
            {
              dir: home,
              sha256,
              added: now(),
              title: all.length === 1 ? title : `${title} ${name}`,
              tags: ['recorded', ...(all.length > 1 ? ['track'] : [])],
              source: g.device ? linkTo(g.device) : `input: ${g.label}`,
              note: g.device ? `Recorded in the background from [[${g.device}]].` : `Recorded in the background from ${g.label}.`,
              taken,
            },
          );
          if ('problem' in got) throw new Error(got.problem);
          write.push(...got.files);
          names.push(got.files[1]!.path.slice(0, -3));
          kept.push({ hash: got.hash, bytes });
        }
      const bundle =
        names.length > 1 ? multitrackPage(title, home, names, undefined, { taken, added: now(), tags: ['multitrack', 'recorded'], source: 'a background recording' }) : undefined;
      if (bundle) write.push(bundle);
      after = () => {
        for (const k of kept) {
          const peaks = peaksOfWav(k.bytes);
          if (!('problem' in peaks)) void keepPeaks(session.store!, k.hash, peaks); // decision 030
        }
        for (const f of all) void dropTake(f.path);
        this.left = this.left.filter((l) => !all.some((f) => f.path === l.path));
        route.go(bundle ? 'bundles' : 'recordings', (bundle?.path ?? `${names[0]!}.md`).slice(0, -3));
      };
      const tracks = names.length === 1 ? 'one track' : `${names.length} tracks`;
      return { say: `${title} kept: ${tracks}${bundle ? ', and a mix of them' : ''}.`, write };
    }).then((ok) => (ok && after(), ok));
  }

  /** What a closed tab left, looked for once the library is open. */
  async look(): Promise<void> {
    this.left = this.running ? [] : await leftBackground();
  }

  /** What a closed tab left, kept as one recording: its files grouped by the session that wrote them. */
  async keepLeft(): Promise<void> {
    const bySession = new Map<string, { path: string; track: string }[]>();
    for (const l of this.left) {
      const name = l.path.slice(BACKGROUND_DIR.length + 1, -4);
      // `<start>_<input>_<track's number>_<track's name>`, as the worker names them
      const m = /^([^_]+)_(\d+)_(\d+)_(.+)$/.exec(name);
      const key = m ? m[1]! : name;
      const track = m ? (m[2] === '1' ? m[4]! : `${m[2]} ${m[4]!}`).replace(/-/g, ' ') : name;
      bySession.set(key, [...(bySession.get(key) ?? []), { path: l.path, track }]);
    }
    for (const [key, files] of bySession) await this.#keep(`Recording found again ${key.slice(0, 16).replace('T', ' ')}`, [{ label: 'a closed tab', files }]);
    await this.look();
  }

  async dropLeft(): Promise<void> {
    for (const l of this.left) await dropTake(l.path);
    this.left = [];
  }
}

export const background = new BackgroundRecorder();
