/**
 * The Circuit Tracks' patch editor (decisions 045 and 155): the Circuit engine's fields (`engines/circuit/fields.ts`),
 * each bound to how the Circuit Tracks sends it while a synth plays it, its CC or NRPN from `parameters.ts` (Novation's
 * Circuit Tracks Programmer's Reference Guide v3, pp. 3–8). The same fields edit a patch kept as a page (its bytes) and
 * a synth's working memory (its bytes, and each change sent live); a field with no live message reaches a playing synth
 * only with the whole patch (Replace Current Patch, p. 13).
 */
import { linkTo, messagesOf, pageHash, slug, writePage, type LibraryFile, type Parameter, type Sha256 } from '../sdk';
import { macroAssignments, modSlot, SYNTH_SECTIONS } from './parameters';
import {
  CIRCUIT_ENGINE,
  PATCH_AT,
  PATCH_EDITOR as ENGINE_EDITOR,
  patchOf,
  patchSysex,
  type PatchEditorPage as EnginePage,
  type PatchField as EngineField,
} from '../../engines/circuit';

export {
  changedFields,
  DRIVE_TYPES,
  FADES,
  fieldValue,
  FILTER_TYPES,
  initialPatch,
  LFO_WAVES,
  MACRO_DESTINATIONS,
  MOD_DESTINATIONS,
  MOD_SLOTS,
  MOD_SOURCES,
  OSC_WAVES,
  renamedPatch,
  ROUTINGS,
  shownValue,
  SYNC_RATES,
  withCategory,
  withField,
} from '../../engines/circuit';

/** A Circuit field as the Circuit Tracks edits it: the engine's, and how it is sent while the synth plays it. */
export interface PatchField extends EngineField {
  /** How it is sent while the synth plays it; absent, only with the whole patch. */
  readonly live?: Parameter;
}
export type PatchFieldGroup = EnginePage<PatchField>['groups'][number];
export type PatchEditorPage = EnginePage<PatchField>;

/** Each field's CC or NRPN on a synth's channel, by field id: the sections' by name, the first twelve mod slots, the macros. */
const BINDING: ReadonlyMap<string, Parameter> = new Map([
  ...SYNTH_SECTIONS.flatMap((s) => s.parameters.map((p): [string, Parameter] => [`${s.id}.${p.name}`, p])),
  ...Array.from({ length: 12 }, (_, i) => i + 1).flatMap((slot) =>
    modSlot(slot).map((p, k): [string, Parameter] => [`mod${slot}.${['source1', 'source2', 'depth', 'destination'][k]}`, p]),
  ),
  ...Array.from({ length: 8 }, (_, i) => i + 1).flatMap((knob): [string, Parameter][] => [
    [`macro${knob}.position`, { name: 'Position', cc: 79 + knob, lo: 0, hi: 127, default: 0 }],
    ...macroAssignments(knob).map((p, k): [string, Parameter] => [`macro${knob}.${'abcd'[k >> 2]}.${['destination', 'start', 'end', 'depth'][k & 3]}`, p]),
  ]),
]);

/** What the Circuit Tracks says of a page where it differs from the engine's. */
const NOTES: Readonly<Record<string, string>> = {
  matrix: 'Which source moves which destination, and how far: twenty slots; slots 13–20 reach a playing synth with the whole patch.',
};

export const PATCH_EDITOR: readonly PatchEditorPage[] = ENGINE_EDITOR.map((page) => ({
  ...page,
  note: NOTES[page.id] ?? page.note,
  groups: page.groups.map((g) => ({ ...g, fields: g.fields.map((f): PatchField => (BINDING.has(f.id) ? { ...f, live: BINDING.get(f.id)! } : f)) })),
}));

/**
 * What reaches a playing synth and has no byte of its own in the patch: the LFOs' flags and fade mode, which share one
 * byte of bits there (its bits' order not read). Sent live only, and not shown on a patch's page.
 */
export const LIVE_ONLY: readonly { readonly id: string; readonly label: string; readonly parameters: readonly Parameter[] }[] = (['lfo1', 'lfo2'] as const).map((id) => {
  const s = SYNTH_SECTIONS.find((x) => x.id === id)!;
  return { id, label: s.label, parameters: s.parameters.filter((p) => PATCH_AT[id]?.[p.name] === undefined) };
});

export const PATCH_FIELDS: readonly PatchField[] = PATCH_EDITOR.flatMap((p) => p.groups.flatMap((g) => g.fields));
const BY_ID = new Map(PATCH_FIELDS.map((f) => [f.id, f]));
export const fieldById = (id: string): PatchField | undefined => BY_ID.get(id);

/** The messages that set a field on a playing synth (channel 1–16), or none when only the whole patch reaches it. */
export const liveMessages = (f: PatchField, value: number, channel: number): number[][] => (f.live ? messagesOf(f.live, value, channel) : []);

/**
 * What a CC or an NRPN heard on a synth's channel sets, so a patch follows the knobs turned on the device: a key, `cc:74`
 * or `nrpn:0:1`, to its field.
 */
export const FOLLOWED: ReadonlyMap<string, PatchField> = new Map(
  PATCH_FIELDS.flatMap((f): [string, PatchField][] => {
    if (!f.live) return [];
    if (f.live.cc !== undefined) return [[`cc:${f.live.cc}`, f]];
    // a flag shares its NRPN with others (the LFOs'), so it is not followed by its number
    return f.live.nrpn && !f.live.toggle ? [[`nrpn:${f.live.nrpn[0]}:${f.live.nrpn[1]}`, f]] : [];
  }),
);

/**
 * A synth's channel's control changes read into what they set in a patch: a CC by its number, an NRPN by CC 99 and 98
 * then Data Entry (CC 6). Fed each message in order; `take` returns the field and value a message completes, or null.
 */
export function patchFollower(): (data: ArrayLike<number>) => { readonly field: PatchField; readonly value: number } | null {
  let msb = -1;
  let lsb = -1;
  return (d) => {
    if (d.length !== 3 || (d[0]! & 0xf0) !== 0xb0) return null;
    const [n, v] = [d[1]!, d[2]!];
    if (n === 99) return (void (msb = v), null);
    if (n === 98) return (void (lsb = v), null);
    const field = n === 6 ? FOLLOWED.get(`nrpn:${msb}:${lsb}`) : FOLLOWED.get(`cc:${n}`);
    return field ? { field, value: Math.min(field.hi, Math.max(field.lo, v)) } : null;
  };
}

/**
 * A patch kept as an instrument page (decision 019's clone: a new page beside where it came from): its 350-byte file in
 * `instruments/circuit-tracks/`, named by its title and hash, and its page, `source` the page or device it came from.
 */
export async function patchPageFiles(
  body: Uint8Array,
  o: { readonly title?: string; readonly source?: string; readonly taken: string; readonly sha256: Sha256; readonly tags?: readonly string[]; readonly says: string },
): Promise<{ readonly files: readonly LibraryFile[]; readonly name: string; readonly hash: string }> {
  const patch = patchOf(body);
  if ('problem' in patch) throw new Error(patch.problem);
  const bytes = patchSysex(body);
  const hash = await pageHash(o.sha256, bytes);
  const title = o.title || patch.name || 'Patch';
  const base = `${slug(title, 'patch')}-${hash.slice(7, 15)}`;
  const name = `instruments/circuit-tracks/${base}`;
  return {
    name,
    hash,
    files: [
      { path: `${name}.syx`, data: bytes },
      {
        path: `${name}.md`,
        data: writePage({
          frontmatter: {
            kind: 'instrument',
            title,
            tags: [...(o.tags ?? ['circuit-tracks'])],
            added: o.taken,
            ...(o.source ? { source: linkTo(o.source) } : {}),
            engine: CIRCUIT_ENGINE,
            category: patch.category,
            genre: patch.genre,
            format: 'syx',
            attachment: `${base}.syx`,
            hash,
          },
          body: `${o.says}\n`,
        }),
      },
    ],
  };
}
