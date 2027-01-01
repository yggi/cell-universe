/**
 * A Circuit patch written as an instrument of cells (decision 226, cell-universe#279): its two oscillators and noise, each
 * with the amp envelope, mixed into the filter, then the distortion and the chorus, as the engine's signal path runs
 * (docs/circuit-engine.md); its LFOs, its envelopes and its mod matrix the cells that move them; its macros where they
 * stand in the patch. An approximation: each of the patch's fields is said to be kept, approximated or dropped, with why.
 * Its numbers' meanings are `curves.ts`. Pure.
 */
import type { ConvertFor, Converted, Converter } from '../converter';
import { MACRO_DESTINATIONS, MOD_SLOTS, OSC_WAVES, PATCH_FIELDS } from './fields';
import { readPatchSysex } from './patch';
import * as curve from './curves';

/** Raised with any change to what is written, a curve's included. */
export const CIRCUIT_CELLS_VERSION = 1;

const C4 = 261.6256;
const TOP = 20000;
/** What the mix is raised by, so the initial patch is as loud as cells' own instruments. */
const GAIN = 1.6;
const num = (x: number, places = 4): string => String(Number(x.toFixed(places)));
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** A macro's destination as the field it turns. */
function macroField(destination: number): string | undefined {
  const name = MACRO_DESTINATIONS[destination] ?? 'none';
  const known: Readonly<Record<string, string>> = {
    'portamento rate': 'voice.Portamento',
    'post FX level': 'mixer.Post FX',
    'osc 1 level': 'mixer.Osc 1',
    'osc 2 level': 'mixer.Osc 2',
    'ring mod level': 'mixer.Ring mod',
    'noise level': 'mixer.Noise',
    'filter frequency': 'filter.Frequency',
    'filter resonance': 'filter.Resonance',
    'filter drive': 'filter.Drive',
    'filter tracking': 'filter.Tracking',
    'filter env 2 amount': 'filter.Env 2 → freq',
    'distortion level': 'fx.Distortion',
    'chorus level': 'fx.Chorus',
    'chorus rate': 'fx.Chorus rate',
    'chorus feedback': 'fx.Feedback',
    'chorus depth': 'fx.Mod depth',
    'chorus delay': 'fx.Chorus delay',
  };
  if (known[name]) return known[name];
  const [what = '', n = '', ...rest] = name.split(' ');
  const last = rest.join(' ');
  if (name.startsWith('mod matrix')) return `mod${last}.depth`;
  if (what === 'osc') return `osc${n}.${{ index: 'PW index', 'v-sync': 'V-sync' }[last] ?? last[0]!.toUpperCase() + last.slice(1)}`;
  if (what === 'env') return `env${n}.${last[0]!.toUpperCase()}${last.slice(1)}`;
  if (what === 'LFO') return `lfo${n}.${{ rate: 'Rate', 'sync rate': 'Rate sync', slew: 'Slew' }[last]}`;
  return undefined;
}

/** What became of each field: kept unless said otherwise, dropped over approximated, the first reason said. */
class Ledger {
  readonly #approximated = new Map<string, string>();
  readonly #dropped = new Map<string, string>();
  approx(why: string, ...fields: readonly string[]): void {
    for (const f of fields) if (!this.#approximated.has(f)) this.#approximated.set(f, why);
  }
  drop(why: string, ...fields: readonly string[]): void {
    for (const f of fields) if (!this.#dropped.has(f)) this.#dropped.set(f, why);
  }
  close(): Omit<Converted, 'text'> {
    const ids = PATCH_FIELDS.map((f) => f.id);
    return {
      kept: ids.filter((f) => !this.#dropped.has(f) && !this.#approximated.has(f)),
      approximated: ids.flatMap((field) => (this.#approximated.has(field) && !this.#dropped.has(field) ? [{ field, why: this.#approximated.get(field)! }] : [])),
      dropped: ids.flatMap((field) => (this.#dropped.has(field) ? [{ field, why: this.#dropped.get(field)! }] : [])),
    };
  }
}

const UNMEASURED = 'by a curve not measured on a Circuit yet';
const sine = (p: number) => Math.sin(2 * Math.PI * p);
const triangle = (p: number) => 1 - 4 * Math.abs(((p + 0.25) % 1) - 0.5);
const falling = (p: number) => 1 - 2 * p;
const square = (p: number) => (p < 0.5 ? 1 : -1);

/** An oscillator's wave as what its voice plays: a wave of cells', or one cycle as a braid. */
function wave(index: number, width: number, sync: number): { readonly plays: string; readonly stand?: true } {
  const up = curve.pulseShare(width);
  const ratio = curve.syncRatio(sync);
  const pulse = index === 12 || index === 15;
  // (`saw 9:1 PW` … `saw 1:9 PW`: its fall in the cycle's first share, then held low)
  const fall = index >= 3 && index <= 11 ? (12 - index) / 10 : undefined;
  const shape: ((p: number) => number) | undefined =
    index === 0 || index === 14
      ? sine
      : index === 1
        ? triangle
        : index === 2 || index === 16
          ? falling
          : index === 13
            ? square
            : pulse
              ? (p) => (p < up ? 1 : -1)
              : fall !== undefined
                ? (p) => (p < fall ? 1 - (2 * p) / fall : -1)
                : index === 17
                  ? (p) => (triangle(p) + falling(p)) / 2
                  : undefined;
  const named = index === 0 || index === 14 ? 's=sine' : index === 1 ? 's=tri' : index === 13 ? 's=square' : pulse || fall !== undefined || index === 17 ? undefined : 's=saw';
  const stand = shape ? {} : ({ stand: true } as const);
  if (named && !sync) return { plays: named, ...stand };
  const f = shape ?? falling;
  // (a braid alone in a product is a pitch or a level to cells; a sound parameter of its own makes it a voice)
  return { plays: `lpf=20000 ramp ${Array.from({ length: 128 }, (_, i) => num(f(((i / 128) * ratio) % 1), 3)).join(' ')}`, ...stand };
}

/** A share from 0 to 1 that moves a number between two ends: the cell that holds it. */
interface Mover {
  readonly lo: number;
  readonly hi: number;
  readonly cell: string;
}

/** A patch's 340 bytes as an instrument's text, `&patch` its voice. */
export function circuitCells(body: Uint8Array, at: ConvertFor = {}): Converted {
  const ledger = new Ledger();
  const field = new Map(PATCH_FIELDS.map((f) => [f.id, f]));
  const values = new Map(PATCH_FIELDS.map((f) => [f.id, clamp(body[f.at] ?? f.default, f.lo, f.hi)]));

  // the macros where they stand: each adds to what it turns, a share of its depth (W: twice the depth, its full swing)
  for (let m = 1; m <= 8; m++) {
    const position = values.get(`macro${m}.position`)!;
    for (const a of ['a', 'b', 'c', 'd'].map((x) => `macro${m}.${x}`)) {
      const [destination, start, end, depth] = ['destination', 'start', 'end', 'depth'].map((x) => values.get(`${a}.${x}`)!) as [number, number, number, number];
      const turned = macroField(destination);
      if (!turned || depth === 64) continue;
      ledger.approx(
        'added at its stored position; how the Circuit adds it isn’t documented',
        `macro${m}.position`,
        ...['destination', 'start', 'end', 'depth'].map((x) => `${a}.${x}`),
      );
      const f = field.get(turned)!;
      const share = end === start ? Number(position >= start) : clamp((position - start) / (end - start), 0, 1);
      values.set(turned, clamp(Math.round(values.get(turned)! + share * (depth - 64) * 2), f.lo, f.hi));
    }
  }
  const v = (id: string): number => values.get(id)!;
  const lines: string[] = [];
  const say = (name: string, line: string): string => {
    lines.push(`&${name} ${line}`);
    return `&${name}`;
  };

  // envelopes: written once, where one is used
  const written = new Map<string, string>();
  const envelope = (n: 1 | 2 | 3): string => {
    const name = ['amp', 'fenv', 'env3'][n - 1]!;
    const e = `env${n}`;
    if (!written.has(name)) {
      const times = [curve.attackSeconds(v(`${e}.Attack`)), curve.decaySeconds(v(`${e}.Decay`)), v(`${e}.Sustain`) / 127, curve.releaseSeconds(v(`${e}.Release`))];
      written.set(name, say(name, `map=adsr ${times.map((t) => num(t)).join(' ')}`));
      ledger.approx('its times the MiniNova’s, as Novation documents them', `${e}.Attack`, `${e}.Decay`, `${e}.Release`);
      if (n === 3 && v('env3.Delay')) ledger.drop('starts at once', 'env3.Delay');
    }
    return written.get(name)!;
  };
  ledger.approx('velocity sets the level as cells does', 'env1.Velocity');
  if (v('env2.Velocity') !== 64) ledger.drop('velocity moves the level alone', 'env2.Velocity');

  // an LFO's line, its values through `f`: a mod slot's own, so each has the range it moves
  const lfo = (n: 1 | 2, name: string, f: (x: number) => number): string | undefined => {
    const id = `lfo${n}`;
    const shape = v(`${id}.Waveform`);
    const beats = curve.SYNC_BEATS[v(`${id}.Rate sync`) - 1];
    const hz = curve.lfoHz(v(`${id}.Rate`));
    if (!beats && !hz) return undefined;
    if (v(`${id}.Delay`) || v(`${id}.Delay sync`)) ledger.drop('starts at once', `${id}.Delay`, `${id}.Delay sync`);
    if (v(`${id}.Slew`)) ledger.drop('its edges aren’t softened', `${id}.Slew`);
    if (!beats) ledger.approx(UNMEASURED, `${id}.Rate`);
    // (a quarter's rate over the beats it turns in)
    const loop = beats ? `loop=4n/${num(beats, 5)}` : `loop=${num(hz)}`;
    if (shape === 4 || shape === 5) {
      ledger.approx('a level drawn anew each turn', `${id}.Waveform`);
      return say(name, `hold ${loop} [${Array.from({ length: 9 }, (_, i) => num(f(i / 4 - 1))).join('|')}]`);
    }
    const plain = [sine, triangle, falling, square][shape];
    if (!plain) ledger.approx(shape === 6 ? 'a fall drawn by eye' : 'its steps aren’t published: a sine stands in', `${id}.Waveform`);
    const of = plain ?? (shape === 6 ? (p: number) => Math.exp(-5 * p) : sine);
    const points = shape === 2 || shape === 6 ? 48 : 24;
    const phase = v(`${id}.Phase`) / 120;
    return say(name, `${shape === 3 ? 'hold' : 'ramp'} ${loop} ${Array.from({ length: points }, (_, i) => num(f(of((i / points + phase) % 1)))).join(' ')}`);
  };

  // the mod matrix: what each destination is moved by
  const pitch: Record<1 | 2, Mover[]> = { 1: [], 2: [] };
  const level: Record<'Osc 1' | 'Osc 2' | 'Noise', Mover[]> = { 'Osc 1': [], 'Osc 2': [], Noise: [] };
  /** The cutoff's, in octaves up at their most; written once how far all of them reach is known. */
  const sweeps: { readonly up: number; readonly write: (o: (octaves: number) => number) => Mover | undefined }[] = [];
  const peak: Mover[] = [];
  /** A source between two ends, `to(x)` the number it gives at x (an LFO's −1 to 1 or 0 to 1, an envelope's 0 to 1). */
  const mover = (slot: number, source: number, to: (x: number) => number): Mover | undefined => {
    const name = `m${slot}`;
    if (source >= 10) {
      const env = envelope((source - 9) as 1 | 2 | 3);
      const [a, b] = [to(0), to(1)];
      return a <= b ? { lo: a, hi: b, cell: env } : { lo: b, hi: a, cell: say(name, `[1 + ${env} * -1]`) };
    }
    const both = source === 7 || source === 9;
    const x = (s: number) => (both ? s : (s + 1) / 2);
    const ends = [to(x(-1)), to(x(1))];
    const [lo, hi] = [Math.min(...ends), Math.max(...ends)];
    const cell = lfo(source <= 7 ? 1 : 2, name, (s) => (to(x(s)) - lo) / (hi - lo || 1));
    return cell ? { lo, hi, cell } : undefined;
  };
  for (let i = 1; i <= MOD_SLOTS; i++) {
    const [one, two, depth, destination] = ['source1', 'source2', 'depth', 'destination'].map((x) => v(`mod${i}.${x}`)) as [number, number, number, number];
    const all = ['source1', 'source2', 'depth', 'destination'].map((x) => `mod${i}.${x}`);
    const d = clamp((depth - 64) / 63, -1, 1);
    if (!d || (!one && !two)) continue;
    const sources = [one, two].filter((s) => s > 0);
    const source = sources.find((s) => s >= 6);
    if (source === undefined) {
      ledger.drop(sources.includes(5) ? 'the keyboard moves only the pitch' : 'velocity moves the level alone', ...all);
      continue;
    }
    if (sources.length > 1) ledger.drop('one source of the two moves it', one === source ? `mod${i}.source2` : `mod${i}.source1`);
    let m: Mover | undefined;
    if (destination <= 2) {
      m = mover(i, source, (x) => curve.modSemitones(d) * x);
      if (m && destination !== 2) pitch[1].push(m);
      if (m && destination !== 1) pitch[2].push(m);
    } else if (destination >= 7 && destination <= 9) {
      const of = (['Osc 1', 'Osc 2', 'Noise'] as const)[destination - 7]!;
      m = mover(i, source, (x) => d * x);
      if (m) level[of].push(m);
    } else if (destination === 12) {
      const span = d * curve.MOD_OCTAVES;
      const lowest = source === 7 || source === 9 ? -1 : 0;
      sweeps.push({ up: Math.max(0, span, span * lowest), write: (o) => mover(i, source, (x) => 2 ** o(span * x)) });
      ledger.approx(UNMEASURED, `mod${i}.depth`);
    } else if (destination === 13) {
      m = mover(i, source, (x) => d * x * (curve.resonanceQ(127) - curve.resonanceQ(0)));
      if (m) peak.push(m);
    } else {
      ledger.drop('what it moves stands still here', ...all);
      continue;
    }
    if (m) ledger.approx(UNMEASURED, `mod${i}.depth`);
  }
  /** Movers that add up, as one range and the cell that runs over it. */
  const added = (name: string, list: readonly Mover[]): Mover | undefined => {
    if (list.length < 2) return list[0];
    const [lo, hi] = [list.reduce((s, m) => s + m.lo, 0), list.reduce((s, m) => s + m.hi, 0)];
    return { lo, hi, cell: say(name, `[${list.map((m) => `${m.cell} * ${num((m.hi - m.lo) / (hi - lo || 1))}`).join(' + ')}]`) };
  };
  const range = (m: Mover, places = 4) => `${num(m.lo, places)}..${num(m.hi, places)} * ${m.cell}`;

  // the oscillators and the noise, each with the amp envelope, in the mix at its level
  const portamento = v('voice.Portamento');
  const glide = portamento ? ` glide=${num(curve.glideSeconds(portamento))}` : '';
  if (portamento) ledger.approx('slides between tied notes alone', 'voice.Portamento');
  if (v('voice.Polyphony') < 2) ledger.approx('notes that overlap sound together', 'voice.Polyphony');
  if (v('voice.Pre-glide') !== 64) ledger.drop('each note starts at its pitch', 'voice.Pre-glide');
  const octave = v('voice.Octave') - 64;
  const mixed: Record<'Osc 1' | 'Osc 2' | 'Noise', string[]> = { 'Osc 1': [], 'Osc 2': [], Noise: [] };
  const gain = (of: keyof typeof level, name: string, share: number): string | undefined => {
    const base = v(`mixer.${of}`) / 127;
    const by = added(`${name}by`, level[of]);
    if (!by) return base ? num(base * share) : undefined;
    const [lo, hi] = [clamp(base + by.lo, 0, 1), clamp(base + by.hi, 0, 1)];
    return hi ? say(`${name}at`, `[${num(lo * share)} + ${by.cell} * ${num((hi - lo) * share)}]`) : undefined;
  };
  for (const n of [1, 2] as const) {
    const o = `osc${n}`;
    const copies = curve.densityCopies(v(`${o}.Density`));
    const at = gain(`Osc ${n}`, `o${n}`, GAIN / Math.sqrt(1 + copies));
    if (!at) continue;
    const index = v(`${o}.Wave`);
    const sync = v(`${o}.V-sync`);
    const w = wave(index, v(`${o}.PW index`), sync);
    if (w.stand) ledger.drop(`${OSC_WAVES[index]}’s shape isn’t published: a saw stands in`, `${o}.Wave`, `${o}.PW index`, `${o}.Interpolate`);
    else if (index > 2 && index !== 13) ledger.approx('its shape drawn from its name', `${o}.Wave`, ...([12, 15].includes(index) ? [`${o}.PW index`] : []));
    if (sync) ledger.approx('a cycle drawn once, as played at C4', `${o}.V-sync`);
    if (v(`${o}.Density`)) ledger.approx('up to six copies, their spread a guess', `${o}.Density`, `${o}.Detune`);
    const by = added(`o${n}pitch`, pitch[n]);
    // (a range starts at a number with no sign: one that falls below the note is a sum)
    const bent = by && (by.lo === 0 ? range(by) : say(`o${n}bend`, `[${by.cell} * ${num(by.hi - by.lo)} + ${num(by.lo)}]`));
    const hz = C4 * 2 ** (octave + curve.pitchSemitones(v(`${o}.Semitones`), v(`${o}.Cents`)) / 12);
    for (let c = 0; c <= copies; c++) {
      const off = copies ? (c / copies - 0.5) * 2 * curve.detuneSemitones(v(`${o}.Detune`)) : 0;
      const name = say(`o${n}${c ? `c${c}` : ''}`, `env=${envelope(1)} loop=${num(hz * 2 ** (off / 12), 3)}hz${bent ? ` pitch=${bent}` : ''}${glide} ${w.plays}`);
      mixed[`Osc ${n}`].push(`${name} * ${at}`);
    }
  }
  const noise = gain('Noise', 'nz', GAIN);
  if (noise) mixed.Noise.push(`${say('nz', `env=${envelope(1)} s=white loop=C4`)} * ${noise}`);
  if (v('mixer.Ring mod')) ledger.drop('not heard: one oscillator times the other isn’t played', 'mixer.Ring mod');

  // the filter: its cutoff where the key, its envelope and its modulations put it
  const type = v('filter.Type');
  const kind = (['lp', 'bp', 'hp'] as const)[type >> 1]!;
  const tracking = v('filter.Tracking') / 127;
  const base = clamp(curve.cutoffHz(v('filter.Frequency')) * (at.key === undefined ? 1 : 2 ** ((tracking * (at.key - 60)) / 12)), 20, TOP);
  const swing = ((v('filter.Env 2 → freq') - 64) / 63) * curve.ENV2_OCTAVES;
  if (Math.abs(swing) > 0.02) {
    ledger.approx(UNMEASURED, 'filter.Env 2 → freq');
    sweeps.unshift({
      up: Math.max(0, swing),
      write(o) {
        // (it moves the cutoff in octaves, so its sustain is where those octaves are, not a share of the Hz between)
        const top = 2 ** o(swing);
        const held = 2 ** o((swing * v('env2.Sustain')) / 127);
        const times = [curve.attackSeconds(v('env2.Attack')), curve.decaySeconds(v('env2.Decay')), top === 1 ? 1 : (held - 1) / (top - 1), curve.releaseSeconds(v('env2.Release'))];
        ledger.approx('its times the MiniNova’s, as Novation documents them', 'env2.Attack', 'env2.Decay', 'env2.Release');
        const cell = say('sweep', `map=adsr ${times.map((t) => num(t)).join(' ')}`);
        return top >= 1 ? { lo: 1, hi: top, cell } : { lo: top, hi: 1, cell: say('swept', `[1 + ${cell} * -1]`) };
      },
    });
  }
  // (what rises is squeezed to end at 20 kHz, past which a filter here isn't steady)
  const up = sweeps.reduce((sum, m) => sum + m.up, 0);
  const room = up ? Math.min(1, Math.log2(TOP / base) / up) : 1;
  const wide = (octaves: number) => (octaves > 0 ? octaves * room : octaves);
  const moves = sweeps.flatMap((m) => m.write(wide) ?? []).filter((m) => m.hi > m.lo);
  const reach = moves.reduce((x, m) => x * m.hi, base);
  const low = moves.reduce((x, m) => x * m.lo, base);
  const open = (kind === 'lp' && low > 19000) || (kind === 'hp' && reach < 21);
  let cutoff = num(base, 1);
  if (moves.length === 1) cutoff = range({ ...moves[0]!, lo: low, hi: reach }, 1);
  // (several multiply: each a share of its own top)
  else if (moves.length) cutoff = `0..${num(reach, 1)} * ${moves.map((m, i) => say(`cut${i + 1}`, `[${num(m.lo / m.hi)} + ${m.cell} * ${num(1 - m.lo / m.hi)}]`)).join(' * ')}`;
  const q = curve.resonanceQ(v('filter.Resonance'));
  const ring = added('peak', peak);
  const resonance = ring ? range({ ...ring, lo: Math.max(0.5, q + ring.lo), hi: Math.max(0.5, q + ring.hi) }, 2) : num(q, 2);
  const drive = v('filter.Drive');
  if (!open) {
    ledger.approx(UNMEASURED, 'filter.Frequency', 'filter.Resonance');
    if (tracking && at.key === undefined) ledger.drop('its cutoff stands as at C4, and doesn’t follow the keys', 'filter.Tracking');
  }
  if (v('filter.Q normalise') !== 64) ledger.drop('the peak’s width is the filter’s own', 'filter.Q normalise');
  const filter = open ? (drive ? `lpf=${TOP}` : '') : `${kind}f=${cutoff} ${kind}q=${resonance}${type % 2 ? ' ftype=24db' : ''}`;
  /** A distortion of the engine's seven types: the two reducers by cells' crush, the rest one curve. */
  const distorted = (amount: number, kindOf: number): string => (kindOf === 5 ? `crush=${num(16 - amount * 12, 1)}` : `distort=${num(amount * 0.35, 3)}`);
  if (drive) ledger.approx(v('filter.Drive type') === 5 ? 'as cells crushes bits' : 'one curve stands for its type', 'filter.Drive', 'filter.Drive type');

  const routing = v('filter.Routing');
  const wet = [...(routing < 1 ? mixed['Osc 1'] : []), ...(routing < 2 ? mixed['Osc 2'] : []), ...mixed.Noise];
  const dry = [...(routing >= 1 ? mixed['Osc 1'] : []), ...(routing >= 2 ? mixed['Osc 2'] : [])];
  // (a mix with nothing in it plays a voice at nothing: an instrument of cells has one)
  const silent = () => [`${say('none', `env=${envelope(1)} s=sine loop=C4`)} * 0`];

  // after the filter: the distortion, the chorus, the level
  const after: string[] = [];
  const distortion = v('fx.Distortion');
  if (distortion) {
    after.push(distorted(distortion / 127, v('fx.Dist type')));
    ledger.approx(v('fx.Dist type') === 5 ? 'as cells crushes bits' : 'one curve stands for its type', 'fx.Distortion', 'fx.Dist type', 'fx.Dist comp');
  }
  const chorus = v('fx.Chorus') / 127;
  if (chorus > 0.01) {
    const turn = say('wob', `ramp loop=.4 ${Array.from({ length: 24 }, (_, i) => num(0.5 + 0.5 * sine(i / 24), 3)).join(' ')}`);
    after.push(`delay=${num(chorus * 0.7, 3)} delaytime=.014...026 * ${turn} delayfeedback=0`);
    ledger.approx('one chorus at its level', 'fx.Chorus', 'fx.Chorus type', 'fx.Chorus rate', 'fx.Rate sync', 'fx.Feedback', 'fx.Mod depth', 'fx.Chorus delay');
  }
  for (const band of ['bass', 'mid', 'treble']) if (v(`fx.EQ ${band}`) !== 64) ledger.drop('no EQ is played', `fx.EQ ${band}`, `fx.EQ ${band} freq`);
  const loud = curve.levelGain(v('mixer.Pre FX')) * curve.levelGain(v('mixer.Post FX'));
  if (loud !== 1 && (drive || distortion)) ledger.approx('a level after the distortion, which it doesn’t drive', 'mixer.Pre FX');

  // one mix where it can be, the filter on it; a mix of its own before the filter where something is driven into it or passes it by
  let parts = wet.length ? wet : dry.length ? [] : silent();
  if (drive && parts.length) parts = [say('driven', `${distorted(drive / 127, v('filter.Drive type'))} [${parts.join(', ')}]`)];
  if (dry.length && parts.length) parts = [say('filtered', `${filter || `lpf=${TOP}`} [${parts.join(', ')}]`), ...dry];
  else parts = [...parts, ...dry];
  if (loud !== 1) parts = [`${say('sum', `[${parts.join(', ')}]`)} * ${num(loud)}`];
  const text = ['&patch from', ['&patch', ...(filter && !dry.length ? [filter] : []), ...after, `[${parts.join(', ')}]`].join(' '), ...lines].join('\n');
  return { text, ...ledger.close() };
}

/** The Circuit's patches as instruments of cells: what makes them heard on this computer. */
export const CIRCUIT_CELLS: Converter = {
  id: 'circuit-cells',
  version: CIRCUIT_CELLS_VERSION,
  format: 'syx',
  to: 'cells',
  convert(file, at) {
    const patch = readPatchSysex(file);
    return 'problem' in patch ? patch : circuitCells(patch.body, at);
  },
};
