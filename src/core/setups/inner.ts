/**
 * The computer's inner graph (decision 184, #350 step 7): what it plays, a row a chain, opened from its node in a setup's
 * graph as a device's jacks are (decision 177). Each row a live part's source, its event processors, its instrument or
 * layers, its audio processors and its strip; under them the setup's main chain into the outputs. Each feature with a
 * verdict on decision 089's wheel, so readiness walks this layer as it walks the setup's wires. Pure.
 */
import { isHost } from '../format/library';
import type { PlayChain, PlayMix, PlayPart } from '../format/play';
import type { ReadyLine } from '../perform/readiness';
import { liveNameOf, liveStageOf, pageVerdict, stageLines, type StageKnows } from '../perform/stage-model';

/** What a feature is in its row. */
export type FeatureKind = 'source' | 'events' | 'instrument' | 'audio' | 'strip' | 'main' | 'out';

export interface InnerFeature {
  readonly kind: FeatureKind;
  /** Its page, where it is one: a device, a processor, an instrument. */
  readonly page?: string;
  readonly words: string;
  readonly verdict: ReadyLine['verdict'];
  /** Why, where it is not clear. */
  readonly says?: string;
}

/** A chain's row: its part's name, its features in order; layers each a row of their own under it, their events after its own. */
export interface InnerRow {
  readonly name: string;
  readonly features: readonly InnerFeature[];
  readonly layers?: readonly InnerRow[];
}

/** What the graph is told of the world: the stage's (decision 189). */
export type InnerKnows = StageKnows;

const WORST = { clear: 0, look: 1, warn: 2 } as const;
const worst = (features: readonly InnerFeature[]): ReadyLine['verdict'] => features.reduce<ReadyLine['verdict']>((a, s) => (WORST[s.verdict] > WORST[a] ? s.verdict : a), 'clear');

/** A page's feature: warned where the library lacks it, a device's where it isn't plugged in. */
function pageFeature(kind: FeatureKind, page: string, k: InnerKnows): InnerFeature {
  const v = pageVerdict(page, k);
  return { kind, page, words: v.words, verdict: v.verdict ?? 'clear', ...(v.says ? { says: v.says } : {}) };
}

function chainRow(name: string, source: InnerFeature | undefined, c: PlayChain, k: InnerKnows, strip: InnerFeature | undefined): InnerRow {
  const events = c.events.map((e) => pageFeature('events', e, k));
  const audio = c.audio.map((a) => pageFeature('audio', a, k));
  if (c.layers) {
    return {
      name,
      features: [...(source ? [source] : []), ...events, { kind: 'instrument', words: `${c.layers.length} layers`, verdict: 'clear' }, ...audio, ...(strip ? [strip] : [])],
      layers: c.layers.map((l, i) => chainRow(`${name}, layer ${i + 1}`, undefined, l, k, undefined)),
    };
  }
  const i = c.instrument!;
  const at = pageFeature('instrument', i.to, k);
  const instrument = i.voice ? { ...at, words: `${at.words} ${i.voice}` } : at;
  return { name, features: [...(source ? [source] : []), ...events, instrument, ...audio, ...(strip ? [strip] : [])] };
}

const nameOf = liveNameOf;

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
): { readonly rows: readonly InnerRow[]; readonly main: readonly InnerFeature[]; readonly lines: readonly ReadyLine[] } {
  const rows = parts.flatMap((p) => {
    if (!p.chain) return [];
    const name = nameOf(p, k);
    const source = p.from !== undefined ? pageFeature('source', p.from, k) : { kind: 'source' as const, words: p.part ?? 'a part', verdict: 'clear' as const };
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
    const strip: InnerFeature = here
      ? { kind: 'strip', words: words.join(' · ') || 'as played', verdict: 'clear' }
      : { kind: 'strip', words: [...words, 'mixed on its device'].join(' · '), verdict: 'clear' };
    return [chainRow(name, source, p.chain, k, strip)];
  });
  const main: InnerFeature[] = [...(mix?.main ?? []).map((m) => pageFeature('main', m, k)), { kind: 'out', words: 'outputs', verdict: 'clear' }];
  // (what readiness says, read from the one stage the stage's graph draws: a part's under its name, the main chain's under its own)
  const lines: ReadyLine[] = stageLines(liveStageOf(parts, mix, k));
  return { rows, main, lines };
}

/** A row's worst verdict, its layers' too. */
export const rowVerdict = (r: InnerRow): ReadyLine['verdict'] =>
  worst([...r.features, ...(r.layers ?? []).flatMap((l) => [{ kind: 'out', words: '', verdict: rowVerdict(l) } as InnerFeature])]);
