// A soundcheck in the app (decision 097): a device's voice played note by note and listened to where the setup says it is
// heard (the track of the interface's input its route enters, or the device's own USB audio), each note measured against
// the targets kept in Settings, the run summed up in words; the notes then kept, if the person wants them, as recordings
// and a crate of them (a sampled instrument's raw material). Nothing is written to a device: notes only (decision 020),
// through the voice's guarded sender, so the impacts' allowance asks first (decision 073).
import {
  BEFORE_MS,
  isHost,
  hostWords,
  driverFor,
  driverOf,
  encodeWavFloat32,
  findingsOf,
  hzOf,
  jackOfPath,
  LATENCY_MS,
  silenceOf,
  listenPath,
  measureNote,
  monoOf,
  newCrate,
  noteMs,
  noteName,
  noteWord,
  peaksOfWav,
  planProblem,
  samplePages,
  slug,
  summaryOf,
  targetsOf,
  tracksOf,
  trackOfJack,
  type AudioPort,
  type DevicePage,
  type Finding,
  type LibraryFile,
  type NoteMeasure,
  type NotePlan,
  type RunSummary,
  type SetupPage,
  type TrackSpec,
  type Wire,
} from '../core';
import { sha256 } from '../web/codec';
import { keepPeaks } from '../web/peaks';
import { openListening } from '../web/recorder/listening';
import { change } from './changes.svelte';
import { deviceTargets } from './device-targets';
import { devices } from './devices.svelte';
import { hold } from './player';
import { pictures } from './pictures.svelte';
import { now, session } from './session.svelte';
import { settings } from './settings.svelte';
import { setups, type SetupShape } from './setups.svelte';
import type { AuditionTarget } from './targets.svelte';

/** Where a voice is heard: an interface's input, the jack of it the route enters, and how that was found, in words. */
export interface Hearing {
  readonly device: DevicePage;
  readonly input: AudioPort;
  readonly jack?: string;
  readonly says: string;
}

/** A note played and what was heard of it. */
export interface NoteResult {
  readonly key: number;
  readonly measure: NoteMeasure;
  readonly findings: readonly Finding[];
  /** The track's channels from note-on through the ring, kept until the run is left. */
  readonly audio: readonly Float32Array[];
  readonly rate: number;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The voices a soundcheck plays: every online device's, but one that only passes notes on. */
export const voices = (): AuditionTarget[] => deviceTargets().filter((t) => t.role !== 'passed' && !t.shares);

/** A driver's tracks for some count of channels it names, the most named: what a person may choose before the input is open. */
export function namedTracks(driver: DevicePage['driver']): readonly TrackSpec[] {
  const d = driverOf(driver);
  for (let n = 32; n >= 1; n--) {
    const t = d?.recordTracks?.(n);
    if (t) return t;
  }
  return [];
}

class Soundcheck {
  running = $state(false);
  /** The note being played and how far along the run is. */
  at = $state<{ readonly key: number; readonly n: number; readonly of: number } | null>(null);
  results = $state.raw<readonly NoteResult[]>([]);
  summary = $state.raw<RunSummary | null>(null);
  /** The voice and where it was heard, for the run's results. */
  ran = $state.raw<{ readonly voice: AuditionTarget; readonly heard: string } | null>(null);
  error = $state('');
  /** The crate the run's notes were last kept as, until the next run. */
  kept = $state<string | null>(null);
  #stop = false;

  /** The targets, as Settings keeps them. */
  get targets() {
    return targetsOf((k) => settings.get(k));
  }

  /**
   * Where a voice's device is heard in a setup: on through its routes to the computer's audio input (decision 048's
   * `listenPath`), a cable first (into a mixer's channel), else its own USB audio.
   */
  hearing(voice: AuditionTarget, setup: SetupShape = setups.current()): Hearing | undefined {
    if (!voice.device) return undefined;
    const { wires, nodes } = setups.graph(setup);
    const from = wires.filter((w) => w.signal === 'audio' && w.from === voice.device).sort((a, b) => (a.via === b.via ? 0 : a.via === 'cable' ? -1 : 1));
    for (const w of from) {
      const path = listenPath(wires, w, nodes);
      if (!path) continue;
      const at = this.#interface(path);
      const input = at && devices.audioFor(at)?.input;
      if (!at || !input) continue;
      const jack = jackOfPath(path);
      const words = path.map((p) => (!isHost(p.to) ? setups.title(p.to) : p.port ? `${setups.title(p.port)} → ${hostWords(true)}` : hostWords(true))).join(' → ');
      return { device: at, input, ...(jack ? { jack } : {}), says: `${setups.title(voice.device)} → ${words}${jack ? `, at ${jack}` : ''}` };
    }
    return undefined;
  }

  /** The interface a path enters the computer at: the computer's own interface the last wire ends at, or the device its USB audio is. */
  #interface(path: readonly Wire[]): DevicePage | undefined {
    const last = path[path.length - 1]!;
    const name = last.port ?? last.from;
    return devices.pages().find((p) => p.name === name);
  }

  stop() {
    this.#stop = true;
  }

  /**
   * A voice played note by note and listened to on `device`'s input, the channels of `track` (all where none): each
   * note's silence before it, its note-on, its hold and its ring cut out by the input's frames and measured.
   */
  async run(o: {
    readonly voice: AuditionTarget;
    readonly plan: NotePlan;
    readonly device: DevicePage;
    readonly track?: string;
    readonly jack?: string;
    readonly setup?: SetupPage;
  }): Promise<void> {
    if (this.running) return;
    const problem = planProblem(o.plan);
    const input = devices.audioFor(o.device)?.input;
    const send = o.voice.output?.();
    this.error =
      problem ??
      (!input ? `${o.device.title}'s input is not plugged in, or not allowed yet: allow an input in Record.` : !send ? `${o.voice.group} is not plugged in on MIDI.` : '');
    if (this.error) return;
    this.running = true;
    this.#stop = false;
    this.results = [];
    this.summary = null;
    this.kept = null;
    const targets = this.targets;
    const pitched = o.voice.role === 'pitched';
    const driver = driverFor(o.device);
    let chosen: TrackSpec | undefined;
    try {
      const listening = await openListening({
        deviceId: input!.id,
        seconds: Math.ceil(noteMs(o.plan) / 1000) + 5,
        keep: (channels) => {
          const tracks = driver?.recordTracks?.(channels) ?? tracksOf(channels);
          chosen = o.track ? tracks.find((t) => t.name === o.track) : trackOfJack(o.jack, tracks);
          return chosen?.channels ?? tracks.flatMap((t) => t.channels);
        },
      });
      this.ran = { voice: o.voice, heard: `${o.device.title}${chosen ? `, ${chosen.name}` : `, all ${listening.channels} channels`}` };
      try {
        const rate = listening.rate;
        for (let i = 0; i < o.plan.keys.length && !this.#stop; i++) {
          const key = o.plan.keys[i]!;
          this.at = { key, n: i + 1, of: o.plan.keys.length };
          const from = listening.now();
          await wait(BEFORE_MS);
          const on = listening.now();
          const release = hold(key, o.plan.velocity, o.voice.output?.() ?? send!, o.voice.channel ?? 1);
          try {
            await wait(o.plan.holdMs);
          } finally {
            release();
          }
          await wait(o.plan.tailMs + LATENCY_MS);
          const span = await listening.read(from, listening.now());
          if (!span) throw new Error('The input fell behind: the run stopped.');
          const cut = Math.min(on - from, span[0]!.length);
          const quiet = silenceOf(cut, rate);
          const before = monoOf(span.map((c) => c.subarray(quiet.from, quiet.to)));
          const audio = span.map((c) => c.slice(cut));
          const measure = measureNote({ key, before, during: monoOf(audio), rate, a4: pictures.a4, pitched });
          this.results = [...this.results, { key, measure, findings: findingsOf(measure, targets), audio, rate }];
        }
      } finally {
        listening.close();
      }
      this.summary = summaryOf(
        this.results.map((r) => r.measure),
        targets,
      );
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    } finally {
      this.running = false;
      this.at = null;
    }
  }

  /** The run's notes kept as recordings, each a page of its own, and a crate of them, as one change. */
  keep(title: string) {
    const voice = this.ran?.voice;
    const kept = this.results.filter((r) => r.measure.heard);
    if (!voice || !kept.length) return Promise.resolve(false);
    let after = () => {};
    return change('Keeping the notes…', async () => {
      const write: LibraryFile[] = [];
      const names: string[] = [];
      const peaks: { hash: string; bytes: Uint8Array }[] = [];
      const taken = (n: string) => session.taken(n) || write.some((f) => f.path === `${n}.md`);
      const dir = `recordings/sampled/${slug(title, 'sampled')}`;
      for (const r of kept) {
        const bytes = encodeWavFloat32(r.audio, r.rate);
        const got = await samplePages(
          { name: `${slug(`${title} ${noteName(r.key)}`, 'note')}.wav`, bytes },
          {
            dir,
            sha256,
            added: now(),
            title: `${title} ${noteName(r.key)}`,
            tags: ['sampled', `note/${noteWord(hzOf(r.key, pictures.a4))}`],
            note: `${voice.group}'s ${voice.label}, note ${r.key} (${noteName(r.key)}), played and heard on ${this.ran!.heard}.`,
            taken,
          },
        );
        if ('problem' in got) throw new Error(got.problem);
        write.push(...got.files);
        names.push(got.files.find((f) => f.path.endsWith('.md'))!.path.slice(0, -3));
        peaks.push({ hash: got.hash, bytes });
      }
      const crate = newCrate(title, names, taken, now());
      write.push(crate);
      after = () => {
        for (const p of peaks) {
          const k = peaksOfWav(p.bytes);
          if (!('problem' in k)) void keepPeaks(session.store!, p.hash, k); // decision 030
        }
      };
      return { say: `Kept ${names.length} note${names.length === 1 ? '' : 's'} of ${voice.label} as recordings, and the crate ${title}.`, write };
    }).then((ok) => {
      if (ok) {
        after();
        this.kept = title;
      }
      return ok;
    });
  }
}

export const soundcheck = new Soundcheck();
