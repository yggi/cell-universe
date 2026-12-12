/**
 * How a device looks, as its hardware declares it (cell-universe#60): its case's colour and shape, and the parts of its
 * face that tell it apart at a glance (knobs, faders, buttons, pads, keys, a screen), each placed on a box 100 wide.
 * A part may follow the device's state: a knob or a fader its parameter's value, a button lit while its switch is on, pads
 * and keys lit as notes pass. The app draws it once, as an icon in three sizes (a card, a pill, a setup's node). A look
 * is a likeness drawn after the maker's pictures, never a measure: nothing here is to scale, and nothing reads it but the
 * icon.
 */
import type { Driver } from './driver';

/**
 * Where a part sits: x and y from the top left, its width and height, on a box 100 wide and `100 / aspect` tall; and the
 * tool of its driver a tap on it opens on the device's page, by id (decision 146), one tool a part at most.
 */
export interface LookPlace {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly tool?: string;
}

export type LookPart =
  | (LookPlace & { readonly kind: 'rect'; readonly fill?: string; readonly round?: number })
  | (LookPlace & { readonly kind: 'screen' })
  /** In a row: each knob turned to its parameter where one is bound and known. */
  | (LookPlace & { readonly kind: 'knobs'; readonly count: number; readonly bind?: readonly string[]; readonly fill?: string })
  /** In a row: each cap where its parameter puts it where one is bound and known, else halfway. */
  | (LookPlace & { readonly kind: 'faders'; readonly count: number; readonly bind?: readonly string[] })
  /** A grid: each lit while its switch is on where one is bound. */
  | (LookPlace & { readonly kind: 'buttons'; readonly cols: number; readonly rows: number; readonly bind?: readonly string[]; readonly lit?: string; readonly fill?: string })
  /** A grid lit as notes pass, by the note's place among them. */
  | (LookPlace & { readonly kind: 'pads'; readonly cols: number; readonly rows: number; readonly fill?: string; readonly lit?: string })
  /** A keyboard of white keys with their black ones, lit as notes pass. */
  | (LookPlace & { readonly kind: 'keys'; readonly count: number })
  /** A 5-pin DIN socket, centred in its place. */
  | (LookPlace & { readonly kind: 'din' });

export interface DeviceLook {
  /** Width over height. */
  readonly aspect: number;
  /** The case's colour (`none` where its parts are its shape), and the controls' where a part names none. */
  readonly body: string;
  readonly ink: string;
  readonly parts: readonly LookPart[];
  /** What it is drawn after. */
  readonly seen: string;
}

/** Any device no look is declared for: a box with a socket and three knobs. */
export const GENERIC_LOOK: DeviceLook = {
  aspect: 1.6,
  body: '#2a2f38',
  ink: '#8a93a0',
  parts: [
    { kind: 'knobs', x: 12, y: 12, w: 50, h: 18, count: 3 },
    { kind: 'din', x: 70, y: 10, w: 22, h: 22 },
    { kind: 'pads', x: 12, y: 38, w: 76, h: 18, cols: 4, rows: 1 },
  ],
  seen: 'no device in particular',
};

/** A device's look: its driver's, else the generic box. */
export const lookOf = (driver: Pick<Driver, 'look'> | undefined): DeviceLook => driver?.look ?? GENERIC_LOOK;

/** The height of a look's box, its width 100. */
export const lookHeight = (look: DeviceLook): number => Math.round(100 / look.aspect);

/** Where each of `count` parts in a row sits within a place: its centre's x, and the width each has. */
export function spread(place: LookPlace, count: number): { readonly xs: readonly number[]; readonly each: number } {
  const each = place.w / Math.max(1, count);
  return { xs: Array.from({ length: count }, (_, i) => place.x + each * (i + 0.5)), each };
}
