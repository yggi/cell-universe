// An instrument's or a processor's page used in a play that exists (decision 190 step 5): the slots of the play it fits,
// and the play with it put in one. An instrument takes a part's voice; a processor of events goes on a part's chain or on
// every part's; a processor of audio on a part's sound or on the main chain. Nothing here reads the library.
import { EFFECTS_MOST, FEATURES_MOST, type FeatureValues } from '../format/play';
import type { ScorePart } from '../midi/parts';
import type { Performance } from './performance';
import { audioPartName, audioPartsOf, withAudioParts } from './audio-parts';
import { livePartsOf, withLiveEvents, withLiveParts } from './live-parts';
import { mixEffectsOf, withEffect, withEffectAudio } from './mix-effects';
import { mixGroupsOf, withGroupAudio, withMix } from './mix-groups';
import { eventsOfPart, withEvents } from './rig';
import { settledSplits } from './voice-split';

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
    const every = (p.events ?? []).includes(subject.name) || (p.events?.length ?? 0) >= CHAIN_MOST ? [] : [{ id: 'events:every', label: 'Every part, each on its own' }];
    const each = voiced
      .filter((x) => !x.drums && !eventsOfPart(p, x.id).includes(subject.name) && eventsOfPart(p, x.id).length < CHAIN_MOST)
      .map((x) => ({ id: `events:${x.id}`, label: `${x.label}’s events` }));
    return [...every, ...each];
  }
  const groups = mixGroupsOf(p)
    .filter((g) => !g.audio.includes(subject.name) && g.audio.length < FEATURES_MOST)
    .map((g) => ({ id: `audio:group:${g.name}`, label: `${g.name}, its parts together` }));
  const effects = mixEffectsOf(p)
    .filter((e) => !e.audio.includes(subject.name) && e.audio.length < FEATURES_MOST)
    .map((e) => ({ id: `audio:effect:${e.name}`, label: `${e.name}, shared by the parts` }));
  const shared = mixEffectsOf(p).length < EFFECTS_MOST ? [{ id: 'effect', label: 'A new effect the parts share' }] : [];
  const main = (p.mix?.main ?? []).includes(subject.name) ? [] : [{ id: 'audio:main', label: 'The master, after every part' }];
  const each = voiced
    .filter((x) => !(p.voicings.find((v) => v.part === x.id)?.audio ?? []).includes(subject.name))
    .map((x) => ({ id: `audio:${x.id}`, label: `${x.label}’s sound` }));
  return [...each, ...groups, ...effects, ...shared, ...main];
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
    return settledSplits({ ...p, voicings: [...p.voicings.slice(0, at).filter((v) => v.part !== part), voice, ...p.voicings.slice(at + 1).filter((v) => v.part !== part)] });
  }
  if (subject.kind === 'events' && kind === 'events')
    return part === 'every' ? { ...p, events: [...(p.events ?? []), subject.name] } : withEvents(p, part, [...eventsOfPart(p, part), subject.name]);
  if (subject.kind === 'audio' && kind === 'effect') return withEffect(p, subject.name);
  if (subject.kind === 'audio' && kind === 'audio') {
    if (part === 'main') return withMix(p, { main: [...(p.mix?.main ?? []), subject.name] });
    if (part.startsWith('group:')) {
      const g = mixGroupsOf(p).find((x) => `group:${x.name}` === part);
      return g ? withGroupAudio(p, g.name, [...g.audio, subject.name]) : p;
    }
    if (part.startsWith('effect:')) {
      const e = mixEffectsOf(p).find((x) => `effect:${x.name}` === part);
      return e ? withEffectAudio(p, e.name, [...e.audio, subject.name]) : p;
    }
    return { ...p, voicings: p.voicings.map((v) => (v.part === part ? { ...v, audio: [...(v.audio ?? []), subject.name] } : v)) };
  }
  return p;
}

/**
 * The play with a page or a voice added to one of its places, as the play's "+" adds (decision 191): a voice as one
 * more layer of a part (its part's processors of events with it), a processor last on its chain (every part's, a
 * part's, a live part's `events-of:<name>`, a part's sound, the master, an audio part's `audio-of:<name>`), a recording
 * (or `input`, this computer's first two inputs) as an audio part, an output. Unchanged where the place takes it not.
 * `values`: what a processor is set to there (a group, its parts; decision 193).
 */
export function addInSlot(p: Performance, slot: string, id: string, values?: FeatureValues): Performance {
  const [kind, ...rest] = slot.split(':');
  const at = rest.join(':');
  if (kind === 'voice') {
    if (p.voicings.some((v) => v.part === at && v.to === id)) return p;
    return settledSplits(withEvents({ ...p, voicings: [...p.voicings, { part: at, to: id }] }, at, eventsOfPart(p, at)));
  }
  if (kind === 'events' || kind === 'audio') {
    const next = putInSlot(p, slot, { kind, name: id });
    if (!values) return next;
    const set = (features: readonly string[], was: readonly (FeatureValues | undefined)[] | undefined) => features.map((s, i) => (s === id ? values : was?.[i]));
    if (kind === 'audio') {
      if (at === 'main') return withMix(next, { mainValues: set(next.mix?.main ?? [], next.mix?.mainValues) });
      const g = mixGroupsOf(next).find((x) => `group:${x.name}` === at);
      if (g) return withGroupAudio(next, g.name, g.audio, set(g.audio, g.audioValues));
      const e = mixEffectsOf(next).find((x) => `effect:${x.name}` === at);
      if (e) return withEffectAudio(next, e.name, e.audio, set(e.audio, e.audioValues));
      return { ...next, voicings: next.voicings.map((v) => (v.part === at ? { ...v, audioValues: set(v.audio ?? [], v.audioValues) } : v)) };
    }
    if (at === 'every') return { ...next, eventValues: set(next.events ?? [], next.eventValues) };
    return { ...next, voicings: next.voicings.map((v) => (v.part === at ? { ...v, eventValues: set(eventsOfPart(next, at), v.eventValues) } : v)) };
  }
  if (kind === 'effect') return withEffect(p, id, values);
  if (kind === 'events-of')
    return withLiveParts(
      p,
      livePartsOf(p).map((x) => (x.name === at ? withLiveEvents(x, [...(x.chain?.events ?? []), id]) : x)),
    );
  if (kind === 'audio-of')
    return withAudioParts(
      p,
      audioPartsOf(p).map((a) =>
        a.name === at ? { ...a, features: [...a.features, id], ...(values ? { values: [...a.features.map((_, i) => a.values?.[i]), values] } : {}) } : a,
      ),
    );
  if (kind === 'audio-part')
    return withAudioParts(p, [...audioPartsOf(p), { name: audioPartName(p), audio: id === 'input' ? { input: [1, 2] } : { recording: id }, features: [] }]);
  if (kind === 'output') return { ...p, outputs: [id] };
  return p;
}
