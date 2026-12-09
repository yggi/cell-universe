/**
 * Which channels an audio route takes and how they meet (cell-universe#204): a route's `channels` names those it takes
 * at either end, all of a jack's where it says none; the owner's rules join them (2026-12-09): as many out as in, each
 * to its own; several into one, summed; one into several, the same signal on each. A stereo input is split into two
 * mono inputs, or a stereo output into two mono outputs, by routes that each take one of its channels. Pure.
 */

import type { RouteChannels } from '../format/library';
import type { JackStream } from '../devices/jacks';

/** How a route's channels meet: each to its own, summed into one, or one doubled onto several. */
export type Joining = 'pairs' | 'sum' | 'double';

/** A route's channels as they meet: those it takes at each end, how, in words, and what is wrong where something is. */
export interface ChannelPlan {
  readonly out: readonly number[];
  readonly in: readonly number[];
  readonly how: Joining;
  /** Where it isn't every channel each to its own: `L+R → 2`, `1 → L R`; empty where it is. */
  readonly words: string;
  readonly problem?: string;
}

/** A stream's channels' names: its own, else L and R for two, else their numbers. */
export function channelNames(stream: Pick<JackStream, 'channels' | 'names'> | undefined): readonly string[] {
  const n = stream?.channels ?? 1;
  if (stream?.names?.length === n) return stream.names;
  return n === 2 ? ['L', 'R'] : Array.from({ length: n }, (_, i) => String(i + 1));
}

const all = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/**
 * How an audio route's channels meet, from its two ends' streams and its `channels`: a stream whose channels aren't
 * declared is taken to have as many as the other end takes. None where neither end's channels are known.
 */
export function channelPlan(
  out: Pick<JackStream, 'channels' | 'names'> | undefined,
  into: Pick<JackStream, 'channels' | 'names'> | undefined,
  given: RouteChannels | undefined,
): ChannelPlan | undefined {
  if (!out?.channels && !into?.channels && !given) return undefined;
  const outN = out?.channels ?? (given?.out?.length || into?.channels || 1);
  const inN = into?.channels ?? (given?.in?.length || out?.channels || 1);
  const o = given?.out ?? all(outN);
  const i = given?.in ?? all(inN);
  const outNames = channelNames({ channels: outN, ...(out?.names ? { names: out.names } : {}) });
  const inNames = channelNames({ channels: inN, ...(into?.names ? { names: into.names } : {}) });
  const name = (names: readonly string[], c: number) => names[c - 1] ?? String(c);
  const how: Joining = o.length === i.length ? 'pairs' : i.length === 1 ? 'sum' : 'double';
  const outside = [...o.filter((c) => c > outN).map((c) => `out ${c} of ${outN}`), ...i.filter((c) => c > inN).map((c) => `in ${c} of ${inN}`)];
  const problem = outside.length
    ? `it takes channel ${outside.join(' and ')}`
    : o.length !== i.length && o.length > 1 && i.length > 1
      ? `${o.length} channels into ${i.length}: say which go where in two routes`
      : undefined;
  const plain = how === 'pairs' && o.length === outN && i.length === inN && o.every((c, k) => c === i[k]);
  const side = (cs: readonly number[], names: readonly string[], joined: boolean) => cs.map((c) => name(names, c)).join(joined ? '+' : ' ');
  const words = plain ? '' : `${side(o, outNames, how === 'sum')} → ${side(i, inNames, false)}`;
  return { out: o, in: i, how, words, ...(problem ? { problem } : {}) };
}

/** A route's `channels` that names nothing but every channel at both ends, each to its own, is none. */
export function channelsWritten(c: RouteChannels | undefined): RouteChannels | undefined {
  if (!c) return undefined;
  const out = c.out?.length ? c.out : undefined;
  const into = c.in?.length ? c.in : undefined;
  return out || into ? { ...(out ? { out } : {}), ...(into ? { in: into } : {}) } : undefined;
}

/** A choice of channels for a route between two streams, in words, the first the route's default: what a menu offers. */
export interface ChannelChoice {
  readonly channels: RouteChannels | undefined;
  readonly words: string;
}

/** Every way a route may take its ends' channels, one each or all of each, the default (all of each) first. */
export function channelChoices(out: Pick<JackStream, 'channels' | 'names'> | undefined, into: Pick<JackStream, 'channels' | 'names'> | undefined): ChannelChoice[] {
  // a stream whose channels aren't declared taken as the other end's, as a plan takes it
  const outN = out?.channels ?? into?.channels ?? 1;
  const inN = into?.channels ?? out?.channels ?? 1;
  const sides = (n: number): (readonly number[] | undefined)[] => [undefined, ...(n > 1 ? all(n).map((c) => [c]) : [])];
  const out_: ChannelChoice[] = [];
  for (const o of sides(outN))
    for (const i of sides(inN)) {
      const channels = channelsWritten({ ...(o ? { out: o } : {}), ...(i ? { in: i } : {}) });
      const plan = channelPlan(out, into, channels);
      if (!plan || plan.problem) continue;
      const how = plan.how === 'sum' ? ', summed' : plan.how === 'double' ? ', the same on each' : '';
      out_.push({ channels, words: (plan.words || 'each to its own') + how });
    }
  return out_;
}
