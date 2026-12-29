/**
 * A play as one tree of groups (decision 193): a group is a split, its parts and a join, and stands wherever a feature or
 * an instrument does. The play itself is the outermost one: its score arranged into parts, each through its chain, the
 * mixer joining them; a part on several voices holds another, its notes copied to each voice and mixed again. The stage's
 * graph and its table read their parts from this tree, so both are laid out one way. Nothing of it is kept: it is read
 * from the play's parts, chains and mix as the format has them. Pure.
 */
import { groupHex } from '@yggi/cell-ui/dsp';
import type { MixGroup } from '../format/play';
import { groupedOrder } from './mix-groups';
import type { ChainPlace, GraphGroup, GraphPart, GraphFeature, GraphVoice, StageGraphIn } from './stage-graph';

/** How a group's notes come to its parts: each part's own (`part`), all of them to every part (`copy`), or as its rule tells them apart (`rule`). */
export type SplitBy = 'part' | 'copy' | 'rule';

/** What a chain passes, in order: a feature on its notes or its sound, a voice that turns one into the other, or a group. */
export type ChainStep =
  | { readonly kind: 'feature'; readonly signal: 'events' | 'audio'; readonly feature: GraphFeature; readonly at: ChainPlace }
  | { readonly kind: 'voice'; readonly voice: GraphVoice }
  | { readonly kind: 'group'; readonly group: PlayGroup };

/** One part of a group: its id, what it passes in turn, and the play's part, or the group of its parts, it stands for where it is one. */
export interface GroupPart {
  readonly id: string;
  readonly steps: readonly ChainStep[];
  readonly part?: GraphPart;
  readonly bus?: GraphGroup;
}

/** A split, its parts and the mixer that joins them; none, where they are mixed elsewhere (a setup's live parts). */
export interface PlayGroup {
  readonly by: SplitBy;
  readonly parts: readonly GroupPart[];
  readonly join?: 'mixer';
}

/**
 * The play as its outermost group and what goes with it: its own processors, which each part's notes go through on their
 * own once they are arranged (an arpeggio on every part arpeggiates each, not the whole), and its main chain past the mixer.
 */
export interface PlayTree {
  readonly each: readonly ChainStep[];
  readonly group: PlayGroup;
  readonly after: readonly ChainStep[];
}

const staged = (features: readonly GraphFeature[], signal: 'events' | 'audio', chain: ChainPlace['chain'], part?: string): ChainStep[] =>
  features.map((feature, index) => ({ kind: 'feature', signal, feature, at: { chain, ...(part !== undefined ? { part } : {}), index } }));

/** A part's voices: the one it plays on, or a group of them, its notes copied to each. */
function voiced(p: GraphPart): ChainStep[] {
  const voices = p.voices.map((voice): ChainStep => ({ kind: 'voice', voice }));
  if (voices.length < 2) return voices;
  return [{ kind: 'group', group: { by: p.split ? 'rule' : 'copy', parts: voices.map((v, i) => ({ id: `${p.id}/${i}`, steps: [v] })), join: 'mixer' } }];
}

/** A play, as its stage has it, read as a tree of groups. */
export function treeOf(g: StageGraphIn): PlayTree {
  const groups = g.groups ?? [];
  const one = (id: string): GroupPart[] => {
    const p = g.parts.find((x) => x.id === id);
    if (p) return [{ id: p.id, part: p, steps: [...staged(p.events, 'events', 'events', p.id), ...voiced(p), ...staged(p.audio, 'audio', 'audio', p.id)] }];
    // (parts mixed among themselves, step 5: a group whose join its own processors of audio follow)
    const b = groups.find((x) => x.id === id);
    return b
      ? [{ id: b.id, bus: b, steps: [{ kind: 'group', group: { by: 'part', parts: b.parts.flatMap(one), join: 'mixer' } }, ...staged(b.audio, 'audio', 'group', b.id)] }]
      : [];
  };
  const inner = new Set(groups.flatMap((b) => b.parts));
  // (each group where the first of its parts stands)
  const outer: string[] = [];
  for (const p of g.parts) {
    let id = p.id;
    for (let b = groups.find((x) => x.parts.includes(id)); b; b = groups.find((x) => x.parts.includes(id))) id = b.id;
    if (!inner.has(id) && !outer.includes(id)) outer.push(id);
  }
  return {
    each: staged(g.every, 'events', 'every'),
    group: {
      by: 'part',
      parts: outer.flatMap(one),
      ...(g.mixed ? { join: 'mixer' as const } : {}),
    },
    after: staged(g.main, 'audio', 'main'),
  };
}

/** The features of a chain on its notes, or on its sound, each with its place. */
export const featuresIn = (steps: readonly ChainStep[], signal: 'events' | 'audio') => steps.flatMap((s) => (s.kind === 'feature' && s.signal === signal ? [s] : []));

/** The play's own parts in a group, in order, those of the groups within it too. */
export const partsIn = (g: PlayGroup): GroupPart[] => g.parts.flatMap((p) => (p.part ? [p] : p.steps.flatMap((s) => (s.kind === 'group' ? partsIn(s.group) : []))));

/** The groups of parts within a group (its buses), each after those it holds. */
export const busesIn = (g: PlayGroup): (GroupPart & { readonly bus: GraphGroup })[] =>
  g.parts.flatMap((p) => (p.bus ? [...p.steps.flatMap((s) => (s.kind === 'group' ? busesIn(s.group) : [])), { ...p, bus: p.bus }] : []));

/** The voices of a chain, in order, those of the groups in it too. */
export const voicesIn = (steps: readonly ChainStep[]): GraphVoice[] =>
  steps.flatMap((s) => (s.kind === 'voice' ? [s.voice] : s.kind === 'group' ? s.group.parts.flatMap((p) => voicesIn(p.steps)) : []));

/** A part as a column of the stage's table: its id, its name, its colour, its place from 0. */
export interface StageColumn {
  readonly id: string;
  readonly label: string;
  readonly colour: string;
  readonly at: number;
}

/** What a column is called by where its part is not the score's: an audio part's, a live one's. */
export const audioColumn = (name: string): string => `audio:${name}`;
export const liveColumn = (name: string): string => `live:${name}`;

/**
 * The parts of a play's outermost group as columns, in the order both lenses draw them: the score's, then its audio
 * parts, then its live ones, each in a colour of its own; a score of one part alone in the accent. Parts in a group stand side by side, where the
 * first of them would, in the colours they had.
 */
export function stageColumns(
  scored: readonly { readonly id: string; readonly label: string }[],
  audio: readonly string[] = [],
  live: readonly string[] = [],
  groups: readonly MixGroup[] = [],
  nameOf: (id: string) => string | undefined = () => undefined,
): StageColumn[] {
  const all = [...scored, ...audio.map((name) => ({ id: audioColumn(name), label: name })), ...live.map((name) => ({ id: liveColumn(name), label: name }))];
  const coloured = all.map(({ id, label }, i) => ({ id, label, colour: scored.length === 1 && i === 0 ? 'var(--accent)' : groupHex(i) }));
  return (groups.length ? groupedOrder(coloured, (c) => nameOf(c.id), groups) : coloured).map((c, at) => ({ ...c, at }));
}
