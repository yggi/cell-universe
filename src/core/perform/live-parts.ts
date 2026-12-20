/**
 * A play's live parts (decision 184, on the stage from decision 185's step 8): each a named part played from a device or
 * this computer (`from`, its channel), through its processors of events into an instrument, its processors of audio
 * after. A performance keeps them among its other parts (`others`), as a setup keeps its own (`parts`). Pure.
 */
import type { PlayPart } from '../format/play';
import { chainOfVoicing, voicingsOfChain, type Performance } from './performance';

/** A part played live: from a device or this computer, not a score's part. */
export const isLivePart = (x: PlayPart): boolean => x.from !== undefined && x.part === undefined && x.audio === undefined;

/** Its live parts, in order, each named (`Live 1` where its page names none). */
export function livePartsOf(p: Pick<Performance, 'others'>): PlayPart[] {
  let n = 0;
  return (p.others ?? []).filter(isLivePart).map((x) => (x.name ? x : { ...x, name: `Live ${++n}` }));
}

/** Its live parts set anew, its other parts kept where they were. */
export function withLiveParts<P extends Pick<Performance, 'others'>>(p: P, parts: readonly PlayPart[]): P {
  const others = [...(p.others ?? []).filter((x) => !isLivePart(x)), ...parts];
  const { others: _, ...rest } = p;
  return (others.length ? { ...rest, others } : rest) as P;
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
