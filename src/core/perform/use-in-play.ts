// An instrument's or a processor's page used in a play that exists (decision 190 step 5): the slots of the play it fits,
// and the play with it put in one. An instrument takes a part's voice; a processor of events goes on a part's chain or on
// every part's; a processor of audio on a part's sound or on the main chain. Nothing here reads the library.
import type { ScorePart } from '../midi/parts';
import type { Performance } from './performance';
import { eventsOfPart, withEvents } from './rig';

/** What a page puts into a play: its instrument with its knobs, or a processor of events or of audio, by its page's name. */
export type PlaySubject =
  | { readonly kind: 'instrument'; readonly to: string; readonly knobs?: Readonly<Record<string, number>> }
  | { readonly kind: 'events'; readonly name: string }
  | { readonly kind: 'audio'; readonly name: string };

/** A place in a play it fits: its id (`voice:<part>`, `events:<part>`, `events:every`, `audio:<part>`, `audio:main`) and its words. */
export interface PlaySlot {
  readonly id: string;
  readonly label: string;
}

/** A play's processors on one stage at most once; a chain no longer than this. */
const CHAIN_MOST = 8;

/** The slots of a play a subject fits, in the play's order: every part's first, then each part's. */
export function slotsFor(subject: PlaySubject, p: Performance, parts: readonly ScorePart[]): PlaySlot[] {
  const voiced = parts.filter((x) => p.voicings.some((v) => v.part === x.id));
  if (subject.kind === 'instrument') return voiced.map((x) => ({ id: `voice:${x.id}`, label: `${x.label}’s voice` }));
  if (subject.kind === 'events') {
    const every = (p.events ?? []).includes(subject.name) || (p.events?.length ?? 0) >= CHAIN_MOST ? [] : [{ id: 'events:every', label: 'Every part, before it is split' }];
    const each = voiced
      .filter((x) => !x.drums && !eventsOfPart(p, x.id).includes(subject.name) && eventsOfPart(p, x.id).length < CHAIN_MOST)
      .map((x) => ({ id: `events:${x.id}`, label: `${x.label}’s events` }));
    return [...every, ...each];
  }
  const main = (p.mix?.main ?? []).includes(subject.name) ? [] : [{ id: 'audio:main', label: 'The master, after every part' }];
  const each = voiced
    .filter((x) => !(p.voicings.find((v) => v.part === x.id)?.audio ?? []).includes(subject.name))
    .map((x) => ({ id: `audio:${x.id}`, label: `${x.label}’s sound` }));
  return [...each, ...main];
}

/** The play with the subject put in a slot of it: last on a chain, or a part's voices replaced by the instrument. */
export function putInSlot(p: Performance, slot: string, subject: PlaySubject): Performance {
  const [kind, ...rest] = slot.split(':');
  const part = rest.join(':');
  if (subject.kind === 'instrument' && kind === 'voice') {
    const at = p.voicings.findIndex((v) => v.part === part);
    if (at < 0) return p;
    const was = p.voicings[at]!;
    // (its chain, its transposition and its place in the mix kept; the old instrument's sound let go)
    const { knobs: _k, sweeps: _s, chosen: _c, ...kept } = was;
    const voice = { ...kept, to: subject.to, ...(subject.knobs && Object.keys(subject.knobs).length ? { knobs: { ...subject.knobs } } : {}) };
    return { ...p, voicings: [...p.voicings.slice(0, at).filter((v) => v.part !== part), voice, ...p.voicings.slice(at + 1).filter((v) => v.part !== part)] };
  }
  if (subject.kind === 'events' && kind === 'events')
    return part === 'every' ? { ...p, events: [...(p.events ?? []), subject.name] } : withEvents(p, part, [...eventsOfPart(p, part), subject.name]);
  if (subject.kind === 'audio' && kind === 'audio') {
    if (part === 'main') return { ...p, mix: { strips: p.mix?.strips ?? [], ...p.mix, main: [...(p.mix?.main ?? []), subject.name] } };
    return { ...p, voicings: p.voicings.map((v) => (v.part === part ? { ...v, audio: [...(v.audio ?? []), subject.name] } : v)) };
  }
  return p;
}
