// A play's stage as its graph takes it, read from what is saved (decision 201): what the tree's ▶ and a page's Play as
// saved play, said on the setup's stage while it plays, though no stage is open; and a voice as the graph draws it,
// which a stage that is open draws the same way.
import { groupHex } from '@yggi/cell-ui/dsp';
import { engineOfFeature, intervalName, scorePartsOf, type ItemPage, type Route, type ScorePart } from '../../core';
import { TRANSPOSE_FEATURE, type Performance } from '../../core/perform/performance';
import { backOf, needsOf, pageVerdict, type StageKnows, type StageNeed } from '../../core/perform/stage-model';
import type { GraphPart, GraphFeature, GraphVoice, StageGraphIn } from '../../core/perform/stage-graph';
import type { AuditionTarget } from '../targets.svelte';

/** What a voice and a feature are read against: the targets declared, the library, the setup's routes. */
export interface Reading {
  readonly targets: readonly AuditionTarget[];
  readonly knows: StageKnows;
  readonly routes: readonly Route[];
}

/** A page's verdict as the graph shows it: none for an engine's feature. */
export const judgedBy = (name: string, k: StageKnows) => {
  if (engineOfFeature(name) !== undefined) return {};
  const { verdict, says } = pageVerdict(name, k);
  return verdict ? { verdict, ...(says ? { says } : {}) } : {};
};

/** How a target is heard, in words. */
export const kindWords = (t: AuditionTarget): string => (t.kind === 'cells' ? 'cells' : t.kind === 'browser' ? 'this browser' : `device · ${t.group}`);

/** A voice a part plays on, as the graph draws it: a device's voices gathered on its node, judged. */
export function voiceOfTarget(to: string, r: Reading, pin = false): GraphVoice {
  const t = r.targets.find((x) => x.id === to);
  if (!t) return { title: to, sub: 'not here', heard: false, verdict: 'warn', says: `${r.knows.title(to) ?? to} is not here` };
  const page = engineOfFeature(to) === undefined && r.knows.title(to) !== undefined;
  const back = t.kind === 'midi' && t.device ? backOf(t.device, r.routes, r.knows) : undefined;
  return {
    title: t.label,
    sub: kindWords(t),
    heard: t.kind !== 'midi',
    ...(t.kind === 'midi' && t.device ? { device: t.device, deviceTitle: t.group, ...(back ? { back } : {}) } : {}),
    ...(page ? { page: to } : {}),
    ...(pin ? { subject: true } : {}),
    ...(t.kind === 'midi' && t.device ? judgedBy(t.device, r.knows) : page ? judgedBy(to, r.knows) : {}),
  };
}

const featureOf = (name: string, r: Reading): GraphFeature => ({ name, title: r.knows.title(name) ?? name, ...judgedBy(name, r.knows) });

/**
 * A score's play as saved, as the graph takes it: the score, its own processors of events (its transposition first),
 * each part on its voices through their chains, its mix and main chain. No live values, no keys: what plays as saved.
 */
export function savedStageOf(score: { readonly title: string; readonly page?: string }, parts: readonly ScorePart[], p: Performance, r: Reading): StageGraphIn {
  const every: GraphFeature[] = [...(p.transpose ? [{ ...featureOf(TRANSPOSE_FEATURE, r), sub: intervalName(p.transpose) }] : []), ...(p.events ?? []).map((e) => featureOf(e, r))];
  const out = parts.flatMap((part, at): GraphPart[] => {
    const vs = p.voicings.filter((v) => v.part === part.id);
    if (!vs.length) return [];
    const name = p.names?.[part.id] ?? part.label;
    const s = p.mix?.strips.find((x) => x.part === name);
    const first = vs[0]!;
    const events = first.events ?? (first.through ? [first.through] : []);
    return [
      {
        id: part.id,
        label: name,
        colour: groupHex(at),
        from: { kind: 'score', note: String(part.notes) },
        events: events.map((e) => featureOf(e, r)),
        voices: vs.map((v, i) => {
          const x = { ...voiceOfTarget(v.to, r), key: String(i) };
          return v.transpose ? { ...x, sub: [x.sub, intervalName(v.transpose)].filter(Boolean).join(' · ') } : x;
        }),
        ...(p.splits?.[part.id] ? { split: true } : {}),
        audio: (first.audio ?? []).map((a) => featureOf(a, r)),
        ...(s ? { strip: { level: s.level ?? 1, mute: !!s.mute, solo: !!s.solo } } : {}),
      },
    ];
  });
  return {
    score: { title: score.title, ...(score.page ? { page: score.page } : {}) },
    every,
    parts: out,
    mixed: true,
    main: (p.mix?.main ?? []).map((m) => featureOf(m, r)),
    output: 'outputs',
  };
}

/**
 * What a score's play as saved needs of a setup (decision 201), read from its pages alone, no stage of it opened: each
 * device a voice plays on plugged in, a device's sound back where its part's audio goes through this computer. `over`
 * lays a layer's values over its play first.
 */
export async function savedNeedsOf(page: ItemPage, over: (p: Performance) => Performance = (p) => p): Promise<StageNeed[]> {
  // (read as it is asked: the performer's and the setups' modules load after the app's state)
  const { midiOf } = await import('../auditions.svelte');
  const { pageDefault } = await import('../perform.svelte');
  const { setups } = await import('../setups.svelte');
  const { targets } = await import('../targets.svelte');
  const parts = scorePartsOf(await midiOf(page));
  const reading = { targets: targets(), knows: setups.knows(), routes: setups.loadedPage()?.routes ?? [] };
  return needsOf(savedStageOf({ title: page.title, page: page.name }, parts, over(pageDefault(page.name, parts)), reading).parts);
}
