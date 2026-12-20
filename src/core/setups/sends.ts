/**
 * A device as a stage of audio (decision 185, the owner's ask of 2026-12-20): a pedal or a rack between two processors
 * of a chain, reached by a send out of an audio interface and its return into one. Which interface and which of its
 * channels come from the setup's audio routes (decision 127): a route from an interface into the device, and one from
 * the device back into the same interface. Pure.
 */
import type { Route } from '../format/library';

/** The channels an interface sends a device's stage on and takes it back from, each from 1, a pair or one. */
export interface SendReturn {
  /** The audio interface both routes go through, by its page. */
  readonly via: string;
  readonly out: readonly number[];
  readonly in: readonly number[];
}

/** A stereo pair where a route names no channels: its jack's first two. */
const PAIR = [1, 2] as const;
/** At most a pair each way: a stage is mono or stereo. */
const pair = (xs: readonly number[] | undefined): readonly number[] => (xs?.length ? [...xs].sort((a, b) => a - b).slice(0, 2) : PAIR);

/** The send and return a setup's routes give a device, through an interface `isInterface` says it is; why not. */
export function sendReturnOf(routes: readonly Route[], device: string, title: string, isInterface: (name: string) => boolean): SendReturn | { readonly why: string } {
  const audio = routes.filter((r) => r.signal === 'audio');
  const sends = audio.filter((r) => r.to === device && isInterface(r.from));
  if (!sends.length) return { why: `no audio route of its setup goes from an interface into ${title}: draw one on its Routes` };
  for (const send of sends) {
    const back = audio.find((r) => r.from === device && r.to === send.from);
    if (back) return { via: send.from, out: pair(send.channels?.out), in: pair(back.channels?.in) };
  }
  return { why: `no audio route of its setup comes back from ${title} into the interface that sends to it` };
}
