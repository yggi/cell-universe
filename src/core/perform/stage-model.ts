/**
 * One stage from a play (decision 189, setups and stages step 2): what a play's live and audio parts, their chains, its
 * mix and its main chain are as the stage's graph takes them, each stage, voice and source with what readiness says of
 * it (decision 089's wheel: a page the library lacks, a device not plugged in). The stage's graph draws it; the
 * computer's inner graph and the setup's attention read their lines from it, so a stage is judged one way wherever it
 * is drawn. Pure.
 */
import { groupHex } from '@yggi/cell-ui/dsp';
import { isHost } from '../format/library';
import type { PlayChain, PlayMix, PlayPart } from '../format/play';
import type { ReadyLine } from './readiness';
import type { GraphPart, GraphStage, GraphVoice, Ready, StageGraphIn } from './stage-graph';

/** What the stage is told of the world: each page's title and kind where the library has it, and which devices are here. */
export interface StageKnows {
  readonly title: (page: string) => string | undefined;
  readonly kind: (page: string) => string | undefined;
  /** A device plugged in (this computer always is). */
  readonly here: (page: string) => boolean;
}

/** A page's title and what readiness says of it: warned where the library lacks it, a device's where it isn't plugged in. */
export function pageVerdict(page: string, k: StageKnows): Ready & { readonly words: string } {
  if (isHost(page)) return { words: 'this computer' };
  const title = k.title(page);
  if (title === undefined) return { words: page, verdict: 'warn', says: `${page} is not in the library` };
  if (k.kind(page) === 'device' && !k.here(page)) return { words: title, verdict: 'warn', says: `${title} is not plugged in` };
  return { words: title };
}

const ready = (r: Ready): Ready => (r.verdict ? { verdict: r.verdict, ...(r.says ? { says: r.says } : {}) } : {});

/** A processor's page as a stage, judged. */
export function stageOfPage(name: string, k: StageKnows): GraphStage {
  const v = pageVerdict(name, k);
  return { name, title: v.words, ...ready(v) };
}

/** Whether an instrument is heard through this computer (cells or this computer), not a device's own. */
const heardHere = (to: string, k: StageKnows) => isHost(to) || k.kind(to) !== 'device';

/** A chain's instrument, or each of its layers', as voices, judged. */
function voicesOfChain(c: PlayChain, k: StageKnows): GraphVoice[] {
  if (c.layers) return c.layers.flatMap((l) => voicesOfChain(l, k));
  const i = c.instrument;
  if (!i) return [];
  const v = pageVerdict(i.to, k);
  const device = !isHost(i.to) && k.kind(i.to) === 'device';
  return [
    {
      title: i.voice ? `${v.words} ${i.voice}` : v.words,
      heard: heardHere(i.to, k),
      ...(device ? { device: i.to, deviceTitle: v.words } : isHost(i.to) ? {} : { page: i.to }),
      ...ready(v),
    },
  ];
}

/** An audio part's source: a recording (judged), an input, or another chain's output. */
function audioFrom(a: NonNullable<PlayPart['audio']>, k: StageKnows): { title: string; sub: string; page?: string } & Ready {
  if ('recording' in a) {
    const v = pageVerdict(a.recording, k);
    return { title: v.words, sub: 'a recording', page: a.recording, ...ready(v) };
  }
  if ('input' in a) return { title: `Inputs ${a.input.join(' and ')}`, sub: 'this computer’s input' };
  return { title: a.after, sub: 'after its chain' };
}

/** A part's name in the mix: its own, else its source's title, else its `track:channel`. */
export const liveNameOf = (p: PlayPart, k: StageKnows): string => p.name ?? (p.from ? (isHost(p.from) ? 'computer' : (k.title(p.from) ?? p.from)) : (p.part ?? 'a part'));

/**
 * A play's live and audio parts with chains, its mix and its main chain, as the stage's graph takes them: a setup's
 * stage, the computer's inner graph. `first` is how many parts stand before them (their colours go on from there);
 * `mixed`, whether the mix is drawn on the graph.
 */
export function liveStageOf(
  parts: readonly PlayPart[],
  mix: PlayMix | undefined,
  k: StageKnows,
  opts: { readonly first?: number; readonly mixed?: boolean; readonly output?: string } = {},
): StageGraphIn {
  const out: GraphPart[] = [];
  for (const p of parts) {
    if (!p.chain) continue;
    const name = liveNameOf(p, k);
    const s = mix?.strips.find((x) => x.part === name);
    const from = p.from !== undefined ? pageVerdict(p.from, k) : undefined;
    const channel = p.channel !== undefined && !Array.isArray(p.channel) && p.channel ? `played live · ch ${p.channel}` : undefined;
    out.push({
      id: `live:${name}`,
      label: name,
      colour: groupHex((opts.first ?? 0) + out.length),
      from: p.audio
        ? { kind: 'audio', ...audioFrom(p.audio, k) }
        : {
            kind: 'live',
            title: from?.words ?? p.part ?? 'a part',
            ...(channel ? { sub: channel } : {}),
            ...(from ? ready(from) : {}),
            ...(p.from && !isHost(p.from) ? { page: p.from } : {}),
          },
      events: p.chain.events.map((e) => stageOfPage(e, k)),
      voices: voicesOfChain(p.chain, k),
      audio: p.chain.audio.map((a) => stageOfPage(a, k)),
      ...(s ? { strip: { level: s.level ?? 1, ...(s.mute ? { mute: true } : {}), ...(s.solo ? { solo: true } : {}) } } : {}),
    });
  }
  return { every: [], parts: out, mixed: opts.mixed ?? true, main: (mix?.main ?? []).map((m) => stageOfPage(m, k)), output: opts.output ?? 'outputs' };
}

/** What readiness says of a stage, a line for each stage, voice or source not clear: a part's under its name, the main chain's under its own. */
export function stageLines(g: StageGraphIn): ReadyLine[] {
  const line = (who: string, r: Ready & { readonly title?: string }): ReadyLine[] => (r.verdict ? [{ verdict: r.verdict, says: `${who}: ${r.says ?? r.title ?? ''}` }] : []);
  return [
    ...g.every.flatMap((s) => line('Every part', s)),
    ...g.parts.flatMap((p) => [
      ...(p.from.kind === 'score' ? [] : line(p.label, p.from)),
      ...p.events.flatMap((s) => line(p.label, s)),
      ...p.voices.flatMap((v) => line(p.label, v)),
      ...p.audio.flatMap((s) => line(p.label, s)),
    ]),
    ...g.main.flatMap((s) => line('The main chain', s)),
  ];
}
