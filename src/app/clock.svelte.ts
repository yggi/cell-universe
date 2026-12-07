// The MIDI clocks (decisions 076 and 080): each input's clock, Start, Stop and place followed by core's `ClockFollower`
// while something watches (the MIDI tab) or a device leads; and the clock the app runs on, kept in this browser: nobody
// leading until chosen, a device followed (its tempo a performance's while it leads, its Start and Stop the
// performance's), or this computer leading the devices that follow it, sent through webmidi's `ClockOut` while
// something plays in musical time, each device's offset in milliseconds this machine's.
import { ClockOut } from '@yggi/webmidi/core';
import { ClockFollower, COMPUTER, gridFrom, mostOf, setupClockOf, ticksIn, TEMPO_RANGE, type Actor, type ClockState, type DevicePage, type Grid, type SetupClock } from '../core';
import type { Tapped } from '../web/local/midi';
import { devices } from './devices.svelte';
import { dialogs } from './dialogs.svelte';
import { verdictFor } from './impacts.svelte';
import { keepJson, keptJson } from './kept';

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
  /** Each device's offset, in ms, by page: its clock sent this much earlier (negative: later), so it lands with the notes. */
  offsets = $state.raw<Readonly<Record<string, number>>>({});
  /** The run the app sends now, while it leads and something plays. */
  run = $state.raw<ClockRun | null>(null);
  #followers = new Map<string, ClockFollower>();
  #watchers = 0;
  #untap: (() => void) | null = null;
  #tick: ReturnType<typeof setInterval> | undefined;
  #onRun = new Set<(what: 'start' | 'continue' | 'stop') => void>();

  constructor() {
    const kept = keptJson('clock');
    const c = kept && typeof kept === 'object' ? setupClockOf(kept, (t) => (typeof t === 'string' && t ? t : undefined)) : undefined;
    if (c) this.chosen = c;
    const o = keptJson('clock-offsets');
    if (o && typeof o === 'object') this.offsets = Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'number' && Math.abs(v) <= 500)) as Record<string, number>;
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

  /** The app's own tempo when it leads, within the range a clock may be. */
  setTempo(bpm: number): void {
    if (!this.chosen) return;
    const tempo = Math.round(Math.max(TEMPO_RANGE.lo, Math.min(TEMPO_RANGE.hi, bpm)) * 10) / 10;
    void this.choose({ ...this.chosen, tempo });
  }

  setOffset(device: string, ms: number): void {
    const next = { ...this.offsets };
    if (ms) next[device] = Math.max(-500, Math.min(500, Math.round(ms)));
    else delete next[device];
    this.offsets = next;
    keepJson('clock-offsets', next);
  }

  /** The leader's Start, Continue and Stop, handed to `take` as heard; a function that stops. */
  onRun(take: (what: 'start' | 'continue' | 'stop') => void): () => void {
    this.#onRun.add(take);
    return () => this.#onRun.delete(take);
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
    const ms = (device: string) => (s: number) => toMs(s) - (this.offsets[device] ?? 0);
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
  }
}

export const clocks = new Clocks();

/** The tempo a score plays at: its own (its first tempo, 120 where it says none) times a performance's ratio. */
export const scoreBpm = (micros: number | undefined, ratio = 1): number => (micros ? 60_000_000 / micros : DEFAULT_BPM) * ratio;
