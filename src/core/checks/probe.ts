/**
 * The probe (decisions 098 and 099): a setup's audio routing found by playing its devices and listening on every track
 * of every input the computer has, and, where a mixer's driver declares it (`MixerSpec`), by setting the mixer too.
 *
 * 1. **Inputs**: every strip heard, its sends off; each source played once. A track that rises hears it.
 * 2. **Sends**: one send at a time raised on one strip a source owns; the other tracks that rise are where the send
 *    returns, the strip's own rising over what it held alone a send that comes back to itself.
 * 3. **Pre or post**: that strip's level off and its send up; a return still heard is a send taken before the fader.
 *
 * What it found is a map: each source and where it is heard, each strip's sources and the one they pass through, each
 * send's returns. From the map: the loops (a send raised on a strip it returns to), the routes to propose, and a
 * comparison with a map kept before. Pure: steps out, observations in.
 */
import { heard } from '../setups/listen';
import { hearingValues, silentValues, type MixerSpec } from '../devices/mixer';
import type { Route } from '../format/library';
import { resultOf, type CheckLine, type CheckResult } from './tiers';

export const PROBE_BOUNDS = {
  /** Sources played in one probe. */
  sources: 12,
  /** ms a probe's note is held. */
  noteMs: 600,
  /** ms a whole probe takes at most. */
  totalMs: 180_000,
} as const;

/** How far a strip's own level must rise over what it held alone for its send to be taken as returning to it, dB. */
export const SELF_RISE = 3;

/** A track of an input the computer hears: by its device's page and the track's name; the mixer's strip it is, where it is one. */
export interface ProbeTap {
  readonly id: string;
  readonly device: string;
  readonly label: string;
  /** The jack it carries, by its driver's id (`TrackSpec.jack`). */
  readonly jack?: string;
  readonly strip?: number;
}

/** A device the probe can play: its page, its title, and whether audio can pass through it (its driver declares an audio input), where known. */
export interface ProbeSource {
  readonly id: string;
  readonly label: string;
  readonly takesInput?: boolean;
}

export type ProbeStep =
  | { readonly kind: 'set'; readonly values: Readonly<Record<string, number>>; readonly says: string }
  | {
      readonly kind: 'play';
      readonly source: string;
      /** What it finds: `input`, `send:<send>:<strip>` or `point:<send>:<strip>`. */
      readonly tag: string;
      readonly says: string;
      /** The send this play raised, which the feedback guard lowers at once if it runs away. */
      readonly raised?: { readonly send: string; readonly strip: number };
    };

/** What a tap held in the moment before a play, and the loudest while it sounded, dBFS. */
export interface TapHeard {
  readonly tap: string;
  readonly before: number;
  readonly peak: number;
}

export interface Observation {
  readonly tag: string;
  readonly source: string;
  readonly heard: readonly TapHeard[];
}

export interface StripMap {
  readonly strip: number;
  readonly tap: string;
  /** The sources heard on it. */
  readonly sources: readonly string[];
  /** The one of them the others pass through, where it can be told; `shared` when more than one could be. */
  readonly via?: string;
  readonly shared?: boolean;
}

export interface SendMap {
  readonly send: string;
  /** The strip it was raised on, and the taps it returned on. */
  readonly from: number;
  readonly returns: readonly string[];
  /** Whether it came back on the strip it was raised on: a loop as it stands. */
  readonly self: boolean;
  /** Taken before or after the strip's fader, where the probe found out. */
  readonly point?: 'pre' | 'post';
}

export interface RoutingMap {
  /** Each source, the taps it was heard on. */
  readonly heard: Readonly<Record<string, readonly string[]>>;
  readonly strips: readonly StripMap[];
  readonly sends: readonly SendMap[];
  /** Sources heard nowhere. */
  readonly silent: readonly string[];
}

const heardOn = (o: Observation): string[] => o.heard.filter((h) => heard(h.before, h.peak)).map((h) => h.tap);

/** The first phase: every strip heard and its sends off (where there is a mixer), then each source played once. */
export function inputSteps(mixer: MixerSpec | undefined, sources: readonly ProbeSource[]): ProbeStep[] {
  const out: ProbeStep[] = [];
  if (mixer) out.push({ kind: 'set', values: hearingValues(mixer), says: 'Every strip heard, every send off' });
  for (const s of sources.slice(0, PROBE_BOUNDS.sources)) out.push({ kind: 'play', source: s.id, tag: 'input', says: `${s.label} played` });
  return out;
}

/** The strip each source owns alone: a strip heard for one source only, the first of its own. */
function owned(map: RoutingMap): Map<number, string> {
  const out = new Map<number, string>();
  for (const s of map.strips) if (s.sources.length === 1) out.set(s.strip, s.sources[0]!);
  return out;
}

/** The second phase: each send raised on one strip a source owns alone, that source played; the strips heard again after. */
export function sendSteps(mixer: MixerSpec, map: RoutingMap, sources: readonly ProbeSource[]): ProbeStep[] {
  const own = owned(map);
  const out: ProbeStep[] = [];
  const label = (id: string) => sources.find((s) => s.id === id)?.label ?? id;
  for (const send of mixer.sends) {
    const strip = mixer.strips.find((s) => own.has(s.n) && s.sends[send.id]);
    if (!strip) continue;
    const source = own.get(strip.n)!;
    out.push({ kind: 'set', values: { ...hearingValues(mixer), [strip.sends[send.id]!]: mixer.probe }, says: `${send.label} raised on ${strip.label}` });
    out.push({ kind: 'play', source, tag: `send:${send.id}:${strip.n}`, says: `${label(source)} played into ${send.label}`, raised: { send: send.id, strip: strip.n } });
  }
  if (out.length) out.push({ kind: 'set', values: hearingValues(mixer), says: 'Every send off again' });
  return out;
}

/** The third phase: for each send that returned, its strip's level off and the send up, the source played: heard, the send is pre-fader. */
export function pointSteps(mixer: MixerSpec, map: RoutingMap, sources: readonly ProbeSource[]): ProbeStep[] {
  const own = owned(map);
  const out: ProbeStep[] = [];
  const label = (id: string) => sources.find((s) => s.id === id)?.label ?? id;
  for (const s of map.sends) {
    if (!s.returns.length || s.self) continue;
    const strip = mixer.strips.find((x) => x.n === s.from);
    const source = own.get(s.from);
    if (!strip || !source || !strip.sends[s.send]) continue;
    out.push({
      kind: 'set',
      values: { ...hearingValues(mixer), [strip.level]: mixer.off, [strip.sends[s.send]!]: mixer.probe },
      says: `${strip.label}'s fader down, its ${mixer.sends.find((x) => x.id === s.send)?.label ?? s.send} up`,
    });
    out.push({ kind: 'play', source, tag: `point:${s.send}:${s.from}`, says: `${label(source)} played with its fader down`, raised: { send: s.send, strip: s.from } });
  }
  if (out.length) out.push({ kind: 'set', values: hearingValues(mixer), says: 'Every fader up again, every send off' });
  return out;
}

/** The mixer left as the probe found nothing: every level and send off, the rest neutral. */
export const closingValues = (mixer: MixerSpec): Record<string, number> => silentValues(mixer);

/** What the observations so far say, as a map. */
export function routingMapOf(o: { readonly taps: readonly ProbeTap[]; readonly sources: readonly ProbeSource[]; readonly observations: readonly Observation[] }): RoutingMap {
  const inputs = o.observations.filter((x) => x.tag === 'input');
  const heardBy: Record<string, string[]> = {};
  for (const x of inputs) heardBy[x.source] = [...new Set([...(heardBy[x.source] ?? []), ...heardOn(x)])];
  const silent = inputs.filter((x) => !heardBy[x.source]?.length).map((x) => x.source);

  const strips: StripMap[] = [];
  for (const t of o.taps) {
    if (t.strip === undefined) continue;
    const on = Object.keys(heardBy).filter((s) => heardBy[s]!.includes(t.id));
    if (!on.length) continue;
    if (on.length === 1) {
      strips.push({ strip: t.strip, tap: t.id, sources: on });
      continue;
    }
    // more than one source on a strip: the one that takes an input is what the others pass through
    const takes = (id: string) => o.sources.find((s) => s.id === id)?.takesInput;
    const sure = on.filter((s) => takes(s) === true);
    const may = on.filter((s) => takes(s) !== false);
    const via = sure.length === 1 ? sure[0] : may.length === 1 ? may[0] : undefined;
    strips.push({ strip: t.strip, tap: t.id, sources: on, ...(via ? { via } : { shared: true }) });
  }

  // what each source's strip held alone, so a send coming back to its own strip shows as a rise over it
  const alone = (source: string, tap: string) => inputs.find((x) => x.source === source)?.heard.find((h) => h.tap === tap)?.peak ?? -Infinity;
  const sends: SendMap[] = [];
  for (const x of o.observations) {
    const m = /^send:(.+):(\d+)$/.exec(x.tag);
    if (!m) continue;
    const from = Number(m[2]);
    const own = o.taps.find((t) => t.strip === from)?.id;
    const rose = heardOn(x).filter((t) => t !== own && !(heardBy[x.source] ?? []).includes(t));
    const mine = own ? x.heard.find((h) => h.tap === own) : undefined;
    const self = !!(own && mine && mine.peak - alone(x.source, own) >= SELF_RISE);
    const point = o.observations.find((y) => y.tag === `point:${m[1]}:${from}`);
    sends.push({
      send: m[1]!,
      from,
      returns: rose,
      self,
      ...(point ? { point: heardOn(point).some((t) => rose.includes(t)) ? ('pre' as const) : ('post' as const) } : {}),
    });
  }
  return { heard: heardBy, strips, sends, silent };
}

/** The loops the map knows: a send raised on a strip it returns to, or that returned to its own. */
export function loopsOf(map: RoutingMap, taps: readonly ProbeTap[]): { readonly send: string; readonly strip: number }[] {
  const out: { send: string; strip: number }[] = [];
  for (const s of map.sends) {
    if (s.self) out.push({ send: s.send, strip: s.from });
    for (const r of s.returns) {
      const strip = taps.find((t) => t.id === r)?.strip;
      if (strip !== undefined && !out.some((l) => l.send === s.send && l.strip === strip)) out.push({ send: s.send, strip });
    }
  }
  return out;
}

/**
 * The loops a mixer's values would close: a strip sending into a send whose return comes back, by any number of sends
 * and returns, to that strip. Each as the strips it passes, in order, and the sends between them.
 */
export function loopsIn(
  mixer: MixerSpec,
  map: RoutingMap,
  taps: readonly ProbeTap[],
  values: Readonly<Record<string, number>>,
): { readonly strips: number[]; readonly sends: string[] }[] {
  const stripOf = (tap: string) => taps.find((t) => t.id === tap)?.strip;
  // an edge from a strip to each strip its raised sends return on
  const edges = new Map<number, { to: number; send: string }[]>();
  for (const st of mixer.strips)
    for (const [send, id] of Object.entries(st.sends)) {
      if (!((values[id] ?? mixer.off) > mixer.off)) continue;
      for (const s of map.sends.filter((x) => x.send === send)) {
        const back = [...s.returns.map(stripOf), ...(s.self ? [s.from] : [])].filter((n): n is number => n !== undefined);
        for (const to of back) edges.set(st.n, [...(edges.get(st.n) ?? []), { to, send }]);
      }
    }
  const found: { strips: number[]; sends: string[] }[] = [];
  const seen = new Set<string>();
  const walk = (at: number, path: number[], via: string[]) => {
    for (const e of edges.get(at) ?? []) {
      const i = path.indexOf(e.to);
      if (i >= 0) {
        const strips = path.slice(i);
        const key = [...strips].sort().join(',');
        if (!seen.has(key)) (seen.add(key), found.push({ strips, sends: [...via.slice(i), e.send] }));
      } else if (path.length < mixer.strips.length) walk(e.to, [...path, e.to], [...via, e.send]);
    }
  };
  for (const n of edges.keys()) walk(n, [n], []);
  return found;
}

/**
 * The routes the map shows, as a setup's page would declare them, leaving out those it has: each source into the strip
 * it owns, a source into the one it passes through, a send into the device it returns through; and the source into
 * another interface's track it was heard on; a send that came back on its own strip, into what plays there.
 */
export function proposedRoutes(
  map: RoutingMap,
  o: {
    readonly taps: readonly ProbeTap[];
    readonly mixer?: { readonly device: string; readonly spec: MixerSpec };
    readonly has: readonly Pick<Route, 'from' | 'to' | 'signal'>[];
  },
): Route[] {
  const out: Route[] = [];
  const add = (r: Route) => {
    if (r.from === r.to) return;
    if ([...o.has, ...out].some((x) => x.from === r.from && x.to === r.to && x.signal === r.signal)) return;
    out.push(r);
  };
  const tap = (id: string) => o.taps.find((t) => t.id === id);
  for (const s of map.strips) {
    const t = tap(s.tap)!;
    const owner = s.sources.length === 1 ? s.sources[0] : s.via;
    if (owner) add({ from: owner, to: t.device, signal: 'audio', ...(t.jack ? { in: t.jack } : {}) });
    if (s.via)
      for (const other of s.sources)
        if (other !== s.via && !map.strips.some((x) => x.sources.length === 1 && x.sources[0] === other)) add({ from: other, to: s.via, signal: 'audio' });
  }
  // a track heard on an input that is no mixer's strip: the source cabled there, unless the track is its own USB audio
  for (const [source, taps] of Object.entries(map.heard))
    for (const id of taps) {
      const t = tap(id);
      if (!t || t.strip !== undefined || t.device === source) continue;
      if (o.taps.filter((x) => x.device === t.device).length > 1 && !t.jack) continue;
      add({ from: source, to: t.device, signal: 'audio', ...(t.jack ? { in: t.jack } : {}) });
    }
  if (o.mixer)
    for (const s of map.sends) {
      const send = o.mixer.spec.sends.find((x) => x.id === s.send);
      // back on its own strip: through what plays there
      const own = s.self ? map.strips.find((x) => x.strip === s.from) : undefined;
      const mine = own?.via ?? (own?.sources.length === 1 ? own.sources[0] : undefined);
      if (mine) add({ from: o.mixer.device, to: mine, signal: 'audio', ...(send?.jack ? { out: send.jack } : {}) });
      for (const r of s.returns) {
        const strip = map.strips.find((x) => x.tap === r);
        const through = strip?.via ?? (strip?.sources.length === 1 ? strip.sources[0] : undefined);
        if (through) add({ from: o.mixer.device, to: through, signal: 'audio', ...(send?.jack ? { out: send.jack } : {}) });
      }
    }
  return out;
}

/** The map in words, a check's lines: where each source is heard, what passes through what, each send's returns and loops. */
export function routingLines(map: RoutingMap, o: { readonly taps: readonly ProbeTap[]; readonly title: (id: string) => string; readonly mixer?: MixerSpec }): CheckLine[] {
  const lines: CheckLine[] = [];
  const tapWords = (id: string) => {
    const t = o.taps.find((x) => x.id === id);
    return t ? `${o.title(t.device)} ${t.label}` : id;
  };
  const sendLabel = (id: string) => o.mixer?.sends.find((s) => s.id === id)?.label ?? id;
  for (const s of map.silent) lines.push({ verdict: 'warn', says: `${o.title(s)} was played and heard nowhere.` });
  for (const [s, taps] of Object.entries(map.heard)) if (taps.length) lines.push({ verdict: 'clear', says: `${o.title(s)} is heard on ${taps.map(tapWords).join(', ')}.` });
  for (const st of map.strips) {
    if (st.via) {
      const others = st.sources.filter((x) => x !== st.via).map(o.title);
      lines.push({ verdict: 'clear', says: `${others.join(' and ')} play${others.length === 1 ? 's' : ''} through ${o.title(st.via)}.` });
    } else if (st.shared) lines.push({ verdict: 'look', says: `${st.sources.map(o.title).join(' and ')} share ${tapWords(st.tap)}: one plays through another; declare which.` });
  }
  for (const s of map.sends) {
    const label = sendLabel(s.send);
    if (s.self) lines.push({ verdict: 'warn', says: `${label} from CH ${s.from} comes back on CH ${s.from} itself: a feedback loop as it stands.` });
    if (s.returns.length)
      lines.push({
        verdict: 'clear',
        says: `${label} returns on ${s.returns.map(tapWords).join(', ')}${s.point ? `, taken ${s.point === 'pre' ? 'before' : 'after'} the fader` : ''}.`,
      });
    else if (!s.self) lines.push({ verdict: 'look', says: `${label} from CH ${s.from} came back on nothing the computer hears.` });
  }
  for (const l of loopsOf(map, o.taps).filter((l) => !map.sends.some((s) => s.self && s.send === l.send && s.from === l.strip)))
    lines.push({ verdict: 'look', says: `Raising ${sendLabel(l.send)} on CH ${l.strip} would feed back: ${sendLabel(l.send)} returns there.` });
  return lines;
}

/** The routing evaluated, as a check's result. */
export const routingEvaluated = (map: RoutingMap, o: Parameters<typeof routingLines>[1]): CheckResult => resultOf('routing', 'evaluate', routingLines(map, o));

/** A map now against one kept: each source heard where it was, and nothing of it moved or gone. */
export function routingVerified(was: RoutingMap, now: RoutingMap, o: { readonly taps: readonly ProbeTap[]; readonly title: (id: string) => string }): CheckResult {
  const lines: CheckLine[] = [];
  const tapWords = (id: string) => {
    const t = o.taps.find((x) => x.id === id);
    return t ? `${o.title(t.device)} ${t.label}` : id;
  };
  for (const [source, taps] of Object.entries(was.heard)) {
    const here = now.heard[source];
    if (!here) {
      lines.push({ verdict: 'look', says: `${o.title(source)} was not played this time.` });
      continue;
    }
    const gone = taps.filter((t) => !here.includes(t));
    const added = here.filter((t) => !taps.includes(t));
    if (!here.length) lines.push({ verdict: 'warn', says: `${o.title(source)} is heard nowhere; it was on ${taps.map(tapWords).join(', ')}.` });
    else if (gone.length || added.length)
      lines.push({
        verdict: 'warn',
        says: `${o.title(source)} moved: ${gone.length ? `no longer on ${gone.map(tapWords).join(', ')}` : ''}${gone.length && added.length ? '; ' : ''}${added.length ? `now on ${added.map(tapWords).join(', ')}` : ''}.`,
      });
    else lines.push({ verdict: 'clear', says: `${o.title(source)} is where it was: ${here.map(tapWords).join(', ')}.` });
  }
  return resultOf('routing', 'verify', lines);
}

/** How long a probe's steps take: a play its silence, note, ring and latency; a set a moment to land. */
export const probeMs = (steps: readonly ProbeStep[], playMs: number): number => steps.reduce((t, s) => t + (s.kind === 'play' ? playMs : 100), 0);

/**
 * The feedback guard (decision 098, §3): after a note is let go, a tap that grows `rise` dB over what it held at the
 * release, or stays within 2 dB of it for `holdMs`, above `floor`, is feeding back. Fed each tap's level as time goes.
 */
export class FeedbackGuard {
  readonly rise: number;
  readonly holdMs: number;
  readonly floor: number;
  #at = 0;
  #from: Record<string, number> = {};

  constructor(o: { readonly rise?: number; readonly holdMs?: number; readonly floor?: number } = {}) {
    this.rise = o.rise ?? 6;
    this.holdMs = o.holdMs ?? 800;
    this.floor = o.floor ?? -40;
  }

  /** The note let go at `at` ms, each tap at its level then. */
  released(at: number, levels: Readonly<Record<string, number>>): void {
    this.#at = at;
    this.#from = { ...levels };
  }

  /** The taps running away at `at` ms, from their levels now. */
  feed(at: number, levels: Readonly<Record<string, number>>): string[] {
    const out: string[] = [];
    for (const [tap, db] of Object.entries(levels)) {
      const was = this.#from[tap];
      if (was === undefined || !(db > this.floor)) continue;
      if (db >= was + this.rise || (at - this.#at >= this.holdMs && db >= was - 2)) out.push(tap);
    }
    return out;
  }
}
