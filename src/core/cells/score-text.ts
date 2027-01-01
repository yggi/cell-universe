/**
 * A score of cells performed from its own text (decision 154): each part a voice the piece takes `from` an instrument
 * (`&bass loop=A1 from zell_bass`), put on the instrument its voicing names by writing that line again with the new id
 * (`fromLine`), its knobs the line's arguments, a part with no voice `off`. The rest of the text is the score's, as it
 * is: its sections, its gestures (`cutoff=&sweep`), its tempo; so it plays live on cells' shell with nothing rendered
 * first and no MIDI between. Lines are found and written as cells reads and writes them (`references`, `fromLine`);
 * nothing of the language is parsed here. Pure.
 */
import { fromLine, references, signatureOf, type Reference, type ThroughForm } from '@yggi/cells';
import { gmDrumNote } from '@yggi/cells/midi';
import { kitVoiceOf, SEED_FILES } from '@yggi/cells/library';
import { CELLS_KIT } from './through';

/** The voice a part is played on: an instrument of cells, as its page declares it. */
export interface TextVoice {
  /** The fragment's id the line takes from (`seed_saw_bass`). */
  readonly instrument: string;
  /** Its signature's heads, bare (`riser`, `siren`): one for an instrument of one voice, none for a collection. */
  readonly heads: readonly string[];
  /** Whether it plays drums by name: a kit, its members bare (`bd`, `sd`) where known, a drum it lacks lent by cells' kit. */
  readonly drums?: boolean;
  readonly members?: readonly string[] | null;
  /** Its optional parameters, bare (`cutoff`, `time`): an argument of the score's it has is kept, the rest dropped. */
  readonly params: readonly string[];
  /** Its knobs as the performer set them, each a share 0 to 1, written over the score's own. */
  readonly knobs?: Readonly<Record<string, number>>;
  /** The processors of events its notes go through, in order, by the ids the host resolves (cells decision 148, decision 201 step 6). */
  readonly through?: readonly ThroughForm[];
}

/** A part of a score of cells: the voices of the piece it is, and the voice it plays on (none: off). */
export interface TextPart {
  readonly names: readonly string[];
  readonly on?: TextVoice;
}

/** A part's voices from its track's name as cells' MIDI out writes it: `bd(A1) sd` gives `bd`, `sd`. */
export const partNames = (label: string): string[] =>
  label
    .split(/\s+/)
    .map((x) => x.replace(/\(.*\)$/, ''))
    .filter((x) => /^[A-Za-z]\w*$/.test(x));

const bare = (n: string) => n.replace(/^&/, '');

/**
 * A kit's drum's General MIDI note: its name's (`kick`), else the `note=` the kit of cells' it is taken from writes for it
 * (`&hat note=42` in `ensemble_kit`), at the tag this app pins; or null.
 */
function drumNote(name: string, kit: string): number | null {
  const own = gmDrumNote(name);
  if (own !== null) return own;
  const file = Object.values(SEED_FILES).find((t) => new RegExp(`^id: ${kit}$`, 'm').test(t));
  const m = file && new RegExp(`^&${name}\\b[^\\n]*\\bnote=(\\d+)`, 'm').exec(file);
  return m ? Number(m[1]) : null;
}
const share = (v: number) => String(Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000);

/**
 * A part's voice as its text names it: its name, or a voice of several heads' (`hookV_hookA` is a head of `hookV`, as
 * cells' MIDI out names its tracks) where the text takes none by the whole name.
 */
const voiceOf = (refs: readonly Reference[], n: string): string => (refs.some((r) => r.names?.map(bare).includes(n)) ? n : n.split('_')[0]!);

/** The line of a piece that takes each of the parts' voices, by part; null where one is not taken `from` an instrument. */
export function linesOf(text: string, parts: readonly TextPart[]): ReadonlyMap<number, Reference> | null {
  const refs = references(text);
  const out = new Map<number, Reference>();
  for (const [i, p] of parts.entries()) {
    if (!p.names.length) return null;
    const r = refs.find((x) => p.names.every((n) => x.names?.map(bare).includes(voiceOf(refs, n))));
    if (!r) return null;
    out.set(i, r);
  }
  return out;
}

/** The laps a bar plays before its piece ends (`laps=4`, `laps=free(30, 1..60)`). */
const BAR_LAPS = /^(&bar\b[^\n#]*?) laps=(?:free\([^)]*\)|\S+)/m;

/** A score's text round and round with no end, its bar's `laps=` left out: what plays it while it loops (#417). */
export const endlessText = (text: string): string => text.replace(BAR_LAPS, '$1');

/**
 * A score of cells with its parts on the voices given, or why not: every part's voices taken by one `from` line of the
 * text. The cells that hold a part's knobs are its voice's (`bass` and `cutoff` give `bass_cutoff`).
 */
export function textPiece(text: string, parts: readonly TextPart[]): { readonly text: string } | { readonly problem: string } {
  const lines = linesOf(text, parts);
  if (!lines) return { problem: 'a part is not a voice its text takes from an instrument' };
  const refs = references(text);
  const at = new Map<string, TextPart>();
  for (const p of parts)
    for (const n of p.names.map((x) => voiceOf(refs, x))) {
      // (the heads of one voice, parts of their own, go where the voice goes: together)
      const was = at.get(n);
      if (was && JSON.stringify(was.on ?? null) !== JSON.stringify(p.on ?? null)) return { problem: `the parts of ${n} go to different instruments` };
      at.set(n, p);
    }
  const out = text.split('\n');
  for (const r of new Set(lines.values())) {
    const names = r.names!;
    const takes = r.takes ?? names;
    // (each voice of the line: where it goes, written as a line of its own kind; voices alike share one)
    const groups = new Map<string, { id: string; names: string[]; takes: string[]; each: string[][]; args: Reference['args']; through?: readonly ThroughForm[] }>();
    for (const [i, name] of names.entries()) {
      const part = at.get(bare(name));
      const v = part?.on;
      const own = [...(r.each?.[i] ?? r.head)];
      const took = bare(takes[i] ?? name);
      let id = r.id;
      let take = took;
      let args = r.args;
      if (!part) {
        // (a voice no part names stays as the score wrote it)
      } else if (!v) own.push('off');
      else {
        id = v.instrument;
        if (v.drums) {
          // (a kit: its drum by name, else by General MIDI's name for it (`kick` is `bd`), else lent by cells' kit, #272)
          if (v.members && !v.members.includes(took)) {
            const note = drumNote(took, r.id);
            const gm = note === null ? null : kitVoiceOf(note);
            if (gm) take = gm;
            if (!gm || !v.members.includes(gm)) id = CELLS_KIT;
          }
        } else take = v.heads.length > 1 && v.heads.includes(took) ? took : bare(name);
        const kept = (r.args ?? []).filter((a) => id === r.id || v.params.includes(a.name)).filter((a) => !(a.name in (v.knobs ?? {})));
        const knobs = Object.entries(v.knobs ?? {})
          .filter(([, x]) => Number.isFinite(x))
          .map(([k, x]) => ({ name: k, value: share(x) }));
        args = [...kept, ...(id === CELLS_KIT ? [] : knobs)];
        if (!args.length) args = null;
      }
      const through = v?.through?.length ? v.through : undefined;
      const key = JSON.stringify([id, args, own.includes('off'), through ?? null]);
      const g = groups.get(key) ?? { id, names: [], takes: [], each: [], args, ...(through ? { through } : {}) };
      g.names.push(name);
      g.takes.push(`&${take}`);
      g.each.push(own.filter((x, j, a) => a.indexOf(x) === j));
      groups.set(key, g);
    }
    const raw = out[r.span.line - 1]!;
    const lead = /^\s*/.exec(raw)![0];
    const comment = /\s(\/\/.*)$/.exec(raw)?.[1];
    const written = [...groups.values()].map((g) => {
      const same = g.each.every((e) => JSON.stringify(e) === JSON.stringify(g.each[0]));
      return (
        lead +
        fromLine({
          id: g.id,
          names: g.names,
          takes: g.takes,
          ...(same ? { head: g.each[0]! } : { head: [], each: g.each }),
          args: g.args,
          main: r.main,
          ...(g.through ? { through: g.through } : {}),
        })
      );
    });
    if (comment) written[0] += ` ${comment}`;
    out[r.span.line - 1] = written.join('\n');
  }
  return { text: out.join('\n') };
}

/** What a piece's voices are taken from, by the voice's name, bare (`bass`, `bd`): the fragment's id (`zell_bass`). */
export function takenIn(text: string): ReadonlyMap<string, string> {
  return new Map(references(text).flatMap((r) => (r.names ?? []).map((n) => [bare(n), r.id] as const)));
}

/** An instrument's optional parameters, bare, as its signature names them: what a line taking from it may give it. */
export const paramsOf = (text: string): readonly string[] => (signatureOf(text)?.optional ?? []).map(bare);

/** The cell that holds a part's knob in a score of cells: its voice's (`bass`, `cutoff` give `bass_cutoff`; `hookV_hookA` its voice `hookV`'s). */
export const textKnobCell = (names: readonly string[], knob: string): string | undefined => (names.length === 1 ? `${names[0]!.split('_')[0]}_${knob}` : undefined);
