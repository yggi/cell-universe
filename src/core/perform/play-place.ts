/**
 * Where a value stands in a play or a mix, as a layer's address says it (decision 210): `parts.bass.knobs.cutoff` for
 * the knob of the voice the bass plays on, `parts.bass/2.transpose` its second voice's, `tempo` and `mix.strips.0.level`
 * as they are. A part goes by its name, else by its track and channel, so a voice moved in the list keeps its values.
 * Before version 16 a voice goes by its place in the list, `voicings.0.knobs.cutoff`; that is read too. Pure.
 */
import { apply, pathOfText, type ChangePath } from '../changes';
import type { Mix, SetupChange } from '../format/library';
import type { Performance } from './performance';

/** What a part is called in an address: its name where that is its alone and holds no `.` nor a voice's `/2`, else its id. */
function partWord(p: Performance, id: string): string {
  const name = p.names?.[id];
  const plain = name !== undefined && name.trim() === name && name !== '' && !/[.\n\r\t]|\/\d+$/.test(name);
  return plain && Object.values(p.names!).filter((n) => n === name).length === 1 && !p.voicings.some((v) => v.part === name) ? name : id;
}

/** A play's path as an address says it: a voice by its part. */
export function playPlace(p: Performance, path: string): string {
  const m = /^voicings\.(\d+)\.(.+)$/.exec(path);
  const at = m ? Number(m[1]) : -1;
  const v = p.voicings[at];
  if (!v) return path;
  const nth = p.voicings.slice(0, at).filter((x) => x.part === v.part).length;
  return `parts.${partWord(p, v.part)}${nth ? `/${nth + 1}` : ''}.${m![2]}`;
}

/** Where in a play an address's place is; undefined where the play has no such part or voice. */
export function playPath(p: Performance, place: string): ChangePath | undefined {
  const m = /^parts\.([^.]+?)(?:\/(\d+))?\.(.+)$/.exec(place);
  if (!m) return pathOfText(place);
  const id = p.voicings.find((v) => v.part === m[1])?.part ?? Object.entries(p.names ?? {}).find(([, n]) => n === m[1])?.[0];
  const nth = m[2] ? Number(m[2]) - 1 : 0;
  const at = p.voicings.flatMap((v, i) => (v.part === id ? [i] : []))[nth];
  return at === undefined ? undefined : ['voicings', at, ...pathOfText(m[3]!)];
}

const laid = <T>(data: T, page: string, changes: readonly SetupChange[], at: (place: string) => ChangePath | undefined): T => {
  const mine = changes.flatMap((c) => {
    const path = c.page === page ? at(c.path) : undefined;
    return path ? [{ page, path, was: undefined, now: c.value }] : [];
  });
  return mine.length ? apply(data, mine) : data;
};

/** A play with what layers set on its page laid over it; a value of a part it doesn't have passed by. */
export const overPlay = (p: Performance, changes: readonly SetupChange[], page: string): Performance => laid(p, page, changes, (place) => playPath(p, place));

/** A mix's place in its bundle's page: under `mix`. */
export const mixPlace = (path: string): string => (path ? `mix.${path}` : 'mix');

/** A bundle's mix with what layers set on it laid over it. */
export const overMix = (mix: Mix, changes: readonly SetupChange[], page: string): Mix =>
  laid(mix, page, changes, (place) => (place === 'mix' ? [] : place.startsWith('mix.') ? pathOfText(place.slice(4)) : undefined));
