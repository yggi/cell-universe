// A microcell brain's voice patch (fifth's /patches/<for>/<name>.json) as a layer over one part of its device, and back
// (decision 216). A patch's keys are a track's control ids without the track; the layer's addresses name the part as
// `track.`, and the part it is laid on stands there when it is (`onPart`). Nothing is lost either way: fifth's file
// written from the layer is the file it was read from, byte for byte (fixtures/microcell/patches.txt).
// Lifted from yggi/microcell lib/microcell_core/src/microcell/brain/patch.h @ 07f7565 (yggi/microcell#226): the keys, their
// order, what each kind holds and how a file is written.
import { linkTo } from './library';
import { setOf, valueAddress, type SetValue } from './layer';
import type { YamlValue } from './yaml';

/** What plays a patch, as its `for` says. */
export const PATCH_FOR = ['sam2695', 'sam2695-drums', 'external', 'cells', 'chip'] as const;
export type PatchFor = (typeof PATCH_FOR)[number];

/** The tag of a voice patch's layer, beside `preset` and its `for`. */
export const VOICE_PATCH_TAG = 'voice-patch';
/** Where a voice patch's addresses name the part it is laid on. */
export const PART = 'track';

// patch.h's PATCH_PARAMS, in its order: the order a file says them in
const KEYS = [
  'bank',
  'program',
  'reverb',
  'chorus',
  'cutoff',
  'resonance',
  'attack',
  'decay',
  'release',
  'glide',
  'vib_rate',
  'vib_depth',
  'vib_delay',
  'macro1',
  'macro2',
  'k1',
  'k2',
  'k3',
  'k4',
  'k5',
  'k6',
  'k7',
  'k8',
] as const;

interface Patch {
  readonly name: string;
  readonly for: PatchFor;
  readonly instrument?: string;
  readonly set: ReadonlyArray<readonly [string, number]>;
}

const isPatchFor = (v: unknown): v is PatchFor => (PATCH_FOR as readonly unknown[]).includes(v);

/** A patch's file read; undefined where it is none fifth writes (another format, a newer version, an unknown `for`). */
export function readPatch(text: string): Patch | undefined {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  if (o.format !== 'microcell-patch' || typeof o.version !== 'number' || o.version > 1 || !isPatchFor(o.for)) return undefined;
  const given = o.set && typeof o.set === 'object' ? (o.set as Record<string, unknown>) : {};
  const set = KEYS.flatMap((k) => (typeof given[k] === 'number' ? [[k, given[k] as number] as const] : []));
  return {
    name: typeof o.name === 'string' ? o.name : '',
    for: o.for,
    ...(o.for === 'cells' && typeof o.instrument === 'string' ? { instrument: o.instrument } : {}),
    set,
  };
}

/** A patch's file as fifth writes it (writePatch). */
export function writePatch(p: Patch): string {
  const head = `{"format":"microcell-patch","version":1,"name":${JSON.stringify(p.name)},"for":"${p.for}"`;
  const instrument = p.instrument !== undefined ? `,"instrument":${JSON.stringify(p.instrument)}` : '';
  const ordered = KEYS.flatMap((k) => p.set.filter(([key]) => key === k));
  return `${head}${instrument},\n"set":{${ordered.map(([k, v]) => `${JSON.stringify(k)}:${v}`).join(',')}}}\n`;
}

/** A patch's file as a layer's page's frontmatter over the part of `device` it is laid on; undefined where it is no patch. */
export function layerOfPatch(text: string, device: string): { [key: string]: YamlValue } | undefined {
  const p = readPatch(text);
  if (!p) return undefined;
  return {
    kind: 'layer',
    title: p.name,
    tags: ['preset', VOICE_PATCH_TAG, p.for],
    ...(p.instrument !== undefined ? { instrument: p.instrument } : {}),
    set: Object.fromEntries(p.set.map(([k, v]) => [valueAddress(device, `${PART}.${k}`), v])),
  };
}

/** A voice patch's layer as fifth's file: its values on `device`'s part, in a patch's order; undefined where it is none. */
export function patchOfLayer(fm: Readonly<Record<string, unknown>>, device: string): string | undefined {
  const tags = Array.isArray(fm.tags) ? (fm.tags as unknown[]) : [];
  const what = tags.find(isPatchFor);
  if (fm.kind !== 'layer' || !tags.includes(VOICE_PATCH_TAG) || !what) return undefined;
  const set = setOf(fm.set)
    .set.filter((s) => s.page === device && s.at.startsWith(`${PART}.`) && typeof s.value === 'number')
    .map((s) => [s.at.slice(PART.length + 1), s.value as number] as const)
    .filter(([k]) => (KEYS as readonly string[]).includes(k));
  return writePatch({
    name: typeof fm.title === 'string' ? fm.title : '',
    for: what,
    ...(what === 'cells' && typeof fm.instrument === 'string' ? { instrument: fm.instrument } : {}),
    set,
  });
}

/** A voice patch's values laid on one part of its device, `t3`: each at that part's own address. */
export function onPart(fm: Readonly<Record<string, unknown>>, device: string, part: string): SetValue[] {
  return setOf(fm.set)
    .set.filter((s) => s.page === device && s.at.startsWith(`${PART}.`))
    .map((s) => ({ page: s.page, at: `${part}.${s.at.slice(PART.length + 1)}`, value: s.value }));
}

/** The address a voice patch's value has before it is laid on a part: `[[devices/fifth]].track.cutoff`. */
export const partAddress = (device: string, key: string): string => `${linkTo(device)}.${PART}.${key}`;
