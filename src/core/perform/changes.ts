// What changed on a stage from what its page starts it as (the owner's ask, 2026-12-22): each thing that changed gets
// a marker where it stands, so a change is seen where it is made and not only in the bar that offers Keep and Revert.
import type { MixGroup, StageValues } from '../format/play';
import { stripOf } from './mix';
import { mixEffectsOf } from './mix-effects';
import { mixGroupsOf } from './mix-groups';
import type { Performance, Voicing } from './performance';
import { eventsOfVoicing } from './rig';

/**
 * The places that changed, by key:
 * `transport` (tempo, swing, loop, the play's transposition),
 * `part:<id>` (its voices other than they were, or it is on or off),
 * `voice:<part>:<to>` (a voice added, or its sound set otherwise),
 * `events:<part>:<name>`, `events:play:<name>`, `audio:<part>:<name>`, `main:<name>` (a stage added or its values moved),
 * `chain:<where>` (a stage taken off the chain at `events:<part>`, `events:play`, `audio:<part>` or `main`),
 * `mix:<part>` (its strip moved), `split:<part>` (its notes split over its voices otherwise),
 * `effect:<name>` (an effect the parts share new, or its strip other than it was), `effects` (one taken away),
 * `group:<name>` (a group of parts new, or its strip or its parts other than they were), `groups` (one taken away).
 */
export function stageChanges(now: Performance, was: Performance): Set<string> {
  const out = new Set<string>();
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  if (now.tempo !== was.tempo || now.swing !== was.swing || now.loop !== was.loop || now.transpose !== was.transpose) out.add('transport');
  const chain = (where: string, a: readonly string[], av: readonly (StageValues | undefined)[], b: readonly string[], bv: readonly (StageValues | undefined)[]) => {
    a.forEach((name, i) => {
      const j = b.indexOf(name);
      if (j < 0 || !same(av[i], bv[j])) out.add(`${where}:${name}`);
    });
    if (b.some((name) => !a.includes(name)) || (a.length === b.length && a.some((x, i) => x !== b[i]))) out.add(`chain:${where}`);
  };
  const sound = ({ zone: _z, splitAfter: _s, part: _, to: __, through: ___, events: ____, eventValues: _____, audio: ______, audioValues: _______, ...rest }: Voicing) => rest;
  const parts = new Set([...now.voicings, ...was.voicings].map((v) => v.part));
  for (const part of parts) {
    const mine = now.voicings.filter((v) => v.part === part);
    const before = was.voicings.filter((v) => v.part === part);
    if (
      !same(
        mine.map((v) => v.to),
        before.map((v) => v.to),
      )
    )
      out.add(`part:${part}`);
    for (const v of mine) {
      const b = before.find((x) => x.to === v.to);
      if (!b || !same(sound(v), sound(b))) out.add(`voice:${part}:${v.to}`);
    }
    const [m, b] = [mine[0], before[0]];
    chain(`events:${part}`, m ? eventsOfVoicing(m) : [], m?.eventValues ?? [], b ? eventsOfVoicing(b) : [], b?.eventValues ?? []);
    chain(`audio:${part}`, m?.audio ?? [], m?.audioValues ?? [], b?.audio ?? [], b?.audioValues ?? []);
    if (!same(now.splits?.[part], was.splits?.[part])) out.add(`split:${part}`);
    if (!same(stripOf(now, part), stripOf(was, part))) out.add(`mix:${part}`);
  }
  for (const g of mixGroupsOf(now)) {
    const b = mixGroupsOf(was).find((x) => x.name === g.name);
    const set = (x: MixGroup | undefined) => x && [x.level, x.pan, x.mute, x.solo, x.parts];
    if (!same(set(g), set(b))) out.add(`group:${g.name}`);
    chain(`audio:group:${g.name}`, g.audio, g.audioValues ?? [], b?.audio ?? [], b?.audioValues ?? []);
  }
  if (mixGroupsOf(was).some((g) => !mixGroupsOf(now).some((x) => x.name === g.name))) out.add('groups');
  for (const e of mixEffectsOf(now)) {
    const b = mixEffectsOf(was).find((x) => x.name === e.name);
    if (!b || !same([e.level, e.pan, e.mute], [b.level, b.pan, b.mute])) out.add(`effect:${e.name}`);
    chain(`audio:effect:${e.name}`, e.audio, e.audioValues ?? [], b?.audio ?? [], b?.audioValues ?? []);
  }
  if (mixEffectsOf(was).some((e) => !mixEffectsOf(now).some((x) => x.name === e.name))) out.add('effects');
  chain('events:play', now.events ?? [], now.eventValues ?? [], was.events ?? [], was.eventValues ?? []);
  chain('main', now.mix?.main ?? [], now.mix?.mainValues ?? [], was.mix?.main ?? [], was.mix?.mainValues ?? []);
  return out;
}

/**
 * How a change made while a play plays is heard (the owner's ask of 2026-12-22: know what disrupts a performance before
 * touching it): in place (`live`), or by playing it again from the next bar (`bar`), what sounds cut there.
 */
export type Disruption = 'live' | 'bar';

/** What a stage can change while it plays, each heard its own way. */
export type ChangeKind = 'knob' | 'voices' | 'events' | 'audio' | 'mix' | 'tempo' | 'transpose' | 'score' | 'click';

/** How a play plays now, as far as its changes care: whether a live piece of cells plays it, and how. */
export interface LiveFacts {
  /** A live piece of cells plays it (decision 154), not notes sent from its score. */
  readonly live: boolean;
  /** Every part it plays is in that piece: nothing laid on a device or this browser beside it. */
  readonly alone: boolean;
  /** It plays from its score's text, not its notes. */
  readonly text: boolean;
  /** Its parts of cells can be put on other instruments of cells as it plays (#272). */
  readonly revoice: boolean;
  /** A voice of it in that piece plays pitches. */
  readonly pitched: boolean;
  /** Some of its voices play on pieces beside the one a take keeps. */
  readonly beside: boolean;
}

/** How a change of a kind is heard while a play plays as `facts` say: what the live paths of perform.svelte.ts take in place. */
export function disruptionOf(kind: ChangeKind, f: LiveFacts): Disruption {
  switch (kind) {
    case 'audio':
      return 'live';
    case 'knob':
      return f.live ? 'live' : 'bar';
    // (a live piece alone on cells' shell is written anew from its notes and swapped in on its beat: its voices, its mix,
    // its processors of events, its score)
    case 'voices':
      return f.revoice || (f.live && f.alone && !f.beside) ? 'live' : 'bar';
    case 'mix':
    case 'events':
    case 'score':
    case 'tempo':
      return f.live && f.alone && !f.beside ? 'live' : 'bar';
    case 'transpose':
      return f.beside || (f.live && f.pitched && (!f.alone || f.text)) ? 'bar' : 'live';
    case 'click':
      return 'bar';
  }
}
