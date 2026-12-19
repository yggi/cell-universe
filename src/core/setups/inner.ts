/**
 * The computer's inner graph (decision 184, #350 step 7): what it plays, a row a chain, opened from its node in a setup's
 * graph as a device's jacks are (decision 177). Each row a live part's source, its event processors, its instrument or
 * layers, its audio processors and its strip; under them the setup's main chain into the outputs. Each stage with a
 * verdict on decision 089's wheel, so readiness walks this layer as it walks the setup's wires. Pure.
 */
import { isHost } from '../format/library';
import type { PlayChain, PlayMix, PlayPart } from '../format/play';
import type { ReadyLine } from '../perform/readiness';

/** What a stage is in its row. */
export type StageKind = 'source' | 'events' | 'instrument' | 'audio' | 'strip' | 'main' | 'out';

export interface Stage {
  readonly kind: StageKind;
  /** Its page, where it is one: a device, a processor, an instrument. */
  readonly page?: string;
  readonly words: string;
  readonly verdict: ReadyLine['verdict'];
  /** Why, where it is not clear. */
  readonly says?: string;
}

/** A chain's row: its part's name, its stages in order; layers each a row of their own under it, their events after its own. */
export interface InnerRow {
  readonly name: string;
  readonly stages: readonly Stage[];
  readonly layers?: readonly InnerRow[];
}

/** What the graph is told of the world: each page's title and kind where the library has it, and which devices are here. */
export interface InnerKnows {
  readonly title: (page: string) => string | undefined;
  readonly kind: (page: string) => string | undefined;
  /** A device plugged in (this computer always is). */
  readonly here: (page: string) => boolean;
}

const WORST = { clear: 0, look: 1, warn: 2 } as const;
const worst = (stages: readonly Stage[]): ReadyLine['verdict'] => stages.reduce<ReadyLine['verdict']>((a, s) => (WORST[s.verdict] > WORST[a] ? s.verdict : a), 'clear');

/** A page's stage: warned where the library lacks it, a device's where it isn't plugged in. */
function pageStage(kind: StageKind, page: string, k: InnerKnows): Stage {
  if (isHost(page)) return { kind, page, words: 'this computer', verdict: 'clear' };
  const title = k.title(page);
  if (title === undefined) return { kind, page, words: page, verdict: 'warn', says: `${page} is not in the library` };
  if (k.kind(page) === 'device' && !k.here(page)) return { kind, page, words: title, verdict: 'warn', says: `${title} is not plugged in` };
  return { kind, page, words: title, verdict: 'clear' };
}

function chainRow(name: string, source: Stage | undefined, c: PlayChain, k: InnerKnows, strip: Stage | undefined): InnerRow {
  const events = c.events.map((e) => pageStage('events', e, k));
  const audio = c.audio.map((a) => pageStage('audio', a, k));
  if (c.layers) {
    return {
      name,
      stages: [...(source ? [source] : []), ...events, { kind: 'instrument', words: `${c.layers.length} layers`, verdict: 'clear' }, ...audio, ...(strip ? [strip] : [])],
      layers: c.layers.map((l, i) => chainRow(`${name}, layer ${i + 1}`, undefined, l, k, undefined)),
    };
  }
  const i = c.instrument!;
  const at = pageStage('instrument', i.to, k);
  const instrument = i.voice ? { ...at, words: `${at.words} ${i.voice}` } : at;
  return { name, stages: [...(source ? [source] : []), ...events, instrument, ...audio, ...(strip ? [strip] : [])] };
}

/** A part's name in the mix: its own, else its source's title, else its `track:channel`. */
const nameOf = (p: PlayPart, k: InnerKnows): string => p.name ?? (p.from ? (isHost(p.from) ? 'computer' : (k.title(p.from) ?? p.from)) : (p.part ?? 'a part'));

/** Whether a row's sound is heard through this computer: its instrument (or every layer's) is of cells or this computer, not a device's. */
function heardHere(c: PlayChain, k: InnerKnows): boolean {
  if (c.layers) return c.layers.some((l) => heardHere(l, k));
  const to = c.instrument?.to ?? '';
  return isHost(to) || k.kind(to) !== 'device';
}

/** The computer's inner graph: a row a part with a chain, the main chain, and the lines its readiness says. */
export function innerGraph(
  parts: readonly PlayPart[],
  mix: PlayMix | undefined,
  k: InnerKnows,
): { readonly rows: readonly InnerRow[]; readonly main: readonly Stage[]; readonly lines: readonly ReadyLine[] } {
  const rows = parts.flatMap((p) => {
    if (!p.chain) return [];
    const name = nameOf(p, k);
    const source = p.from !== undefined ? pageStage('source', p.from, k) : { kind: 'source' as const, words: p.part ?? 'a part', verdict: 'clear' as const };
    const s = mix?.strips.find((x) => x.part === name);
    const here = heardHere(p.chain, k);
    const words = s
      ? [
          s.mute ? 'muted' : '',
          s.solo ? 'solo' : '',
          here && s.level !== undefined ? `${Math.round(s.level * 100)} %` : '',
          here && s.pan ? `pan ${s.pan > 0 ? 'R' : 'L'}${Math.round(Math.abs(s.pan) * 100)}` : '',
        ].filter(Boolean)
      : [];
    const strip: Stage = here
      ? { kind: 'strip', words: words.join(' · ') || 'as played', verdict: 'clear' }
      : { kind: 'strip', words: [...words, 'mixed on its device'].join(' · '), verdict: 'clear' };
    return [chainRow(name, source, p.chain, k, strip)];
  });
  const main: Stage[] = [...(mix?.main ?? []).map((m) => pageStage('main', m, k)), { kind: 'out', words: 'outputs', verdict: 'clear' }];
  const said = (r: InnerRow): ReadyLine[] => [
    ...r.stages.filter((s) => s.verdict !== 'clear').map((s) => ({ verdict: s.verdict, says: `${r.name}: ${s.says ?? s.words}` })),
    ...(r.layers ?? []).flatMap(said),
  ];
  const lines: ReadyLine[] = [
    ...rows.flatMap(said),
    ...main.filter((s) => s.verdict !== 'clear').map((s) => ({ verdict: s.verdict, says: `The main chain: ${s.says ?? s.words}` })),
  ];
  return { rows, main, lines };
}

/** A row's worst verdict, its layers' too. */
export const rowVerdict = (r: InnerRow): ReadyLine['verdict'] =>
  worst([...r.stages, ...(r.layers ?? []).flatMap((l) => [{ kind: 'out', words: '', verdict: rowVerdict(l) } as Stage])]);
