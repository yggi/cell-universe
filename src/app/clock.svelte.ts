// The MIDI clocks (decisions 076 and 080): each input's clock, Start, Stop and place followed by core's `ClockFollower`
// while something watches (the MIDI tab) or a device leads; and the clock the app runs on, kept in this browser: nobody
// leading until chosen, a device followed (its tempo a performance's while it leads, its Start and Stop the
// performance's), or this computer leading the devices that follow it, sent through webmidi's `ClockOut` while
// something plays in musical time, each device's offset in milliseconds this machine's. This computer's own run
// (decision 095): Start from the top, Stop where it is, Continue from there with its Song Position, its tempo moved while
// it runs and its place set while it is stopped, the one playback the bar shows.
import { ClockOut } from '@yggi/webmidi/core';
import {
  ClockFollower,
  COMPUTER,
  CLOCK_CHECK,
  clockBackWords,
  continueRun,
  driverOf,
  deviceMidiYaml,
  gridFrom,
  mostOf,
  placeAt,
  placeRun,
  PULSE_CHECK,
  pulseEdges,
  pulsesHeard,
  retempoRun,
  running,
  setupClockOf,
  startRun,
  stoppedRun,
  stopRun,
  ticksIn,
  TEMPO_RANGE,
  TICKS_PER_QUARTER,
  withKey,
  type Actor,
  type ClockState,
  type DevicePage,
  type Grid,
  type PulsesHeard,
  type Run,
  type SetupClock,
} from '../core';
import type { Tapped } from '../web/local/midi';
import { openListening } from '../web/recorder/listening';
import { devices } from './devices.svelte';
import { dialogs } from './dialogs.svelte';
import { verdictFor } from './impacts.svelte';
import { keepJson, keptJson } from './kept';
import { editPage } from './pages.svelte';
import { playback } from './playback.svelte';

/** A clock heard on an input port. */
export interface HeardClock extends ClockState {
  /** Its port's label (`L6max #2` where others share its name). */
  readonly port: string;
  /** Its port's id. */
  readonly id: string;
}

/** What the app's run sends, said to the bar and the agent. */
export interface ClockRun {
  readonly bpm: number;
  /** The devices it is sent to, by page. */
  readonly to: readonly string[];
}

const SAY_MS = 250;
/** How far, in BPM, the leading device's tempo moves before what plays follows it: under its jitter as heard, 0.5. */
const TEMPO_MOVES = 0.5;
/** The own run's ticks are sent this far ahead (seconds), each `RUN_MS`. */
const AHEAD = 0.3;
const RUN_MS = 50;
/** The playback's key while the own run runs. */
export const CLOCK_KEY = 'clock';
/** The tempo the app leads at when nothing that plays says one. */
export const DEFAULT_BPM = 120;
/**
 * The clock's impact (decision 073): the clock and Song Position set a parameter (a follower's tempo and place), Start
 * and Continue toggle (its sequencer runs until Stop); Stop is always sent, as a note off is.
 */
export const CLOCK_IMPACT = mostOf(['parameter', 'toggle']);

class Clocks {
  heard = $state.raw<readonly HeardClock[]>([]);
  /** The clock the app runs on, as chosen in this browser (or by a setup's page): undefined while nobody leads. */
  chosen = $state.raw<SetupClock | undefined>(undefined);
  /** Offsets kept in this browser before a device's page kept its latency (decision 106): read until one is set there. */
  #kept: Readonly<Record<string, number>> = {};
  /** The run the app sends now, while it leads and something plays. */
  run = $state.raw<ClockRun | null>(null);
  #followers = new Map<string, ClockFollower>();
  #watchers = 0;
  #untap: (() => void) | null = null;
  #tick: ReturnType<typeof setInterval> | undefined;
  #onRun = new Set<(what: 'start' | 'continue' | 'stop') => void>();
  /** Those following the leading device's tempo as it moves (decision 106), and the tempo last handed them. */
  #onTempo = new Set<(bpm: number) => void>();
  #told: number | undefined;
  /** This computer's own run (decision 095): stopped at a place until started. */
  own = $state.raw<Run>(stoppedRun(DEFAULT_BPM));
  /** Where the own run is, in sixteenths, said a few times a second while it runs. */
  place = $state(0);
  #outs = new Map<string, ClockOut>();
  #sentTo = 0;
  #runTimer: ReturnType<typeof setInterval> | undefined;
  #ended: (() => void) | null = null;

  constructor() {
    const kept = keptJson('clock');
    const c = kept && typeof kept === 'object' ? setupClockOf(kept, (t) => (typeof t === 'string' && t ? t : undefined)) : undefined;
    if (c) this.chosen = c;
    if (c?.tempo !== undefined) this.own = stoppedRun(c.tempo);
    const o = keptJson('clock-offsets');
    if (o && typeof o === 'object') this.#kept = Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'number' && Math.abs(v) <= 500)) as Record<string, number>;
  }

  /** Followed while the returned function hasn't been called; the first watcher starts listening, the last stops it. */
  watch(): () => void {
    if (this.#watchers++ === 0) this.#start();
    let done = false;
    return () => {
      if (done) return;
      done = true;
      if (--this.#watchers === 0) this.#stop();
    };
  }

  /**
   * The clocks followed while a device leads (the shell's effect, again as MIDI connects or the choice changes); a
   * function that lets them go.
   */
  followLeader(): () => void {
    return this.chosen && this.chosen.leader !== COMPUTER ? this.watch() : () => {};
  }

  /** The page of the device that leads, while one does. */
  leader(): DevicePage | undefined {
    const name = this.chosen?.leader;
    if (!name || name === COMPUTER) return undefined;
    return devices.pages().find((d) => d.name === name);
  }

  /** The leader's clock as heard, while a device leads and is heard. */
  leading(): HeardClock | undefined {
    const page = this.leader();
    const id = page && devices.foundFor(page)?.input?.id;
    return id ? this.heard.find((h) => h.id === id) : undefined;
  }

  /**
   * The grid the clock's leader runs on now, its origin in seconds on `performance.now()`'s clock (decision 106): a
   * device's as heard while it runs and its tempo is known, or this computer's own run while it runs; none otherwise.
   */
  grid(): Grid | undefined {
    const heard = this.leading();
    if (heard) return heard.running && heard.bpm && heard.origin !== undefined ? { bpm: heard.bpm, origin: heard.origin / 1000 } : undefined;
    return this.chosen?.leader === COMPUTER && running(this.own) ? this.own.grid : undefined;
  }

  /** Whether this computer leads devices that follow it. */
  leads(): boolean {
    return this.chosen?.leader === COMPUTER && this.chosen.followers.length > 0;
  }

  /**
   * The clock the app runs on, chosen: kept in this browser, and asked first where the actor's allowance asks before a
   * clock is sent (decision 073), refused where it never may. Whether it was taken.
   */
  async choose(c: SetupClock | undefined, by: Actor = 'person'): Promise<boolean> {
    if (c?.leader === COMPUTER && c.followers.length) {
      const verdict = verdictFor(by, CLOCK_IMPACT);
      if (verdict === 'never') return false;
      if (verdict === 'ask') {
        if (by === 'agent') return false;
        const names = c.followers.map((f) => devices.pages().find((d) => d.name === f)?.title ?? f.split('/').pop()!);
        const yes = await dialogs.ask({
          title: `Send a clock to ${names.join(' and ')}?`,
          body: 'While a performance plays, each is sent a clock and Start; Stop when it stops. Its sequencer runs on the clock, and its tempo follows it.',
          confirm: 'Send',
        });
        if (!yes) return false;
      }
    }
    this.chosen = c;
    keepJson('clock', c ? { leader: c.leader, followers: [...c.followers], ...(c.tempo !== undefined ? { tempo: c.tempo } : {}) } : undefined);
    return true;
  }

  /** The app's own tempo when it leads, within the range a clock may be: moved at once where its own run runs. */
  setTempo(bpm: number): void {
    if (!this.chosen) return;
    const tempo = Math.round(Math.max(TEMPO_RANGE.lo, Math.min(TEMPO_RANGE.hi, bpm)) * 10) / 10;
    // while it runs, from where its ticks were sent up to: those already sent ahead stand at the old tempo
    this.own = retempoRun(this.own, running(this.own) ? Math.max(now(), this.#sentTo) : now(), tempo);
    if (this.run && running(this.own)) this.run = { ...this.run, bpm: tempo };
    void this.choose({ ...this.chosen, tempo });
  }

  /** Whether the own run runs. */
  runs(): boolean {
    return running(this.own) && playback.playing(CLOCK_KEY);
  }

  /**
   * The own run started (Start, from the top) or continued (Song Position and Continue, from where it stopped), as the
   * app's one playback: whether it was, which needs this computer to lead a follower plugged in, within the person's
   * allowance (`by` an agent: within its own, never asked).
   */
  begin(from: 'top' | 'place', by: Actor = 'person'): boolean {
    if (!this.leads() || !this.plugged().length) return false;
    const verdict = verdictFor(by, CLOCK_IMPACT);
    if (verdict === 'never' || (by === 'agent' && verdict !== 'do')) return false;
    if (this.runs()) this.#halt();
    const bpm = this.chosen?.tempo ?? this.own.bpm;
    const t = now() + 0.1;
    const at = { ...this.own, bpm };
    this.own = from === 'top' ? startRun(at, t) : continueRun(at, t);
    this.#sentTo = t - 0.001;
    this.#feed();
    const ended = new Promise<void>((resolve) => (this.#ended = resolve));
    const t0 = t;
    playback.begin(
      { key: CLOCK_KEY, title: `The clock, ${bpm} BPM`, kind: 'notes', seconds: 0 },
      { seconds: 0, ended, at: () => Math.max(0, now() - t0), stop: () => this.#halt() },
    );
    this.#runTimer = setInterval(() => this.#feed(), RUN_MS);
    return true;
  }

  /** The own run stopped where it is (Stop): Continue goes on from there. */
  halt(): void {
    if (playback.playing(CLOCK_KEY)) playback.stop();
    else this.#halt();
  }

  /** The own run's place set while it is stopped, in sixteenths (0: the top). */
  setPlace(sixteenths: number): void {
    this.own = placeRun(this.own, sixteenths);
    this.place = this.own.place;
  }

  #feed(): void {
    const r = this.own;
    if (!r.grid) return;
    const until = now() + AHEAD;
    const plugged = this.plugged();
    // a follower plugged in while it runs picks up on the next sixteenth (Song Position and Continue); one gone is let go
    for (const { device, port } of plugged) if (!this.#outs.has(device)) this.#outs.set(device, new ClockOut({ send: (data, at) => port.send([...data], at) }));
    for (const [device] of this.#outs) if (!plugged.some((p) => p.device === device)) this.#outs.delete(device);
    const ticks = ticksIn(r.grid, this.#sentTo, until);
    for (const [device, out] of this.#outs) out.play(ticks, this.#ms(device));
    this.#sentTo = until;
    this.place = placeAt(r, now());
    this.run = { bpm: r.bpm, to: [...this.#outs.keys()] };
  }

  #halt(): void {
    if (!running(this.own)) return;
    clearInterval(this.#runTimer);
    this.#runTimer = undefined;
    const t = now();
    for (const [device, out] of this.#outs) out.stop(t, this.#ms(device));
    this.#outs.clear();
    // where its followers stand: past every tick already sent ahead
    this.own = stopRun(this.own, Math.max(t, this.#sentTo));
    this.place = this.own.place;
    this.run = null;
    this.#ended?.();
    this.#ended = null;
  }

  /** A device's seconds to `performance.now()`'s ms, its latency taken off. */
  #ms(device: string): (s: number) => number {
    return (s) => s * 1000 - this.latency(device);
  }

  /**
   * A device's latency in ms (decision 106): its clock and notes sent this much earlier, so they land with the rest. Its
   * page's `midi.latency`, else an offset this browser kept before, else none.
   */
  latency(device: string): number {
    const page = devices.pages().find((d) => d.name === device);
    return page?.midi?.latency ?? Math.max(0, this.#kept[device] ?? 0);
  }

  /** Pulses last heard on an audio input (decision 106), in words, and whether one is listened to now. */
  pulses = $state<PulsesHeard | null>(null);
  hearingPulses = $state(false);

  /**
   * A pulse jack heard on an audio input (decision 106): `PULSE_CHECK.seconds` listened to on every channel it gives,
   * the channel with the most pulses taken, its tempo at `perQuarter` pulses a quarter. Nothing is sent.
   */
  async hearPulses(inputId: string, perQuarter: number): Promise<PulsesHeard> {
    this.hearingPulses = true;
    try {
      const l = await openListening({ ...(inputId ? { deviceId: inputId } : {}), seconds: PULSE_CHECK.seconds + 2 });
      try {
        const from = l.now();
        await new Promise((r) => setTimeout(r, PULSE_CHECK.seconds * 1000));
        const span = await l.read(from, l.now());
        if (!span) throw new Error(`${l.label} fell behind: try again.`);
        const edges = span.map((c) => pulseEdges(c, l.rate)).sort((a, b) => b.length - a.length)[0] ?? [];
        return (this.pulses = pulsesHeard(edges, perQuarter));
      } finally {
        l.close();
      }
    } catch (e) {
      const words = e instanceof Error ? e.message : String(e);
      return (this.pulses = { pulses: 0, steady: false, ok: false, words });
    } finally {
      this.hearingPulses = false;
    }
  }

  /** Each clock heard back this visit, by device page (decision 106, cell-universe#105). */
  backs = $state.raw<Readonly<Record<string, { readonly heard: number; readonly ok: boolean; readonly words: string }>>>({});
  /** The device whose clock is being heard back now. */
  hearing = $state<string | null>(null);

  /** Whether a device's driver says it follows a clock and passes it on, so it can be heard back. */
  passesBack(page: DevicePage): boolean {
    const c = driverOf(page.driver)?.clock;
    return !!c?.takes && !!c.sends?.passes;
  }

  /**
   * A device's clock heard back (decision 106): Start, 96 clocks at 120 BPM and Stop sent to it, its sequencer running
   * meanwhile, and the clocks it passes back counted until 2 s after the last; asked first where the actor's allowance
   * asks. What it says, or why nothing was sent.
   */
  async hearBack(page: DevicePage, by: Actor = 'person'): Promise<string> {
    if (!this.passesBack(page)) return `${page.title}'s driver doesn't say it passes on a clock it follows`;
    const found = devices.foundFor(page);
    const port = found?.output && devices.midi?.output(found.output.id);
    if (!port || !found?.input) return `${page.title} isn't plugged in both ways`;
    if (this.runs() || this.hearing) return 'A clock is being sent already: stop it first';
    const verdict = verdictFor(by, CLOCK_IMPACT);
    if (verdict === 'never' || (verdict === 'ask' && by === 'agent')) return "Not sent: the allowance doesn't reach a clock sent to a device";
    if (
      verdict === 'ask' &&
      !(await dialogs.ask({ title: `Hear ${page.title}'s clock back?`, body: 'It is sent Start, 96 clocks over 2 s and Stop: its sequencer runs meanwhile.', confirm: 'Send' }))
    )
      return 'Not sent';
    this.hearing = page.name;
    let heard = 0;
    const stop = devices.listen(page, (d) => {
      if (d[0] === 0xf8) heard++;
    });
    try {
      const gap = 60_000 / (CLOCK_CHECK.bpm * TICKS_PER_QUARTER);
      const t0 = performance.now() + 50;
      port.send([0xfa], t0);
      for (let k = 0; k < CLOCK_CHECK.ticks; k++) port.send([0xf8], t0 + 2 + k * gap);
      const last = t0 + 2 + (CLOCK_CHECK.ticks - 1) * gap;
      port.send([0xfc], last + 1);
      await new Promise((r) => setTimeout(r, last + CLOCK_CHECK.withinMs - performance.now()));
    } finally {
      stop();
      this.hearing = null;
    }
    const said = clockBackWords(heard);
    this.backs = { ...this.backs, [page.name]: { heard, ...said } };
    return said.words;
  }

  /** A device's latency kept on its page, with an Undo; the offset this browser kept for it let go. */
  setLatency(device: string, ms: number): void {
    const page = devices.pages().find((d) => d.name === device);
    if (!page) return;
    const latency = Math.max(0, Math.min(1000, Math.round(ms)));
    const { latency: _, ...rest } = page.midi ?? {};
    const midi = latency ? { ...rest, latency } : rest;
    void editPage('Keeping its latency…', page, (t) => withKey(t, 'midi', deviceMidiYaml(midi)), `${page.title}'s latency is ${latency} ms.`);
    if (device in this.#kept) {
      const { [device]: __, ...others } = this.#kept;
      this.#kept = others;
      keepJson('clock-offsets', others);
    }
  }

  /** The leader's Start, Continue and Stop, handed to `take` as heard; a function that stops. */
  onRun(take: (what: 'start' | 'continue' | 'stop') => void): () => void {
    this.#onRun.add(take);
    return () => this.#onRun.delete(take);
  }

  /**
   * The leading device's tempo handed to `take` each time it moves by `TEMPO_MOVES` BPM or more from the last handed on
   * (decision 106), as heard; a function that stops.
   */
  onTempo(take: (bpm: number) => void): () => void {
    this.#told = this.leading()?.bpm;
    this.#onTempo.add(take);
    return () => this.#onTempo.delete(take);
  }

  /**
   * A run sent while something plays in musical time, if this computer leads: a `ClockOut` for each follower plugged in,
   * its ticks on a grid at `bpm` whose tick 0 is the play's time 0, `toMs` turning the play's seconds into
   * `performance.now()`'s, as its notes are sent. Its `tick` sends a window's ticks; its `stop` sends Stop. Nothing when
   * nobody follows, or the actor's allowance never sends a clock.
   */
  start(bpm: number, toMs: (seconds: number) => number): { tick(from: number, to: number): void; stop(now: number): void } | undefined {
    const c = this.chosen;
    if (!c || c.leader !== COMPUTER || !this.leads() || verdictFor('person', CLOCK_IMPACT) === 'never') return undefined;
    const outs = this.plugged().map(({ device, port }) => ({ device, out: new ClockOut({ send: (data, at) => port.send([...data], at) }) }));
    if (!outs.length) return undefined;
    const tempo = Math.max(TEMPO_RANGE.lo, Math.min(TEMPO_RANGE.hi, bpm));
    const grid: Grid = gridFrom(tempo, 0);
    const run = { bpm: Math.round(tempo * 10) / 10, to: outs.map((o) => o.device) };
    this.run = run;
    const ms = (device: string) => (s: number) => toMs(s) - this.latency(device);
    return {
      tick: (from, to) => {
        const ticks = ticksIn(grid, from, to);
        for (const o of outs) o.out.play(ticks, ms(o.device));
      },
      stop: (now) => {
        for (const o of outs) o.out.stop(now, ms(o.device));
        if (this.run === run) this.run = null;
      },
    };
  }

  #start(): void {
    const midi = devices.midi;
    if (!midi) return;
    this.#untap = midi.tap((m) => this.#take(m));
    this.#tick = setInterval(() => this.#say(), SAY_MS);
  }

  #stop(): void {
    this.#untap?.();
    this.#untap = null;
    clearInterval(this.#tick);
    this.#tick = undefined;
  }

  /** The followers plugged in now, each with its MIDI output, while this computer leads. */
  plugged(): { readonly device: string; readonly port: MIDIOutput }[] {
    const c = this.chosen;
    if (!c || c.leader !== COMPUTER) return [];
    return c.followers.flatMap((device) => {
      const page = devices.pages().find((d) => d.name === device);
      const id = page && devices.foundFor(page)?.output?.id;
      const port = id ? devices.midi?.output(id) : undefined;
      return port ? [{ device, port }] : [];
    });
  }

  /** Each followed port's label, by its id. */
  #labels = new Map<string, string>();

  #take(m: Tapped): void {
    if (m.dir !== 'rx' || m.data[0]! < 0xf0) return;
    let f = this.#followers.get(m.id);
    if (!f) {
      f = new ClockFollower();
      if (!f.take(m.data, m.time)) return;
      this.#followers.set(m.id, f);
      this.#labels.set(m.id, m.port);
    } else f.take(m.data, m.time);
    const s = m.data[0];
    if ((s === 0xfa || s === 0xfb || s === 0xfc) && this.#isLeader(m.id)) {
      const what = s === 0xfa ? 'start' : s === 0xfb ? 'continue' : 'stop';
      for (const take of this.#onRun) take(what);
    }
  }

  #isLeader(id: string): boolean {
    const page = this.leader();
    return !!page && devices.foundFor(page)?.input?.id === id;
  }

  #say(): void {
    const now = performance.now();
    this.heard = [...this.#followers].map(([id, f]) => ({ id, port: this.#labels.get(id) ?? id, ...f.state(now) }));
    const bpm = this.#onTempo.size ? this.leading()?.bpm : undefined;
    if (bpm && (this.#told === undefined || Math.abs(bpm - this.#told) >= TEMPO_MOVES)) {
      this.#told = bpm;
      for (const take of this.#onTempo) take(bpm);
    }
  }
}

/** Seconds on `performance.now()`'s clock: the own run's time. */
const now = () => performance.now() / 1000;

export const clocks = new Clocks();

/** The tempo a score plays at: its own (its first tempo, 120 where it says none) times a performance's ratio. */
export const scoreBpm = (micros: number | undefined, ratio = 1): number => (micros ? 60_000_000 / micros : DEFAULT_BPM) * ratio;
