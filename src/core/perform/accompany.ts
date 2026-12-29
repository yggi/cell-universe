/**
 * A play's parts of other scores played with its own (decision 184, #350 step 5): each other score laid beside the
 * play's as an audition's accompaniment is (decision 160), looped to the longer one's bars at the play's tempo, its parts'
 * chains its voices. Pure.
 */
import type { MidiFile } from '../midi/smf';
import { duet } from './duet';
import type { FeatureValues } from '../format/play';
import { voicingsOfChain, type Performance } from './performance';
import { settledSplits } from './voice-split';

/**
 * The play's score with every other score its parts name laid beside it, and its performance with those parts' voices; a
 * score that can't be had (`scoreOf` gives none) is passed by, its parts with it.
 */
export function accompanied(file: MidiFile, p: Performance, scoreOf: (name: string) => MidiFile | undefined): { readonly file: MidiFile; readonly performance: Performance } {
  const others = (p.others ?? []).filter((x) => x.part !== undefined && x.score !== undefined && x.chain);
  if (!others.length) return { file, performance: p };
  let at = file;
  const voicings = [...p.voicings];
  const splits: Record<string, FeatureValues> = { ...p.splits };
  for (const score of [...new Set(others.map((x) => x.score!))]) {
    const other = scoreOf(score);
    if (!other) continue;
    const d = duet(at, other);
    at = d.file;
    for (const x of others.filter((o) => o.score === score)) {
      const [track = '0', channel = '0'] = x.part!.split(':');
      const part = `${Number(track) + d.split}:${channel}`;
      if (x.chain!.split) splits[part] = x.chain!.split;
      voicings.push(...voicingsOfChain(part, x.chain!, [], undefined));
    }
  }
  return { file: at, performance: settledSplits({ ...p, voicings, ...(Object.keys(splits).length ? { splits } : {}) }) };
}
