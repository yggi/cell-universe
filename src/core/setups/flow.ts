/**
 * What a setup's Net draws beyond its nodes and wires (cell-universe#282): what each USB cable carries, named;
 * what passes inside a device from its jacks in to its jacks out (its `through`, its mix, its effects, its recorder,
 * decisions 053 and 142); the settings the setup gives each device (its loads in order, its jacks' modes, the controls
 * bound, decisions 055, 074 and 129); what each part holds now (decisions 074 and 153); and which wires are lit, from
 * when something last passed on them. Pure: the graph, the page, the states and the times come in, words and keys go out.
 */
import type { Driver } from '../devices/driver';
import { modeOf, type Anchor } from '../devices/jacks';
import { programsOf } from '../devices/programs';
import { RECORDS_INTO_LIBRARY } from '../devices/flows';
import { partOfParameter, recalledBy, type ParameterState } from '../devices/state';
import { isHost, type SetupPage } from '../format/library';
import type { Node, Wire } from './setup';

/** How long a wire stays lit after a message passed on it, in ms: a note's blink seen, a clock's 24 a beat one glow. */
export const LIT_MS = 300;
/** An audio input counts as sounding while its peak is above this, in dBFS: over an interface's own hiss, under a quiet pad. */
export const SOUNDING_DB = -50;
/** A device's passages from jack to jack drawn each as its own line up to this many; more are one box (a mixer's matrix). */
export const THRU_SHOWN = 6;
/** The setting lines a device's settings node shows before it folds the rest into "N more". */
export const SETTINGS_SHOWN = 5;

/** A stream a USB cable carries one way: its signal, whether it goes to the computer, its channels where known. */
export interface UsbStream {
  readonly signal: 'midi' | 'audio' | 'clock';
  readonly toComputer: boolean;
  readonly channels?: number;
}

/** What a device's USB cable carries, each stream once, MIDI first, then audio, then the clock where the cable carries it. */
export function usbStreams(node: Node | undefined, wires: readonly Wire[], clock: boolean): UsbStream[] {
  const out: UsbStream[] = [];
  const at = (key: string | undefined): Anchor | undefined => (key ? node?.anchors.find((a) => a.key === key) : undefined);
  for (const signal of ['midi', 'audio'] as const)
    for (const w of wires.filter((x) => x.signal === signal)) {
      const toComputer = isHost(w.to);
      const channels = at(toComputer ? w.out : w.in)?.stream.channels;
      out.push({ signal, toComputer, ...(channels ? { channels } : {}) });
    }
  if (clock) out.push({ signal: 'clock', toComputer: !wires.some((w) => isHost(w.from) && w.signal === 'midi') });
  return out;
}

/** A USB cable's streams in a line, as its label reads left to right (the device, then the computer): `MIDI ⇄ · audio 6→ 2← · clock`. */
export function usbWords(streams: readonly UsbStream[]): string {
  const words: string[] = [];
  const midi = streams.filter((s) => s.signal === 'midi');
  if (midi.length === 2) words.push('MIDI ⇄');
  else if (midi.length === 1) words.push(`MIDI ${midi[0]!.toComputer ? '→' : '←'}`);
  const audio = streams.filter((s) => s.signal === 'audio');
  const counted = audio.some((s) => s.channels);
  if (audio.length === 2 && !counted) words.push('audio ⇄');
  else if (audio.length) words.push(`audio ${audio.map((s) => `${s.channels ?? ''}${s.toComputer ? '→' : '←'}`).join(' ')}`);
  if (streams.some((s) => s.signal === 'clock')) words.push('clock');
  return words.join(' · ');
}

/** What passes inside a device: a jack's signal on to another (`thru`), its mix, an effect, its recorder; its ends by stream key. */
export interface Passage {
  readonly kind: 'thru' | 'mix' | 'effect' | 'record';
  /** Its words in the node: `mix 8`, an effect's name, `rec 14`; a thru has none. */
  readonly label: string;
  readonly from: readonly string[];
  readonly to: readonly string[];
  /** Voices of its own it takes, where it is a mix (the Circuit Tracks' synths and drums). */
  readonly voices: number;
  /** Where it was read, as its driver says. */
  readonly seen: string;
}

/**
 * A device's passages as its driver declares them in the modes the setup uses (decisions 053 and 142), each end one of
 * its anchors; a passage none of whose ends it has (a jack in another mode) is left out. A device that declares
 * nothing passes nothing drawn: anything may pass it, and that is no line.
 */
export function insideOf(node: Node): Passage[] {
  const d = node.driver;
  const keys = new Set(node.anchors.map((a) => a.key));
  const has = (k: string) => keys.has(k);
  const out: Passage[] = [];
  const throughs = [...(d?.through ?? []), ...node.jacks.flatMap((j) => modeOf(j, node.modes[j.id]).through ?? [])];
  const seen = new Set<string>();
  const thru: Passage[] = [];
  for (const t of throughs) {
    const key = `${t.from}>${t.to}`;
    if (seen.has(key) || !has(t.from) || !has(t.to)) continue;
    seen.add(key);
    thru.push({ kind: 'thru', label: '', from: [t.from], to: [t.to], voices: 0, seen: t.seen });
  }
  // a mixer's every input to every bus is one box, not a line each
  if (thru.length > THRU_SHOWN) {
    const from = [...new Set(thru.flatMap((t) => t.from))];
    const to = [...new Set(thru.flatMap((t) => t.to))];
    out.push({ kind: 'thru', label: `thru ${thru.length}`, from, to, voices: 0, seen: `${thru.length} passages, ${from.length} in to ${to.length} out: ${thru[0]!.seen}` });
  } else out.push(...thru);
  if (d?.mix) {
    const from = [...new Set(d.mix.tracks.flatMap((t) => (t.stream && has(t.stream) ? [t.stream] : [])))];
    const to = d.mix.to.filter(has);
    if (to.length) out.push({ kind: 'mix', label: `mix ${d.mix.tracks.length}`, from, to, voices: d.mix.tracks.filter((t) => t.voice).length, seen: d.mix.seen });
  }
  for (const e of d?.effects ?? []) {
    const from = e.from.filter(has);
    const to = e.to.filter(has);
    if (from.length || to.length) out.push({ kind: 'effect', label: e.label, from, to, voices: 0, seen: e.seen });
  }
  if (d?.recorder && d.recorder.onto !== RECORDS_INTO_LIBRARY) {
    const onto = node.anchors.filter((a) => a.jack.id === d.recorder!.onto).map((a) => a.key);
    out.push({ kind: 'record', label: d.recorder.tracks ? `rec ${d.recorder.tracks}` : 'rec', from: [], to: onto, voices: 0, seen: d.recorder.seen });
  }
  return out;
}

/** A setting the setup gives a device, in a line: a load, a jack's mode, a control bound to it or from it. */
export interface SettingLine {
  readonly kind: 'load' | 'mode' | 'control';
  readonly words: string;
}

/** The slot a load recalls in its driver's words (`Patch 5`), else its number. */
function slotWords(d: Driver | undefined, part: string | undefined, slot: number): string {
  const p = d?.parameters?.find((x) => x.recalls && (part === undefined || partOfParameter(x) === part));
  const label = p?.domain.kind === 'choice' ? p.domain.choices.find((c) => c.from === slot)?.label : undefined;
  return `${p?.name ?? 'slot'} ${label ?? slot + 1}`;
}

/**
 * The settings a setup gives a device, as its node lists them: its loads in the order they are sent, then its jacks'
 * modes where not their first, then the controls bound from it (a controller) or to it (an instrument).
 */
export function settingLines(
  node: Node,
  setup: Pick<SetupPage, 'loads' | 'controls'>,
  title: (page: string) => string,
  partTitle: (part: string) => string = (p) => p,
  drawn: (node: string) => boolean = () => false,
  named: (device: string, c: { readonly channel: number; readonly cc: number }) => string | undefined = () => undefined,
): SettingLine[] {
  const out: SettingLine[] = [];
  const loads = (setup.loads ?? []).filter((l) => l.device === node.id);
  loads.forEach((l, i) => {
    const what = [l.slot !== undefined ? slotWords(node.driver, l.part, l.slot) : '', l.preset ? title(l.preset) : ''].filter(Boolean).join(', then ');
    // a slot names its part already (`Synth 1 patch 5`); a preset alone says whose
    const whose = l.part && l.slot === undefined ? `${partTitle(l.part)}: ` : '';
    out.push({ kind: 'load', words: `${loads.length > 1 ? `${i + 1}. ` : ''}${whose}${what || 'nothing'}` });
  });
  for (const j of node.jacks)
    if (j.modes.length > 1 && node.modes[j.id] && node.modes[j.id] !== j.modes[0]!.id) out.push({ kind: 'mode', words: `${j.label} as ${modeOf(j, node.modes[j.id]).label}` });
  for (const c of setup.controls ?? []) {
    // bound between two nodes, the controller's line says it and a dotted wire leads to the instrument
    if (c.to === node.id && drawn(c.from)) continue;
    if (c.from === node.id) out.push({ kind: 'control', words: `${named(c.from, c) ?? `CC ${c.cc} ch ${c.channel}`} → ${title(c.to)}${c.voice ? ` ${c.voice}` : ''} ${c.knob}` });
    else if (c.to === node.id) out.push({ kind: 'control', words: `${c.voice ? `${c.voice} ` : ''}${c.knob} ← ${named(c.from, c) ?? `CC ${c.cc}`}, ${title(c.from)}` });
  }
  return out;
}

/** The lines a settings node shows, and how many it folds. */
export function foldSettings<L>(lines: readonly L[], shown = SETTINGS_SHOWN): { readonly shown: readonly L[]; readonly more: number } {
  return lines.length <= shown ? { shown: lines, more: 0 } : { shown: lines.slice(0, shown - 1), more: lines.length - shown + 1 };
}

/** A part's program as known now: its words, how it was known, and whether a value it recalls changed since. */
export interface PartHolds {
  readonly part: string;
  readonly label: string;
  readonly words: string;
  readonly edited: boolean;
}

/** What each part of a device holds now, by its programs (decision 153) and its state's values (074): a part known, a line. */
export function partsHold(d: Driver | undefined, state: ParameterState, channels: Readonly<Record<string, number>>): PartHolds[] {
  if (!d?.parameters?.length) return [];
  return programsOf(d.parameters, channels).flatMap((s): PartHolds[] => {
    const known = state.values[s.id];
    if (!known) return [];
    const words = s.values.find((v) => v.value === known.value)?.label ?? String(known.value + 1);
    const edited = d.parameters!.some(
      (p) => p.id !== s.id && recalledBy(s.parameter, p) && !!state.values[p.id] && state.values[p.id]!.at > known.at && state.values[p.id]!.how !== 'assumed',
    );
    return [{ part: s.part, label: s.label, words, edited }];
  });
}

/** When something last passed one way on a device's USB, by `performance.now()`'s clock: to the computer (`rx`) and from it (`tx`). */
export interface Passed {
  readonly rx?: number | undefined;
  readonly tx?: number | undefined;
}

/**
 * The wires lit now: a USB MIDI wire while a message passed its way within `LIT_MS`, an audio wire into the computer
 * while the input it enters sounds over `SOUNDING_DB`. Only what the app sees passing is lit, never what is inferred.
 */
export function litWires(
  wires: readonly Wire[],
  now: number,
  passed: (device: string) => Passed | undefined,
  sounding: (input: string) => boolean,
  lit = LIT_MS,
): ReadonlySet<string> {
  const out = new Set<string>();
  const recent = (t: number | undefined) => t !== undefined && now - t <= lit;
  for (const w of wires) {
    if (w.signal === 'midi' && w.via === 'usb') {
      const toComputer = isHost(w.to);
      const p = passed(toComputer ? w.from : w.to);
      if (recent(toComputer ? p?.rx : p?.tx)) out.add(w.key);
    } else if (w.signal === 'audio' && isHost(w.to) && sounding(w.port ?? w.from)) out.add(w.key);
  }
  return out;
}

/** A meter's peak (0 to 1) in dBFS. */
export const levelDb = (peak: number): number => (peak > 0 ? 20 * Math.log10(peak) : -Infinity);
