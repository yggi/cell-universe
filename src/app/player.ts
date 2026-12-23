// A score played: its notes scheduled a little ahead of time (a lookahead of 300 ms, looked at every 100 ms), through a
// plain synth in the browser or a MIDI output, at a tempo and a swing the person chooses (decision 012's play freedom),
// as the app's one playback, looping while it says so (decision 067).
import { chaseMessages } from '../core/perform/from';
import { NO_SHIFT, secondsAt, shiftAt, shifted, swing, type MidiFile, type Shift, type TransposeMode } from '../core';
import { runPlayClock } from './play-clock';
import { heardAt, output as audioOutput, type Said } from './audio';
import { clocks } from './clock.svelte';
import { playback } from './playback.svelte';

export interface Playing {
  stop(): void;
  readonly seconds: number;
  /** Settles once its last note has ended, or once it is stopped. */
  readonly ended: Promise<void>;
  /** Where the score is now, seconds from its start, every lap counted (negative while the first lookahead waits). */
  at(): number;
  loop(on: boolean): void;
  /**
   * Its speed moved to `rate` times the speed it began at (decision 106), from what is already sent on: the notes and clocks queued
   * stand. False where it can't be, a part rendered to a recording (cells') playing with it. A live piece playing alone
   * moves from `from`, its seconds from its first frame, where cells' shell says its tempo moved.
   */
  retempo(rate: number, from?: number): boolean;
  /**
   * Its pitched parts moved by `by` semitones on top of what it began as (decision 160), from the next note not yet sent
   * (`now`), or from the next lap's start (`next`), or for the next lap alone (`once`); a part `fixed` (drums) never moves.
   * Says from which second of the score it holds and in how many ms that is heard, and for `once` when it goes back.
   */
  transpose(by: number, mode: TransposeMode): { readonly from: number; readonly inMs: number; readonly backInMs?: number };
  /**
   * Its parts laid anew as it plays (#272): from the next note not yet sent, each part's notes through its new output, a part
   * now played by cells given no notes; what was already sent plays out where it was sent. Its lap and its length stand.
   */
  reroute(parts: readonly Part[]): void;
}

export type { TransposeMode };

interface Note {
  readonly at: number;
  readonly length: number;
  readonly key: number;
  readonly velocity: number;
  readonly channel: number;
}

/** Controls' times in seconds, as their notes' are. */
export function timedControls(file: MidiFile, controls: readonly { readonly tick: number; readonly data: readonly number[] }[], tempo: number, swingAmount: number) {
  return controls.map((c) => ({ at: secondsAt(file, swing(c.tick, file.ppq, swingAmount)) / tempo, data: c.data }));
}

/** The notes' times in seconds, swung and scaled by the tempo (1 is as written). */
export function timed(file: MidiFile, tempo: number, swingAmount: number): Note[] {
  const at = (tick: number) => secondsAt(file, swing(tick, file.ppq, swingAmount)) / tempo;
  return file.notes.map((n) => ({ at: at(n.tick), length: Math.max(0.02, at(n.tick + n.ticks) - at(n.tick)), key: n.key, velocity: n.velocity, channel: n.channel }));
}

/** Where notes go other than the browser's synth: a MIDI output, or anything that sends a message (a device's page). */
export interface Sender {
  send(data: number[]): void;
}

const LEVEL = 0.18;

/**
 * The browser's synth: one voice of a triangle at a key, its attack 5 ms, from `t`; a function that releases it at a time
 * (30 ms to fall), now when none is given. A score's notes and a held key are both this voice.
 */
function voice(ctx: AudioContext, bus: AudioNode, key: number, velocity: number, t: number): (end?: number) => void {
  const out = ctx.createGain();
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.value = 440 * 2 ** ((key - 69) / 12);
  osc.connect(out).connect(bus);
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime((velocity / 127) * LEVEL, t + 0.005);
  osc.start(t);
  return (end = ctx.currentTime) => {
    out.gain.setTargetAtTime(0, end, 0.03);
    osc.stop(end + 0.2);
  };
}

/** General MIDI's drums (channel 10) as a burst of noise falling away in 150 ms. */
function drum(ctx: AudioContext, bus: AudioNode, velocity: number, t: number): void {
  const out = ctx.createGain();
  out.connect(bus);
  const noise = ctx.createBufferSource();
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.15), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  noise.buffer = buf;
  noise.connect(out);
  out.gain.setValueAtTime((velocity / 127) * LEVEL * 2, t);
  noise.start(t);
}

function browserVoice(ctx: AudioContext, bus: AudioNode, n: Note, t: number): void {
  if (n.channel === 9) drum(ctx, bus, n.velocity, t);
  else voice(ctx, bus, n.key, n.velocity, t)(t + n.length);
}

/** Where notes go besides the browser's synth: a MIDI output (on the notes' own channels). */
type Out = Pick<MIDIOutput, 'send'>;

/** A part of what plays: its notes, sent through `output` on their own channels, or the browser's synth when none. */
export interface Part {
  readonly notes: readonly Note[];
  readonly output?: Out;
  /** Its score's own controllers and program changes (decision 132), each at its second, sent through `controlOutput` once asked for. */
  readonly controls?: readonly { readonly at: number; readonly data: readonly number[] }[];
  readonly controlOutput?: Out;
  /** Its keys kept as they are when what plays is transposed (a voice of drums, decision 161). */
  readonly fixed?: boolean;
}

/**
 * Plays the notes through the browser's synth, or through `output` when one is given, as the app's one playback
 * (decision 067): what played before stops, and the notes come round at their end while the transport loops (a lap
 * the last note's end, or `lap` when given, a score's own length). `said` is what the transport shows.
 */
export function play(notes: readonly Note[], output?: Out, said: Said = {}, lap?: number): Playing {
  return playParts([{ notes, ...(output ? { output } : {}) }], said, lap);
}

/**
 * Parts played together on one clock (a performance, decision 069): each part's notes through its output or the
 * browser's synth, and recordings rendered for parts (cells') started with them, all looping round `lap` while the
 * transport loops. The audio context's clock leads where anything sounds in the browser; MIDI is sent on
 * `performance.now()`'s, the two read at the same moment.
 */
/** A piece cells plays live on the app's context (#156): where its first frame plays, by the context's clock, and its end. */
export interface LiveStart {
  readonly start: number;
  close(): void;
  /** Looping turned on as it plays: a piece written to end goes on. */
  endless?(): void;
}

/**
 * Parts played: notes and controls on one timeline, in this browser or through outputs, lap after lap while it loops.
 * From `from` seconds of the score where given (decision 143): what comes before it skipped, its controllers and
 * programs chased and sent first, the clock's followers sent Song Position and Continue there; the laps after, whole.
 */
export function playParts(parts: readonly Part[], said: Said = {}, lap?: number, recordings: readonly AudioBuffer[] = [], bpm?: number, live?: LiveStart, from = 0): Playing {
  // (a part's notes and its controls on one timeline: a control as a note of no length, sent before a note at its second)
  type Due = { readonly n: Note; readonly i: number; readonly c?: readonly number[] };
  const lay = (parts: readonly Part[]): Due[] =>
    parts
      .flatMap((p, i): Due[] => [
        ...(p.controlOutput ? (p.controls ?? []).map((c) => ({ n: { at: c.at, length: 0, key: 0, velocity: 0, channel: 0 }, i, c: c.data })) : []),
        ...p.notes.map((n) => ({ n, i })),
      ])
      .sort((a, b) => a.n.at - b.n.at || (a.c ? -1 : 0) - (b.c ? -1 : 0));
  let sorted = lay(parts);
  // (every part it has played through, so a stop silences an output a part has left)
  const through = [...parts];
  const last = Math.max(
    sorted.reduce((m, { n }) => Math.max(m, n.at + n.length), 0),
    recordings.reduce((m, r) => Math.max(m, r.duration), 0),
    // (a live piece sounds its whole lap)
    live && lap ? lap : 0,
  );
  const seconds = lap && lap > 0 ? lap : last;
  let loop = !!said.loop && seconds > 0;
  // (from a point inside the lap: the first lap from there, the first due at or after it)
  const start = !(from > 0 && from < seconds) ? 0 : from;
  let next = start ? sorted.findIndex(({ n }) => n.at >= start) : 0;
  if (next < 0) next = sorted.length;
  let laps = 0;
  // (the lap it ends with once it doesn't loop: the first where it never did, the one it was in where its loop was let go)
  let lastLap = 0;
  const browser = !!live || recordings.length > 0 || parts.some((p) => !p.output && p.notes.length);
  let tp0 = performance.now() + 100;
  let now = () => (performance.now() - tp0) / 1000;
  let bus: GainNode | null = null;
  let ctx: AudioContext | null = null;
  let tc0 = 0;
  const sources: AudioBufferSourceNode[] = [];
  if (browser) {
    // The app's one output (audio.ts), through a bus of this play's own, so stopping silences only this.
    const o = audioOutput();
    const c = o.context;
    ctx = c;
    bus = c.createGain();
    bus.connect(o.node);
    void c.resume();
    // (laid against a live piece where one plays: its first frame is where the score starts, and MIDI goes out as it is heard,
    // by webmidi's clock of the output against the page's)
    tc0 = live ? live.start : c.currentTime + 0.1;
    now = () => c.currentTime - tc0;
    if (live) tp0 = heardAt(tc0);
    for (const r of recordings) {
      const src = c.createBufferSource();
      src.buffer = r;
      src.loop = loop;
      if (seconds < r.duration) src.loopEnd = seconds;
      src.connect(bus);
      // (a start already past, a live piece having begun: from where it is, so it stays with it)
      const late = Math.max(0, c.currentTime - tc0);
      src.start(tc0 + late, start + late);
      sources.push(src);
    }
  }
  // the score's time against the play's (decision 106): `rate` times as written from `anchor` on, moved by `retempo`
  let anchor = { wall: 0, score: start };
  let rate = 1;
  let sentTo = start;
  const wallOf = (s: number) => anchor.wall + (s - anchor.score) / rate;
  const scoreAt = (w: number) => anchor.score + (w - anchor.wall) * rate;
  // what it is moved by from a second of the score on (decision 160), each lap counted: the latest that has begun
  let shifts: readonly Shift[] = NO_SHIFT;
  const send = (note: Note, part: number, t: number) => {
    const out = parts[part]!.output;
    const by = parts[part]!.fixed ? 0 : shiftAt(shifts, t);
    const n = by ? { ...note, key: Math.max(0, Math.min(127, note.key + by)) } : note;
    if (out) {
      out.send([0x90 | n.channel, n.key, n.velocity], tp0 + wallOf(t) * 1000);
      out.send([0x80 | n.channel, n.key, 0], tp0 + wallOf(t + n.length) * 1000);
    } else if (ctx && bus) browserVoice(ctx, bus, { ...n, length: wallOf(t + n.length) - wallOf(t) }, tc0 + wallOf(t));
  };
  // the clock the app leads its followers with (decision 080), while what plays is in musical time: tick 0 at time 0
  const clock = bpm ? clocks.start(bpm, (s) => tp0 + wallOf(s) * 1000) : undefined;
  // (what is played live beside it keeps time by the same: decision 203)
  const freeClock = bpm
    ? runPlayClock({
        tickAt: (ms) => (scoreAt((ms - tp0) / 1000) * bpm * 24) / 60,
        msAt: (tick) => tp0 + wallOf((tick * 60) / (bpm * 24)) * 1000,
      })
    : () => {};
  // (from a point: its first tick not tick 0, so webmidi's ClockOut sends Song Position and Continue before it)
  let clocked = start;
  // what is due within the lookahead, lap after lap while it loops
  const tick = () => {
    const until = scoreAt(now() + 0.3);
    sentTo = Math.max(sentTo, until);
    if (clock && (loop || clocked < seconds)) {
      clock.tick(clocked, Math.min(until, loop ? Infinity : seconds));
      clocked = Math.max(clocked, until);
    }
    for (;;) {
      if (next >= sorted.length) {
        if (!loop || !sorted.length) return;
        laps++;
        next = 0;
      }
      const { n, i, c } = sorted[next]!;
      const t = laps * seconds + n.at;
      if (t > until) return;
      if (c) parts[i]!.controlOutput?.send([...c], tp0 + wallOf(t) * 1000);
      else send(n, i, t);
      next++;
    }
  };
  let end: () => void = () => {};
  const ended = new Promise<void>((resolve) => (end = resolve));
  // what the parts' controls had set by the point it starts from, sent as it starts (decision 143)
  if (start)
    for (const p of parts) {
      if (!p.controlOutput || !p.controls?.length) continue;
      for (const c of chaseMessages(p.controls, start).chased) p.controlOutput.send([...c.data], tp0 + wallOf(start) * 1000);
    }
  tick();
  // (each 100 ms: what is due, and its end once its last lap has sounded, after its release)
  const timer = setInterval(() => {
    // (the heard clock read again: its estimate settles over the first readings, and the two clocks drift)
    if (live) tp0 = heardAt(tc0);
    tick();
    // (a live piece alone counts no laps by its notes: it ends with the lap its loop was let go in, or its first)
    const lapNow = Math.max(laps, lastLap);
    // (nothing laid here, its parts all on shells of their own behind their chains: it sounds its whole lap)
    if (!loop && next >= sorted.length && scoreAt(now()) > lapNow * seconds + (last > 0 ? last : seconds) + 0.3) finish();
  }, 100);
  let done = false;
  function finish() {
    if (done) return;
    done = true;
    clock?.stop(scoreAt(now()));
    freeClock();
    clearInterval(timer);
    live?.close();
    end();
  }
  const handle = {
    seconds,
    at: () => scoreAt(now()),
    ended,
    retempo(to: number, from?: number) {
      // (a live piece alone moves its own tempo, cells' decision 127: the transport follows from the second it is heard)
      if (sources.length || (live && (sorted.length || from === undefined)) || !(to > 0) || done) return false;
      // from where the lookahead has sent up to: what is queued plays at the speed it was sent at
      const s = live && from !== undefined ? scoreAt(from) : Math.max(scoreAt(now()), sentTo);
      anchor = { wall: wallOf(s), score: s };
      rate = to;
      return true;
    },
    transpose(by: number, mode: TransposeMode) {
      const r = shifted(shifts, by, mode, sentTo, seconds, loop, said.bar ?? (bpm ? (4 * 60) / bpm : 0));
      shifts = r.shifts;
      const inMs = (t: number) => Math.max(0, (wallOf(t) - now()) * 1000);
      return { from: r.from, inMs: inMs(r.from), ...(r.back !== undefined ? { backInMs: inMs(r.back) } : {}) };
    },
    loop(on: boolean) {
      if (loop && !on && seconds > 0) lastLap = Math.max(laps, Math.floor(scoreAt(now()) / seconds));
      loop = on && seconds > 0;
      if (loop) live?.endless?.();
      sources.forEach((s) => (s.loop = loop));
    },
    reroute(laid: readonly Part[]) {
      if (done) return;
      parts = laid;
      through.push(...laid);
      sorted = lay(laid);
      // (from the first due after what the lookahead has sent, in the lap it is in)
      const inLap = sentTo - laps * seconds;
      const i = sorted.findIndex(({ n }) => n.at > inLap);
      next = i < 0 ? sorted.length : i;
    },
    stop() {
      finish();
      next = sorted.length;
      loop = false;
      sources.forEach((s) => s.stop());
      live?.close();
      // All Notes Off (CC 123) on each channel each output was sent: what was already sent stops sounding.
      for (const p of through) {
        const out = p.output;
        if (!out) continue;
        const channels = new Set(p.notes.map((n) => n.channel));
        const off = () => channels.forEach((c) => out.send([0xb0 | c, 123, 0]));
        off();
        setTimeout(off, 400); // again, after what the lookahead had already queued
      }
      bus?.disconnect(); // what was already scheduled plays on into nothing and ends
    },
  };
  playback.begin({ key: said.key ?? `notes:${Math.random()}`, title: said.title ?? 'A score', kind: said.kind ?? 'notes', seconds, ...pickSaid(said) }, handle, loop);
  return handle;
}

const pickSaid = (s: Said) => ({ ...(s.through ? { through: s.through } : {}), ...(s.page ? { page: s.page } : {}) });

/**
 * One note held, as a key is: through the browser's synth, or sent through `to` on its channel (1–16, 1 when none),
 * until it is released. The note on and off are the same messages a score sends through a MIDI output.
 */
export function hold(key: number, velocity: number, to?: Sender, channel = 1): () => void {
  if (to) {
    const ch = (channel - 1) & 0x0f;
    to.send([0x90 | ch, key, velocity]);
    return () => to.send([0x80 | ch, key, 0]);
  }
  const { context: ctx, node } = audioOutput();
  void ctx.resume();
  return voice(ctx, node, key, velocity, ctx.currentTime);
}
