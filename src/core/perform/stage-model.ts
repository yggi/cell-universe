/**
 * One stage from a play (decision 189, setups and stages step 2): what a play's live and audio parts, their chains, its
 * mix and its main chain are as the stage's graph takes them, each feature, voice and source with what readiness says of
 * it (decision 089's wheel: a page the library lacks, a device not plugged in). The stage's graph draws it; the
 * computer's inner graph and the setup's attention read their lines from it, so a stage is judged one way wherever it
 * is drawn. Pure.
 */
import { groupHex } from '@yggi/cell-ui/dsp';
import { channelWords } from '../devices/names';
import { isHost } from '../format/library';
import type { Route } from '../format/library';
import type { PlayChain, PlayMix, PlayPart } from '../format/play';
import type { ReadyLine } from './readiness';
import { liveColumnsOf } from './live-parts';
import type { GraphInput, GraphPart, GraphFeature, GraphVoice, Ready, StageGraphIn } from './stage-graph';

/** What the stage is told of the world: each page's title and kind where the library has it, and which devices are here. */
export interface StageKnows {
  readonly title: (page: string) => string | undefined;
  readonly kind: (page: string) => string | undefined;
  /** A device plugged in (this computer always is). */
  readonly here: (page: string) => boolean;
  /** The part of a device on a channel, by its name there. */
  readonly part?: (page: string, channel: number) => string | undefined;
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

/** A processor's page as a feature, judged. */
export function featureOfPage(name: string, k: StageKnows): GraphFeature {
  const v = pageVerdict(name, k);
  return { name, title: v.words, ...ready(v) };
}

/**
 * Where a device's sound comes back, in words, from a setup's routes (decision 189, setups and stages step 4): the
 * interface (or this computer) its audio goes into, the channels where the route names them; none, undefined.
 */
export function backOf(device: string, routes: readonly Route[], k: StageKnows): string | undefined {
  const r = routes.find((x) => x.signal === 'audio' && x.from === device);
  if (!r) return undefined;
  const ch = r.channels?.in;
  return `back on ${pageVerdict(r.to, k).words}${ch?.length ? ` in ${ch.join('–')}` : ''}`;
}

/** Whether an instrument is heard through this computer (cells or this computer), not a device's own. */
const heardHere = (to: string, k: StageKnows) => isHost(to) || k.kind(to) !== 'device';

/** A chain's instrument, or each of its layers', as voices, judged. */
function voicesOfChain(c: PlayChain, k: StageKnows, routes: readonly Route[]): GraphVoice[] {
  if (c.layers) return c.layers.flatMap((l) => voicesOfChain(l, k, routes));
  const i = c.instrument;
  if (!i) return [];
  const v = pageVerdict(i.to, k);
  const device = !isHost(i.to) && k.kind(i.to) === 'device';
  const back = device ? backOf(i.to, routes, k) : undefined;
  return [
    {
      title: i.voice ? `${v.words} ${i.voice}` : v.words,
      heard: heardHere(i.to, k),
      ...(device ? { device: i.to, deviceTitle: v.words, ...(back ? { back } : {}) } : isHost(i.to) ? {} : { page: i.to }),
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

/** A controller as an input on the graph, judged: this computer's keys, or a device by its page. */
export function inputOfPage(from: string, k: StageKnows): GraphInput {
  const v = pageVerdict(from, k);
  return { id: from, title: isHost(from) ? 'This computer’s keys' : v.words, ...(isHost(from) ? {} : { page: from }), ...ready(v) };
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
  opts: { readonly first?: number; readonly mixed?: boolean; readonly output?: string; readonly routes?: readonly Route[] } = {},
): StageGraphIn {
  const out: GraphPart[] = [];
  const columns = liveColumnsOf(parts);
  const further = new Set(columns.flatMap((c) => c.more));
  for (const p of parts) {
    if (!p.chain || further.has(p)) continue;
    const more = columns.find((c) => c.part === p)?.more ?? [];
    const name = liveNameOf(p, k);
    const s = mix?.strips.find((x) => x.part === name);
    const from = p.from !== undefined ? pageVerdict(p.from, k) : undefined;
    const channel =
      p.channel !== undefined && !Array.isArray(p.channel) && p.channel
        ? `played live · ${channelWords(p.channel, (n) => (p.from === undefined ? undefined : k.part?.(p.from, n)))}`
        : undefined;
    out.push({
      id: `live:${name}`,
      label: name,
      colour: groupHex((opts.first ?? 0) + out.length),
      from: p.audio
        ? { kind: 'audio', ...audioFrom(p.audio, k) }
        : {
            kind: 'live',
            title: p.from && isHost(p.from) ? 'This computer’s keys' : (from?.words ?? p.part ?? 'a part'),
            ...(channel ? { sub: channel } : {}),
            ...(from ? ready(from) : {}),
            ...(p.from && !isHost(p.from) ? { page: p.from } : {}),
          },
      ...(more.length ? { inputs: more.map((x) => inputOfPage(x.from!, k)) } : {}),
      events: p.chain.events.map((e) => featureOfPage(e, k)),
      voices: voicesOfChain(p.chain, k, opts.routes ?? []),
      audio: p.chain.audio.map((a) => featureOfPage(a, k)),
      ...(s ? { strip: { level: s.level ?? 1, ...(s.mute ? { mute: true } : {}), ...(s.solo ? { solo: true } : {}) } } : {}),
    });
  }
  return { every: [], parts: out, mixed: opts.mixed ?? true, main: (mix?.main ?? []).map((m) => featureOfPage(m, k)), output: opts.output ?? 'outputs' };
}

/** What readiness says of a stage, a line for each feature, voice or source not clear: a part's under its name, the main chain's under its own. */
export function stageLines(g: StageGraphIn): ReadyLine[] {
  const line = (who: string, r: Ready & { readonly title?: string }): ReadyLine[] => (r.verdict ? [{ verdict: r.verdict, says: `${who}: ${r.says ?? r.title ?? ''}` }] : []);
  return [
    ...g.every.flatMap((s) => line('Every part', s)),
    ...g.parts.flatMap((p) => [
      ...(p.from.kind === 'score' ? [] : line(p.label, p.from)),
      ...(p.inputs ?? []).flatMap((x) => line(p.label, x)),
      ...p.events.flatMap((s) => line(p.label, s)),
      ...p.voices.flatMap((v) => line(p.label, v)),
      ...p.audio.flatMap((s) => line(p.label, s)),
    ]),
    ...g.main.flatMap((s) => line('The main chain', s)),
  ];
}

/** A play playing now, as its stage drew it (decision 201): its page, its title and its graph's input. */
export interface StagePlaying {
  readonly key: string;
  readonly title: string;
  readonly page?: string;
  readonly input: StageGraphIn;
}

/**
 * The current setup's stage (decision 201): every stage playing now, a tree each, joined at the mix: the play that
 * plays (one at a time, the app's one playback) its score's tree, the setup's live parts theirs; the setup's main chain
 * where it has one, else the play's. Two of them on one device's voice meet on its node, a second wire into it, and
 * are said.
 */
export function stageNowOf(live: StageGraphIn, playing: StagePlaying | undefined): { readonly input: StageGraphIn; readonly lines: ReadyLine[] } {
  if (!playing) return { input: live, lines: stageLines(live) };
  const p = playing.input;
  const own = p.parts.map((x) => ({ ...x, id: `play:${x.id}` }));
  const input: StageGraphIn = {
    ...(p.score ? { score: { ...p.score, title: playing.title, subject: false } } : {}),
    every: p.every,
    parts: [...own, ...live.parts],
    ...(p.groups ? { groups: p.groups.map((g) => ({ ...g, id: `play:${g.id}`, parts: g.parts.map((x) => `play:${x}`) })) } : {}),
    mixed: p.mixed || live.mixed,
    main: live.main.length ? live.main : p.main,
    ...(p.sends ? { sends: p.sends.map((s) => ({ ...s, ...(s.rows ? { rows: s.rows.map((r) => ({ ...r, part: `play:${r.part}` })) } : {}) })) } : {}),
    ...((live.output ?? p.output) ? { output: live.output ?? p.output } : {}),
    ...((live.outputPage ?? p.outputPage) ? { outputPage: live.outputPage ?? p.outputPage } : {}),
  };
  const shared: ReadyLine[] = [];
  for (const x of own)
    for (const v of x.voices) {
      if (!v.device) continue;
      const other = live.parts.find((y) => y.voices.some((w) => w.device === v.device && w.title === v.title));
      if (other) shared.push({ verdict: 'look', says: `${playing.title}: ${x.label} and the live ${other.label} both play ${v.deviceTitle ?? v.device}’s ${v.title}` });
    }
  return { input, lines: [...stageLines(input), ...shared] };
}

/** What a kept stage needs of a setup (decision 201): a device plugged in, a device's sound back into this computer; read from its stage, never written. */
export interface StageNeed {
  readonly device: string;
  readonly title: string;
  /** What it needs, in words. */
  readonly says: string;
  readonly met: boolean;
}

/**
 * A stage's needs, from its parts as its graph takes them: each device a voice plays on, plugged in; each device whose
 * part's audio goes through this computer's processors, its sound back here by a route of the setup.
 */
export function needsOf(parts: readonly Pick<GraphPart, 'voices' | 'audio'>[]): StageNeed[] {
  const out = new Map<string, StageNeed>();
  for (const p of parts)
    for (const v of p.voices) {
      if (!v.device) continue;
      const title = v.deviceTitle ?? v.device;
      const plugged = `${v.device}#here`;
      if (!out.has(plugged)) out.set(plugged, { device: v.device, title, says: `${title} plugged in`, met: v.verdict !== 'warn' });
      if (p.audio.length && !v.heard && !out.has(`${v.device}#back`))
        out.set(`${v.device}#back`, { device: v.device, title, says: `the sound of ${title} back into this computer, for its part’s processors of audio`, met: !!v.back });
    }
  return [...out.values()];
}
