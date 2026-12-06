// A score played: its notes scheduled a little ahead of time (a lookahead of 300 ms, looked at every 100 ms), through a
// plain synth in the browser or a MIDI output, at a tempo and a swing the person chooses (decision 012's play freedom).
import { secondsAt, swing, type MidiFile } from '../core';
import { output as audioOutput } from './audio';

export interface Playing {
  stop(): void;
  readonly seconds: number;
  /** Settles once its last note has ended, or once it is stopped. */
  readonly ended: Promise<void>;
  /** Where the score is now, seconds from its start (negative while the first lookahead waits). */
  at(): number;
}

interface Note {
  readonly at: number;
  readonly length: number;
  readonly key: number;
  readonly velocity: number;
  readonly channel: number;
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

/** Plays the notes through the browser's synth, or through `output` when one is given. */
export function play(notes: readonly Note[], output?: MIDIOutput): Playing {
  const sorted = [...notes].sort((a, b) => a.at - b.at);
  const seconds = sorted.reduce((m, n) => Math.max(m, n.at + n.length), 0);
  let next = 0;
  const channels = new Set(sorted.map((n) => n.channel));
  let tick: () => void;
  let at: () => number;
  let bus: GainNode | null = null;
  if (output) {
    const t0 = performance.now() + 100;
    at = () => (performance.now() - t0) / 1000;
    tick = () => {
      const until = (performance.now() - t0 + 300) / 1000;
      for (; next < sorted.length && sorted[next]!.at <= until; next++) {
        const n = sorted[next]!;
        output.send([0x90 | n.channel, n.key, n.velocity], t0 + n.at * 1000);
        output.send([0x80 | n.channel, n.key, 0], t0 + (n.at + n.length) * 1000);
      }
    };
  } else {
    // The app's one output (audio.ts), through a bus of this play's own, so stopping silences only this score.
    const { context: ctx, node } = audioOutput();
    const b = ctx.createGain();
    b.connect(node);
    bus = b;
    void ctx.resume();
    const t0 = ctx.currentTime + 0.1;
    at = () => ctx.currentTime - t0;
    tick = () => {
      const until = ctx.currentTime - t0 + 0.3;
      for (; next < sorted.length && sorted[next]!.at <= until; next++) browserVoice(ctx, b, sorted[next]!, t0 + sorted[next]!.at);
    };
  }
  tick();
  const timer = setInterval(() => {
    tick();
    if (next >= sorted.length) clearInterval(timer);
  }, 100);
  let end: () => void = () => {};
  const ended = new Promise<void>((resolve) => (end = resolve));
  // the last note's end, after the first lookahead's 100 ms and its release
  const done = setTimeout(end, seconds * 1000 + 400);
  return {
    seconds,
    at,
    ended,
    stop() {
      clearTimeout(done);
      end();
      clearInterval(timer);
      next = sorted.length;
      // All Notes Off (CC 123) on each channel the score used: what was already sent stops sounding.
      if (output) {
        const off = () => channels.forEach((c) => output.send([0xb0 | c, 123, 0]));
        off();
        setTimeout(off, 400); // again, after what the lookahead had already queued
      } else bus?.disconnect(); // what was already scheduled plays on into nothing and ends
    },
  };
}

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
