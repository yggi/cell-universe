/**
 * A play as one tree of groups (decision 193): a group is a split, its parts and a join, and stands wherever a stage or
 * an instrument does. The play itself is the outermost one: its score arranged into parts, each through its chain, the
 * mixer joining them; a part on several voices holds another, its notes copied to each voice and mixed again. The stage's
 * graph and its table read their parts from this tree, so both are laid out one way. Nothing of it is kept: it is read
 * from the play's parts, chains and mix as the format has them. Pure.
 */
import { groupHex } from '@yggi/cell-ui/dsp';
import type { ChainPlace, GraphPart, GraphStage, GraphVoice, StageGraphIn } from './stage-graph';

/** How a group's notes come to its parts: each part's own (`part`), or all of them to every part (`copy`). */
export type SplitBy = 'part' | 'copy';

/** What a chain passes, in order: a stage on its notes or its sound, a voice that turns one into the other, or a group. */
export type ChainStep =
  | { readonly kind: 'stage'; readonly signal: 'events' | 'audio'; readonly stage: GraphStage; readonly at: ChainPlace }
  | { readonly kind: 'voice'; readonly voice: GraphVoice }
  | { readonly kind: 'group'; readonly group: PlayGroup };

/** One part of a group: its id, what it passes in turn, and the play's part it stands for where it is one. */
export interface GroupPart {
  readonly id: string;
  readonly steps: readonly ChainStep[];
  readonly part?: GraphPart;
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

const staged = (stages: readonly GraphStage[], signal: 'events' | 'audio', chain: ChainPlace['chain'], part?: string): ChainStep[] =>
  stages.map((stage, index) => ({ kind: 'stage', signal, stage, at: { chain, ...(part !== undefined ? { part } : {}), index } }));

/** A part's voices: the one it plays on, or a group of them, its notes copied to each. */
function voiced(p: GraphPart): ChainStep[] {
  const voices = p.voices.map((voice): ChainStep => ({ kind: 'voice', voice }));
  if (voices.length < 2) return voices;
  return [{ kind: 'group', group: { by: 'copy', parts: voices.map((v, i) => ({ id: `${p.id}/${i}`, steps: [v] })), join: 'mixer' } }];
}

/** A play, as its stage has it, read as a tree of groups. */
export function treeOf(g: StageGraphIn): PlayTree {
  return {
    each: staged(g.every, 'events', 'every'),
    group: {
      by: 'part',
      parts: g.parts.map((p) => ({ id: p.id, part: p, steps: [...staged(p.events, 'events', 'events', p.id), ...voiced(p), ...staged(p.audio, 'audio', 'audio', p.id)] })),
      ...(g.mixed ? { join: 'mixer' as const } : {}),
    },
    after: staged(g.main, 'audio', 'main'),
  };
}

/** The stages of a chain on its notes, or on its sound, each with its place. */
export const stagesIn = (steps: readonly ChainStep[], signal: 'events' | 'audio') => steps.flatMap((s) => (s.kind === 'stage' && s.signal === signal ? [s] : []));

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
 * parts, then its live ones, each in a colour of its own; a score of one part alone in the accent.
 */
export function stageColumns(scored: readonly { readonly id: string; readonly label: string }[], audio: readonly string[] = [], live: readonly string[] = []): StageColumn[] {
  const all = [...scored, ...audio.map((name) => ({ id: audioColumn(name), label: name })), ...live.map((name) => ({ id: liveColumn(name), label: name }))];
  return all.map(({ id, label }, at) => ({ id, label, at, colour: scored.length === 1 && at === 0 ? 'var(--accent)' : groupHex(at) }));
}
