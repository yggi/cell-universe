/**
 * A play's live parts (decision 184, on the stage from decision 185's step 8): each a named part played from a device or
 * this computer (`from`, its channel), through its processors of events into an instrument, its processors of audio
 * after. A performance keeps them among its other parts (`others`), as a setup keeps its own (`parts`). Pure.
 */
import { chainYaml, type PlayPart } from '../format/play';
import { chainOfVoicing, voicingsOfChain, type Performance } from './performance';
import { settledSplits } from './voice-split';

/** A part played live: from a device or this computer, not a score's part. */
export const isLivePart = (x: PlayPart): boolean => x.from !== undefined && x.part === undefined && x.audio === undefined;

/** Where a part's notes come from beside its score (decision 202): this computer's keys, or a device, on a channel or any. */
export interface PartInput {
  readonly from: string;
  readonly channel?: number | readonly number[];
}
const inputOf = (x: PlayPart): PartInput => ({ from: x.from!, ...(x.channel !== undefined ? { channel: x.channel } : {}) });

/** A live part's further inputs are live parts of the same chain, named after it: `Live 1`, then `Live 1 + 2`. */
const FURTHER = /^(.*) \+ ([2-9]|\d{2,})$/;
const furtherName = (name: string, n: number) => `${name} + ${n}`;
const sameChain = (a: PlayPart, b: PlayPart) => !!a.chain && !!b.chain && JSON.stringify(chainYaml(a.chain)) === JSON.stringify(chainYaml(b.chain));
/** The live part an entry is a further input of; none where it is a part of its own. */
function inputFor(x: PlayPart, all: readonly PlayPart[]): PlayPart | undefined {
  const name = x.name && FURTHER.exec(x.name)?.[1];
  const of = name ? all.find((y) => y.name === name) : undefined;
  return of && sameChain(x, of) ? of : undefined;
}

/** Live parts as columns: each part with its further inputs, those not live passed by. */
export function liveColumnsOf(parts: readonly PlayPart[]): { readonly part: PlayPart; readonly more: readonly PlayPart[] }[] {
  const live = parts.filter(isLivePart);
  return live.filter((x) => !inputFor(x, live)).map((part) => ({ part, more: live.filter((x) => inputFor(x, live) === part) }));
}

/** Every live entry as written, in order, each named (`Live 1` where its page names none): the parts and their further inputs. */
export function liveEntriesOf(p: Pick<Performance, 'others'>): PlayPart[] {
  const live = (p.others ?? []).filter(isLivePart);
  const taken = new Set(live.map((x) => x.name));
  let n = 0;
  return live.map((x) => {
    if (x.name) return x;
    do n++;
    while (taken.has(`Live ${n}`));
    return { ...x, name: `Live ${n}` };
  });
}

/** Its live parts, in order, each named, a part's further inputs not among them. */
export const livePartsOf = (p: Pick<Performance, 'others'>): PlayPart[] => liveColumnsOf(liveEntriesOf(p)).map((x) => x.part);

/** Its live parts set anew, each with the further inputs it had, on its chain as it is now; its other parts kept where they were. */
export function withLiveParts<P extends Pick<Performance, 'others'>>(p: P, parts: readonly PlayPart[]): P {
  const had = liveColumnsOf(liveEntriesOf(p));
  const given = new Set(parts.map((x) => x.name));
  const all = parts.flatMap((x) => {
    const more = had.find((c) => c.part.name === x.name)?.more ?? [];
    return [x, ...more.filter((m) => !given.has(m.name)).map((m) => ({ ...m, ...(x.chain ? { chain: x.chain } : {}) }))];
  });
  return withEntries(p, all);
}

/** Its live entries set anew as they are, its other parts kept where they were. */
function withEntries<P extends Pick<Performance, 'others'>>(p: P, entries: readonly PlayPart[]): P {
  const others = [...(p.others ?? []).filter((x) => !isLivePart(x)), ...entries];
  const { others: _, ...rest } = p;
  return (others.length ? { ...rest, others } : rest) as P;
}

/** What a live part is played from, in order, its own first. */
export const liveInputsOf = (p: Pick<Performance, 'others'>, name: string): PartInput[] =>
  liveColumnsOf(liveEntriesOf(p))
    .filter((c) => c.part.name === name)
    .flatMap((c) => [c.part, ...c.more].map(inputOf));

/** A live part's inputs set anew, one at least: its own the first, the others entries of its chain. */
export function withLiveInputs<P extends Pick<Performance, 'others'>>(p: P, name: string, inputs: readonly PartInput[]): P {
  if (!inputs.length) return p;
  return withEntries(
    p,
    liveColumnsOf(liveEntriesOf(p)).flatMap(({ part, more }) => {
      if (part.name !== name) return [part, ...more];
      const { from: _, channel: __, ...rest } = part;
      return inputs.map((x, i) => ({ ...x, ...rest, name: i ? furtherName(name, i + 1) : name }));
    }),
  );
}

/** An entry that plays a controller into a part of the score (decision 186): its part and its source, no chain of its own. */
const isInputEntry = (x: PlayPart): boolean => x.part !== undefined && x.from !== undefined && x.score === undefined && !x.chain;

/** The controllers played into a part of the score, in order. */
export const partInputsOf = (p: Pick<Performance, 'others'>, part: string): PartInput[] => (p.others ?? []).filter((x) => isInputEntry(x) && x.part === part).map(inputOf);

/** A part of the score's controllers set anew. */
export function withPartInputs<P extends Pick<Performance, 'others'>>(p: P, part: string, inputs: readonly PartInput[]): P {
  const others = [...(p.others ?? []).filter((x) => !(isInputEntry(x) && x.part === part)), ...inputs.map((x) => ({ part, ...x }))];
  const { others: _, ...rest } = p;
  return (others.length ? { ...rest, others } : rest) as P;
}

/** A part of the score made an input of a live part: its notes into the live part's chain in place of its own voices, the live part's controllers its own. */
export function withScoreInput(p: Performance, name: string, part: string): Performance {
  const live = livePartsOf(p).find((x) => x.name === name);
  if (!live?.chain) return p;
  const inputs = [...partInputsOf(p, part), ...liveInputsOf(p, name)].filter((x, i, all) => all.findIndex((y) => y.from === x.from) === i);
  const at = p.voicings.findIndex((v) => v.part === part);
  const rest = p.voicings.filter((v) => v.part !== part);
  const voicings = [...rest];
  voicings.splice(at < 0 ? rest.length : at, 0, ...voicingsOfChain(part, live.chain, [], undefined));
  const { [part]: _, ...splits } = p.splits ?? {};
  const { splits: __, ...plain } = p;
  const next = withPartInputs(
    withLiveParts(
      { ...plain, voicings, ...(Object.keys(splits).length ? { splits } : {}) },
      livePartsOf(p).filter((x) => x.name !== name),
    ),
    part,
    inputs,
  );
  return settledSplits(next);
}

/** Whether the score may be taken off a part: a controller plays it too, and it has one voice, which a live part holds. */
export const scoreRemovable = (p: Performance, part: string): boolean => partInputsOf(p, part).length > 0 && p.voicings.filter((v) => v.part === part).length === 1;

/** The score taken off a part, what `withScoreInput` puts on: its controllers play its chain as a live part. */
export function withoutScoreInput(p: Performance, part: string): Performance {
  if (!scoreRemovable(p, part)) return p;
  const inputs = partInputsOf(p, part);
  const name = livePartName(liveEntriesOf(p));
  const chain = chainOfVoicing(p.voicings.find((v) => v.part === part)!);
  const off = withPartInputs({ ...p, voicings: p.voicings.filter((v) => v.part !== part) }, part, []);
  return withLiveInputs(withLiveParts(off, [...livePartsOf(p), { ...inputs[0]!, name, chain }]), name, inputs);
}

/** A name for a new live part none of `parts` has: `Live 1`, `Live 2`. */
export function livePartName(parts: readonly PlayPart[]): string {
  const taken = new Set(parts.map((x) => x.name));
  let n = 1;
  while (taken.has(`Live ${n}`)) n++;
  return `Live ${n}`;
}

/** A live part from a source into an instrument (a voicing's target: `browser`, `<page>#<voice>`, a page). */
export const livePartOf = (from: string, to: string, name: string): PlayPart => ({ from, name, chain: chainOfVoicing({ part: '', to }) });

/** Where a live part plays: its first instrument's target, as a voicing names it. */
export const liveTargetOf = (x: PlayPart): string | undefined => (x.chain ? voicingsOfChain('', x.chain, [], undefined)[0]?.to : undefined);

/** A live part on another instrument, its processors of events and of audio kept. */
export function withLiveTarget(x: PlayPart, to: string): PlayPart {
  const c = chainOfVoicing({ part: '', to });
  const { layers: _, instrument: __, ...was } = x.chain ?? { events: [], audio: [] };
  return { ...x, chain: { ...was, instrument: c.instrument! } };
}

/** A live part's processors of events set anew, their values kept by place where a processor stays. */
export function withLiveEvents(x: PlayPart, events: readonly string[]): PlayPart {
  const c = x.chain ?? { events: [], audio: [] };
  const values = events.map((e) => c.eventValues?.[c.events.indexOf(e)]);
  const { eventValues: _, ...rest } = c;
  return { ...x, chain: { ...rest, events: [...events], ...(values.some((v) => v) ? { eventValues: values } : {}) } };
}

/** A live part's processors of audio set anew, their values kept by place. */
export function withLiveAudio(x: PlayPart, audio: readonly string[]): PlayPart {
  const c = x.chain ?? { events: [], audio: [] };
  const values = audio.map((a) => c.audioValues?.[c.audio.indexOf(a)]);
  const { audioValues: _, ...rest } = c;
  return { ...x, chain: { ...rest, audio: [...audio], ...(values.some((v) => v) ? { audioValues: values } : {}) } };
}
