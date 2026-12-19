/**
 * A device's face as data (decision 047): laid out as the device stands, drawn by one view for every driver. A face is a
 * grid of named areas, each holding idle keys (the buttons MIDI doesn't reach, drawn there and sending nothing), the
 * buttons that choose what the face shows (a track, a group of pads), or a part: a webmidi panel by name, played and
 * followed as any panel is. A part's name may hold `{choice}`, the choice made, so the knobs and pads change with it and
 * every choice's panels stay alive to follow the device while another is shown.
 */
import type { Panel } from '@yggi/webmidi/panels';

/** A button on the face: its label and, above it, its second function when the device prints one. */
export interface FaceKey {
  readonly label: string;
  readonly legend?: string;
}

/** What a choice button chooses: its id names the parts shown, its label is printed on it, its colour lights it. */
export interface FaceChoice {
  readonly id: string;
  readonly label: string;
  readonly tint?: string;
  /** Said on hover: its channel, what it plays. */
  readonly title?: string;
}

/** What an area holds. */
export type FaceCell =
  /** Keys in a grid of `columns`, idle or choosing (`{ choice }`); `tall` keys stand a pad high. */
  | { readonly kind: 'keys'; readonly keys: readonly (FaceKey | { readonly choice: string })[]; readonly columns: number; readonly tall?: boolean }
  /** A part by name, `{choice}` the choice made. */
  | { readonly kind: 'part'; readonly part: string }
  /** The device's screen: a line the driver's view writes, or the choice's label when it writes none. */
  | { readonly kind: 'screen' };

/** The device's colours, as it looks: not a vendor's value. */
export interface FaceLook {
  readonly face: string;
  readonly key: string;
  readonly ink: string;
  readonly line: string;
  /** What lights a chosen button with no tint of its own. */
  readonly accent?: string;
}

export interface DeviceFace {
  readonly choices: readonly FaceChoice[];
  /** The choice made until the person or the device makes another. */
  readonly chosen: string;
  /** The grid's columns, left to right: a share of what is left, or as wide as what it holds. */
  readonly columns: readonly (number | 'auto')[];
  /** Each row of the grid, its areas by name, as CSS writes `grid-template-areas`. */
  readonly areas: readonly string[];
  readonly cells: Readonly<Record<string, FaceCell>>;
  /** The panels the areas name, every choice's. */
  readonly parts: Readonly<Record<string, Panel>>;
  readonly look: FaceLook;
}

/** The part an area shows for a choice. */
export const partFor = (template: string, choice: string): string => template.replaceAll('{choice}', choice);

export const isChoiceKey = (k: FaceKey | { readonly choice: string }): k is { readonly choice: string } => 'choice' in k;

/** Every part a face's areas name for a choice: what to silence when it is left. */
export const partsOf = (face: DeviceFace, choice: string): string[] =>
  Object.values(face.cells).flatMap((c) => (c.kind === 'part' && c.part.includes('{choice}') ? [partFor(c.part, choice)] : []));

/**
 * What is wrong with a face, in words, in the order and the words of the hub's face contract (music-commons
 * contracts/face, version 1): rows of unequal width, an area named in the rows but not described, a first choice that
 * isn't one, a part named but not given, a choice key for no choice, an area that isn't a rectangle. Empty when it
 * stands.
 */
export function faceProblems(face: DeviceFace): string[] {
  const problems: string[] = [];
  const rows = face.areas.map((r) => r.trim().split(/\s+/));
  if (rows.some((r) => r.length !== face.columns.length)) problems.push(`each row has ${face.columns.length} areas`);
  for (const name of new Set(rows.flat())) if (name !== '.' && !face.cells[name]) problems.push(`area ${name} is not described`);
  const ids = new Set(face.choices.map((c) => c.id));
  if (!ids.has(face.chosen)) problems.push(`the choice made first, ${face.chosen}, is not a choice`);
  for (const [name, cell] of Object.entries(face.cells)) {
    if (cell.kind === 'part')
      for (const id of cell.part.includes('{choice}') ? ids : ['']) if (!face.parts[partFor(cell.part, id)]) problems.push(`area ${name}: no part ${partFor(cell.part, id)}`);
    if (cell.kind === 'keys') for (const k of cell.keys) if (isChoiceKey(k) && !ids.has(k.choice)) problems.push(`area ${name}: no choice ${k.choice}`);
  }
  for (const name of Object.keys(face.cells)) {
    const at = rows.flatMap((r, i) => r.flatMap((n, k) => (n === name ? [[i, k] as const] : [])));
    if (!at.length) continue;
    const [r0, r1] = [Math.min(...at.map((a) => a[0])), Math.max(...at.map((a) => a[0]))];
    const [c0, c1] = [Math.min(...at.map((a) => a[1])), Math.max(...at.map((a) => a[1]))];
    if (at.length !== (r1 - r0 + 1) * (c1 - c0 + 1)) problems.push(`area ${name} is not a rectangle`);
  }
  return problems;
}
