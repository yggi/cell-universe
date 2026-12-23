/**
 * A microcell device's inputs as they stand (decision 195): how far each is pressed, how it is read and its range, and
 * what learning one is at, asked for over the configuration port (SysEx 36) while a page shows them; a route of them set,
 * taken off and kept (32, 34); and its bare pins, each an input beside the controls that set it. As yggi/microcell
 * `docs/control-protocol.md` @ 1b601e9 writes them; this package's own firmware, so its document is the vendor's
 * (decision 004). Pure.
 */
import type { Link } from '../sdk';
import type { Manifest, ManifestControl, ManifestRoute } from './manifest';
import { CMD, isReply, rd14, request } from './protocol';
import { encodeRoute, ROUTE_BYTES } from './routes';

/** One input now: how firmly it is pressed while held, how near a hand is while not (0 to 1), and what it was found to be. */
export interface InputNow {
  readonly value: number;
  readonly held: boolean;
  /** Its range was found by playing it. */
  readonly known: boolean;
  /** A press lowers its reading. */
  readonly falls: boolean;
  /** How it is read, by its place among its way control's options; none where it has no ways. */
  readonly way?: number;
  /** How far a firm press moves its reading, in percent of its rest. */
  readonly range: number;
}

export interface InputLearning {
  /** The input being learned, by its place; null where none is, or all of them. */
  readonly input: number | null;
  /** All of them are: where they rest, nothing touched. */
  readonly every: boolean;
  readonly phase: 'none' | 'hands-off' | 'touch';
  /** How the last one ended. */
  readonly result: 'none' | 'found' | 'nothing-felt' | 'stopped' | 'disturbed';
  /** How clearly a touch is felt so far, 0 to 1; how far it is where all are learned. */
  readonly clear: number;
}

export interface InputsNow {
  readonly inputs: readonly InputNow[];
  readonly learning: InputLearning;
}

const NONE = 0x7f;
const EVERY = 0x7e;
const PHASES = ['none', 'hands-off', 'touch'] as const;
const RESULTS = ['none', 'found', 'nothing-felt', 'stopped', 'disturbed'] as const;

export function readInputs(b: ArrayLike<number>): InputsNow | null {
  if (b[4] !== CMD.inputsReply || !isReply(CMD.inputsReply)(b)) return null;
  const count = b[5]!;
  const at = 6 + count * 5;
  if (b.length < at + 5) return null;
  const inputs = Array.from({ length: count }, (_, i): InputNow => {
    const p = 6 + i * 5;
    const flags = b[p + 1]!;
    const way = b[p + 2]!;
    return { value: b[p]! / 127, held: !!(flags & 1), known: !!(flags & 2), falls: !!(flags & 4), ...(way === NONE ? {} : { way }), range: rd14(b, p + 3) };
  });
  const learned = b[at]!;
  return {
    inputs,
    learning: {
      input: learned >= EVERY ? null : learned,
      every: learned === EVERY,
      phase: PHASES[b[at + 1]!] ?? 'none',
      result: RESULTS[b[at + 2]!] ?? 'none',
      clear: b[at + 3]! / 127,
    },
  };
}

/** How its inputs stand now; null where no answer came, or its firmware doesn't say. */
export const inputsNow = (link: Link, ms = 300): Promise<InputsNow | null> =>
  link.request(request(CMD.inputs), isReply(CMD.inputsReply), ms).then((b) => (b ? readInputs(b) : null));

const answered = (cmd: number) => (b: ArrayLike<number>) =>
  b.length >= 7 && [0xf0, 0x7d, 0x6d, 0x63].every((x, i) => b[i] === x) && (b[4] === CMD.ack || b[4] === CMD.nak) && b[5] === cmd;

/**
 * The route at `index` of its table set (one past its last adds one), or taken off where none is given, and its table
 * kept over a restart; null once it is, else why not.
 */
export async function setRoute(link: Link, m: Manifest, index: number, route: ManifestRoute | null, ms = 500): Promise<string | null> {
  const bytes = route ? encodeRoute(m, route) : [NONE, 0, 0, 0, 1, ...Array.from({ length: ROUTE_BYTES - 5 }, () => 0)];
  if (!bytes) return 'its firmware has no such input or control';
  for (const [cmd, body] of [
    [CMD.routeSet, [index, ...bytes]],
    [CMD.routesStore, []],
  ] as const) {
    const b = await link.request(request(cmd, ...body), answered(cmd), ms);
    if (!b) return 'it did not answer';
    if (b[4] === CMD.nak) return cmd === CMD.routeSet ? 'it did not take the route' : 'it did not keep the route';
  }
  return null;
}

/** A bare pin that plays what is wired to it: its place among the inputs, and the controls that set it. */
export interface Pin {
  readonly input: number;
  readonly source: string;
  readonly label: string;
  readonly plays: ManifestControl;
  readonly number: ManifestControl;
  readonly drum: ManifestControl;
  readonly channel: ManifestControl;
  readonly way: ManifestControl;
}

/** A device's bare pins (its inputs `pin.<n>` with their `pin<n>.` controls), in order; none where it has no such. */
export function pinsOf(m: Manifest): readonly Pin[] {
  return (m.inputs ?? []).flatMap((i, input) => {
    const n = /^pin\.(\d+)$/.exec(i.id)?.[1];
    const of = (what: string) => m.controls.find((c) => c.id === `pin${n}.${what}` && c.nrpn !== undefined);
    const [plays, number, drum, channel, way] = [of('plays'), of('number'), of('drum'), of('channel'), of('way')];
    return n && plays && number && drum && channel && way ? [{ input, source: i.id, label: i.label, plays, number, drum, channel, way }] : [];
  });
}

/** What `pins.learn` is set to for all of them, where they rest (one past its last pin); null where its firmware can't. */
export function learnEvery(m: Manifest): number | null {
  const c = m.controls.find((x) => x.id === 'pins.learn');
  const count = m.inputs?.length ?? 0;
  return c && count && c.hi > count ? count + 1 : null;
}

/** The CC of an instrument's first knob, on the channel it plays, and how many it may have. */
export const KNOB_CC = 70;
export const KNOBS = 8;

/** The route that moves a knob by a pin's pressure, where there is one: its place in the table, and which knob, from 0. */
export function knobRoute(
  routes: readonly (ManifestRoute | null)[],
  pin: Pick<Pin, 'source'>,
): { readonly index: number; readonly knob: number; readonly route: ManifestRoute } | null {
  const index = routes.findIndex((r) => r?.source === pin.source && r.target === 'cc' && typeof r.number === 'number' && r.number >= KNOB_CC && r.number < KNOB_CC + KNOBS);
  const route = routes[index];
  return route ? { index, knob: (route.number as number) - KNOB_CC, route } : null;
}

/** A pin's pressure to a knob: from where the knob stands (0 to 1) to its further end, on the channel it plays. */
export const pressureTo = (pin: Pick<Pin, 'source'>, channel: number, knob: number, from: number): ManifestRoute => ({
  source: pin.source,
  target: 'cc',
  channel,
  number: KNOB_CC + knob,
  lo: Math.min(1, Math.max(0, from)),
  hi: from > 0.5 ? 0 : 1,
});

/** What a program control says of a channel without an instrument of its own: it plays channel 1's. */
export const AS_CHANNEL_1 = 128;

/** The controls that give a channel its instrument, by channel: 1's its engine's own, the others' `ch<n>.program`. */
export function programControlsOf(m: Manifest): ReadonlyMap<number, ManifestControl> {
  const out = new Map<number, ManifestControl>();
  const first = m.controls.find((c) => c.id === 'cells.instrument');
  if (first) out.set(1, first);
  for (const c of m.controls) {
    const n = /^ch(\d+)\.program$/.exec(c.id)?.[1];
    if (n) out.set(Number(n), c);
  }
  return out;
}
