/**
 * The library's version 8 (decision 184, `docs/format.md`): what plays sound kept as parts, chains and a mix. A part is a
 * named slot where events become sound (a score's `track:channel`, or a live source's `from`), a chain fills it (event
 * processors, an instrument or layers of chains, audio processors), the mix is where chains end (a strip each, a setup's
 * main chain). Read from and written to a page's frontmatter here; turned into today's performances' voicings and a
 * setup's crossings by `voicingsOf` and `crossingsOf`, and back. Pure, importing nothing of the library's reader.
 */
import type { YamlValue } from './yaml';

/** This computer, as a part's source or an instrument's `to` (version 7's `browser`). */
const HOST = 'computer';

/** At most, a chain's event processors and its audio processors, a setup's main chain's (decisions 180, 183). */
export const STAGE_MOST = 3;
/** Layers in an instrument's place, at least and at most, and how deep they nest. */
export const LAYERS_LEAST = 2;
export const LAYERS_MOST = 8;
export const LAYERS_DEEP = 4;

/** What a chain's events sound on: an instrument's page, a device (its voice, or a channel), or this computer. */
export interface PlayInstrument {
  readonly to: string;
  readonly voice?: string;
  readonly channel?: number | readonly number[];
  readonly transpose?: number;
  readonly knobs?: Readonly<Record<string, number>>;
  readonly chosen?: Readonly<Record<string, number | string>>;
}

/** Events, then an instrument or layers, then audio; a page of kind `chain` where it is named by a link (`page`). */
export interface PlayChain {
  readonly events: readonly string[];
  readonly instrument?: PlayInstrument;
  readonly layers?: readonly PlayChain[];
  readonly audio: readonly string[];
  /** The chain's page, where the part names one by a link rather than writing it inline. */
  readonly page?: string;
}

/** A named slot where events become sound: a score's part, or a live one from a device or this computer. */
export interface PlayPart {
  readonly part?: string;
  readonly from?: string;
  /** A live part's: the channel its notes are taken from, 0 or absent every one, or a list. */
  readonly channel?: number | readonly number[];
  readonly score?: string;
  readonly name?: string;
  readonly chain?: PlayChain;
  readonly sweeps?: YamlValue;
}

export interface Strip {
  readonly part: string;
  readonly level?: number;
  readonly pan?: number;
  readonly mute?: boolean;
  readonly solo?: boolean;
}

export interface PlayMix {
  readonly strips: readonly Strip[];
  readonly main: readonly string[];
}

type Linked = (text: string) => string | undefined;
type Map_ = { readonly [key: string]: YamlValue };
const isMap = (v: unknown): v is Map_ => !!v && typeof v === 'object' && !Array.isArray(v);
const WORD = /^[A-Za-z]\w*$/;
const PART = /^\d+:\d+$/;
const share = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 1000) / 1000;

/** A channel as written: 0, 1 to 16, or a list of 1 to 16 (one is the bare number); undefined where it can't be read. */
export function channelOf(v: unknown): number | readonly number[] | undefined {
  const ch = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 16 ? x : undefined);
  if (v === 0) return 0;
  if (typeof v === 'number') return ch(v);
  if (!Array.isArray(v)) return undefined;
  const set = [...new Set(v.map(ch).filter((x): x is number => x !== undefined))].sort((a, b) => a - b);
  return set.length === 0 ? undefined : set.length === 1 ? set[0] : set;
}

const links = (v: unknown, linked: Linked): string[] =>
  (Array.isArray(v) ? v : [])
    .map((x) => (typeof x === 'string' ? linked(x) : undefined))
    .filter((x): x is string => x !== undefined)
    .slice(0, STAGE_MOST);

function instrumentOf(v: unknown, linked: Linked): PlayInstrument | undefined {
  if (!isMap(v)) return undefined;
  const to = v.to === HOST ? HOST : typeof v.to === 'string' ? linked(v.to) : undefined;
  if (to === undefined) return undefined;
  const knobs: Record<string, number> = {};
  if (isMap(v.knobs)) for (const [k, x] of Object.entries(v.knobs)) if (WORD.test(k) && typeof x === 'number' && Number.isFinite(x)) knobs[k] = share(x);
  const chosen: Record<string, number | string> = {};
  if (isMap(v.chosen))
    for (const [k, x] of Object.entries(v.chosen)) {
      if (!WORD.test(k)) continue;
      if (typeof x === 'number' && Number.isInteger(x)) chosen[k] = x;
      else if (typeof x === 'string' && x.trim() && x.length <= 64) chosen[k] = /^\d+$/.test(x.trim()) ? Number(x.trim()) : x.trim();
    }
  const channel = v.channel === undefined ? undefined : channelOf(v.channel);
  const t = typeof v.transpose === 'number' && Number.isFinite(v.transpose) ? Math.max(-48, Math.min(48, Math.round(v.transpose))) : 0;
  return {
    to,
    ...(typeof v.voice === 'string' && /^[\w:.-]+$/.test(v.voice) ? { voice: v.voice } : {}),
    ...(channel !== undefined ? { channel } : {}),
    ...(t ? { transpose: t } : {}),
    ...(Object.keys(knobs).length ? { knobs } : {}),
    ...(Object.keys(chosen).length ? { chosen } : {}),
  };
}

/**
 * A chain as written, inline (a map) or a link to a page of kind `chain` (`chainPage` gives that page's frontmatter, where
 * it can be had): its stages each kept to their most, layers to theirs and to `LAYERS_DEEP` deep, a loop of chain pages
 * cut where it returns. Undefined where it has neither an instrument nor layers.
 */
export function chainOf(
  v: unknown,
  linked: Linked,
  chainPage: (page: string) => Map_ | undefined = () => undefined,
  depth = 0,
  seen: readonly string[] = [],
): PlayChain | undefined {
  if (depth >= LAYERS_DEEP) return undefined;
  if (typeof v === 'string') {
    const page = linked(v);
    if (page === undefined || seen.includes(page)) return undefined;
    const fm = chainPage(page);
    const c = fm ? chainOf(fm, linked, chainPage, depth, [...seen, page]) : undefined;
    return c ? { ...c, page } : undefined;
  }
  if (!isMap(v)) return undefined;
  const instrument = instrumentOf(v.instrument, linked);
  const layers = instrument
    ? undefined
    : (Array.isArray(v.layers) ? v.layers : [])
        .map((l) => chainOf(l, linked, chainPage, depth + 1, seen))
        .filter((l): l is PlayChain => l !== undefined)
        .slice(0, LAYERS_MOST);
  if (!instrument && (!layers || layers.length < LAYERS_LEAST)) return undefined;
  return { events: links(v.events, linked), ...(instrument ? { instrument } : { layers: layers! }), audio: links(v.audio, linked) };
}

/** A play's or a setup's `parts` as written: those that can be read, a part either a score's (`part`) or a live one (`from`). */
export function partsOf(v: unknown, linked: Linked, chainPage?: (page: string) => Map_ | undefined): PlayPart[] {
  const out: PlayPart[] = [];
  for (const p of Array.isArray(v) ? v : []) {
    if (!isMap(p)) continue;
    const part = typeof p.part === 'string' && PART.test(p.part) ? p.part : undefined;
    const from = p.from === HOST ? HOST : typeof p.from === 'string' ? linked(p.from) : undefined;
    if ((part === undefined) === (from === undefined)) continue;
    const chain = p.chain === undefined ? undefined : chainOf(p.chain, linked, chainPage);
    const channel = from !== undefined && p.channel !== undefined ? channelOf(p.channel) : undefined;
    const score = part !== undefined && typeof p.score === 'string' ? linked(p.score) : undefined;
    out.push({
      ...(part !== undefined ? { part } : { from: from! }),
      ...(channel !== undefined ? { channel } : {}),
      ...(score !== undefined ? { score } : {}),
      ...(typeof p.name === 'string' && p.name.trim() ? { name: p.name.trim() } : {}),
      ...(chain ? { chain } : {}),
      ...(part !== undefined && isMap(p.sweeps) ? { sweeps: p.sweeps } : {}),
    });
  }
  return out;
}

/** A part's name in the mix: its own, else its score part, its source's page, or `computer`. */
export const partName = (p: PlayPart): string => p.name ?? p.part ?? p.from ?? HOST;

/** A mix as written: strips that can be read (a level 0 to 1, a pan -1 to 1), and a main chain of up to three; none, none. */
export function mixOf(v: unknown, linked: Linked): PlayMix | undefined {
  if (!isMap(v)) return undefined;
  const strips: Strip[] = [];
  for (const s of Array.isArray(v.strips) ? v.strips : []) {
    if (!isMap(s) || typeof s.part !== 'string' || !s.part || strips.some((x) => x.part === s.part)) continue;
    const num = (x: unknown, lo: number, hi: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(Math.max(lo, Math.min(hi, x)) * 1000) / 1000 : undefined);
    const level = num(s.level, 0, 1);
    const pan = num(s.pan, -1, 1);
    strips.push({
      part: s.part,
      ...(level !== undefined ? { level } : {}),
      ...(pan !== undefined ? { pan } : {}),
      ...(s.mute === true ? { mute: true } : {}),
      ...(s.solo === true ? { solo: true } : {}),
    });
  }
  const main = links(v.main, linked);
  return strips.length || main.length ? { strips, main } : undefined;
}

const linkTo = (page: string) => `[[${page}]]`;
const end = (n: string) => (n === HOST ? HOST : linkTo(n));
const channelYaml = (c: number | readonly number[]): YamlValue => (typeof c === 'number' ? c : [...c]);

/** An instrument as a page writes it. */
export function instrumentYaml(i: PlayInstrument): { [key: string]: YamlValue } {
  return {
    to: end(i.to),
    ...(i.voice ? { voice: i.voice } : {}),
    ...(i.channel !== undefined ? { channel: channelYaml(i.channel) } : {}),
    ...(i.transpose ? { transpose: i.transpose } : {}),
    ...(i.knobs && Object.keys(i.knobs).length ? { knobs: { ...i.knobs } } : {}),
    ...(i.chosen && Object.keys(i.chosen).length ? { chosen: { ...i.chosen } } : {}),
  };
}

/** A chain as a page writes it: its link where it is a page's, else whole. */
export function chainYaml(c: PlayChain, whole = false): YamlValue {
  if (c.page && !whole) return linkTo(c.page);
  return {
    ...(c.events.length ? { events: c.events.map(linkTo) } : {}),
    ...(c.instrument ? { instrument: instrumentYaml(c.instrument) } : { layers: (c.layers ?? []).map((l) => chainYaml(l)) }),
    ...(c.audio.length ? { audio: c.audio.map(linkTo) } : {}),
  };
}

export function partYaml(p: PlayPart): { [key: string]: YamlValue } {
  return {
    ...(p.part !== undefined ? { part: p.part } : { from: end(p.from ?? HOST) }),
    ...(p.channel !== undefined && p.channel !== 0 ? { channel: channelYaml(p.channel) } : {}),
    ...(p.score ? { score: linkTo(p.score) } : {}),
    ...(p.name ? { name: p.name } : {}),
    ...(p.chain ? { chain: chainYaml(p.chain) } : {}),
    ...(p.sweeps !== undefined ? { sweeps: p.sweeps } : {}),
  };
}

export function mixYaml(m: PlayMix): { [key: string]: YamlValue } {
  return {
    ...(m.strips.length ? { strips: m.strips.map((s) => ({ ...s })) } : {}),
    ...(m.main.length ? { main: m.main.map(linkTo) } : {}),
  };
}

/** A crossing of a setup's patch, as version 7 keeps it and the app plays it (decision 095). */
export interface Crossing {
  readonly from: string;
  readonly to: string;
  readonly channel: number | readonly number[];
}

/**
 * A setup's live parts as the crossings the app plays (decisions 133 and 183): from the source through each event
 * processor to the instrument. Into a page (a processor, an instrument of cells) the first crossing's channel is the one
 * the notes are taken from, the part's; straight into a device it is the one they go out on, the instrument's. Layers
 * and audio processors are a play's (steps 5 and 6 of #350) and make no crossings; a layered part gives one crossing
 * a layer.
 */
export function crossingsOf(parts: readonly PlayPart[]): Crossing[] {
  const out: Crossing[] = [];
  const add = (c: Crossing) => {
    if (!out.some((x) => x.from === c.from && x.to === c.to)) out.push(c);
  };
  const walk = (from: string, taken: number | readonly number[], c: PlayChain) => {
    let at = from;
    let ch = taken;
    for (const e of c.events) {
      add({ from: at, to: e, channel: at === from ? ch : 0 });
      at = e;
      ch = 0;
    }
    if (c.instrument && c.instrument.to !== HOST) {
      const into = at === from && c.instrument.channel !== undefined ? c.instrument.channel : at === from ? ch : (c.instrument.channel ?? 0);
      add({ from: at, to: c.instrument.to, channel: into });
    }
    for (const l of c.layers ?? []) walk(at, at === from ? ch : 0, l);
  };
  for (const p of parts) if (p.from !== undefined && p.chain) walk(p.from, p.channel ?? 0, p.chain);
  return out;
}

/**
 * A setup's crossings as its live parts: each crossing from a device or this computer followed through the processors it
 * reaches (`isProcessor`) to its end, the processors the chain's events and the end its instrument; the channel into a
 * page the part's, into a device the instrument's. A crossing that no source reaches is left out (`stranded`).
 */
export function partsOfCrossings(
  patch: readonly Crossing[],
  isProcessor: (page: string) => boolean,
  isDevice: (page: string) => boolean,
): { parts: PlayPart[]; stranded: Crossing[] } {
  const parts: PlayPart[] = [];
  const reached = new Set<Crossing>();
  const follow = (at: string, seen: readonly string[]): { events: string[]; ends: Crossing[] }[] => {
    const out: { events: string[]; ends: Crossing[] }[] = [];
    for (const r of patch.filter((x) => x.from === at)) {
      reached.add(r);
      if (isProcessor(r.to) && !seen.includes(r.to) && seen.length < STAGE_MOST) {
        for (const f of follow(r.to, [...seen, r.to])) out.push({ events: [r.to, ...f.events], ends: [r, ...f.ends] });
      } else out.push({ events: [], ends: [r] });
    }
    return out;
  };
  for (const r of patch) {
    if (isProcessor(r.from)) continue;
    reached.add(r);
    const into = (e: Crossing): PlayInstrument => ({ to: e.to, ...(isDevice(e.to) && e.channel !== 0 ? { channel: e.channel } : {}) });
    if (isProcessor(r.to)) {
      for (const f of follow(r.to, [r.to])) {
        const last = f.ends.at(-1) ?? r;
        if (isProcessor(last.to)) continue;
        parts.push({ from: r.from, ...(r.channel !== 0 ? { channel: r.channel } : {}), chain: { events: [r.to, ...f.events], instrument: into(last), audio: [] } });
      }
    } else if (isDevice(r.to)) parts.push({ from: r.from, chain: { events: [], instrument: into(r), audio: [] } });
    else parts.push({ from: r.from, ...(r.channel !== 0 ? { channel: r.channel } : {}), chain: { events: [], instrument: { to: r.to }, audio: [] } });
  }
  return { parts, stranded: patch.filter((r) => !reached.has(r)) };
}

/** A voice's target of version 7 as an instrument of version 8: `browser` this computer, `<page>#<voice>` a device's voice. */
function instrumentOfV7(v: Map_, linked: Linked): { [key: string]: YamlValue } | undefined {
  if (typeof v.to !== 'string' || !v.to) return undefined;
  const [page, voice] = v.to === 'browser' ? [HOST, undefined] : v.to.split('#');
  if (!page) return undefined;
  return {
    to: page === HOST ? HOST : linkTo(linked(page) ?? page),
    ...(voice ? { voice } : {}),
    ...(typeof v.transpose === 'number' && v.transpose ? { transpose: v.transpose } : {}),
    ...(isMap(v.knobs) ? { knobs: v.knobs } : {}),
    ...(isMap(v.chosen) ? { chosen: v.chosen } : {}),
  };
}

/**
 * A performance's page of version 7 (a processor of engine `perform`) as a play of version 8 (decision 184): its
 * `parameters` lifted to the page, its voices its parts, a part on several voices its layers in order, a voice's
 * `through` its chain's events, its sweeps the part's where it is the part's one voice. Every other key kept.
 */
export function playOfV7(fm: Map_, linked: Linked): { [key: string]: YamlValue } {
  const p = isMap(fm.parameters) ? fm.parameters : {};
  const voices = (Array.isArray(p.voices) ? p.voices : []).filter(isMap);
  const order: string[] = [];
  for (const v of voices) if (typeof v.part === 'string' && !order.includes(v.part)) order.push(v.part);
  const chain = (v: Map_): { [key: string]: YamlValue } | undefined => {
    const instrument = instrumentOfV7(v, linked);
    return instrument ? { ...(typeof v.through === 'string' ? { events: [v.through] } : {}), instrument } : undefined;
  };
  const parts = order.flatMap((part) => {
    const vs = voices.filter((v) => v.part === part);
    const chains = vs.map(chain).filter((c): c is { [key: string]: YamlValue } => c !== undefined);
    if (!chains.length) return [];
    if (chains.length === 1) return [{ part, chain: chains[0]!, ...(isMap(vs[0]!.sweeps) ? { sweeps: vs[0]!.sweeps } : {}) }];
    return [{ part, chain: { layers: chains.slice(0, LAYERS_MOST) } }];
  });
  const rest = Object.fromEntries(Object.entries(fm).filter(([k]) => !['kind', 'engine', 'stream', 'parameters'].includes(k)));
  return {
    kind: 'play',
    ...rest,
    ...(p.setup !== undefined ? { setup: p.setup } : {}),
    ...(p.transpose !== undefined ? { transpose: p.transpose } : {}),
    ...(p.tempo !== undefined ? { tempo: p.tempo } : {}),
    ...(p.swing !== undefined ? { swing: p.swing } : {}),
    ...(p.loop !== undefined ? { loop: p.loop } : {}),
    parts,
  };
}
