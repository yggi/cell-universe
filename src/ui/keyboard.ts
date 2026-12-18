// Lifted from yggi/webmidi src/core/keyboard.ts @ v0.18.0 (keyboardLayout, isBlackKey, keyName, velocityAt there lifted
// from yggi/cell-studio and yggi/jambot); the fit to a width, the octave shift and the pitch classes' hues are new here.
/**
 * A keyboard's geometry (cell-universe decision 178): which keys a span shows, where each sits (percent of the width over
 * the white keys), how many fit a width before a key is narrower than a finger, the span moved by octaves inside MIDI's
 * notes, a key's name, how hard a key struck at a height is played, and each pitch class's hue. Pure: `Keyboard.svelte`
 * draws it.
 */

/** The pitch classes' names, C = 0, sharps and flats as the theory names them (cells' `NOTE_NAMES`). */
const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'] as const;

export const pitchClass = (note: number): number => ((note % 12) + 12) % 12;
export const isBlackKey = (note: number): boolean => [1, 3, 6, 8, 10].includes(pitchClass(note));

export interface KeyLayout {
  readonly note: number;
  readonly black: boolean;
  /** Percent from the left. */
  readonly left: number;
  /** Percent wide. */
  readonly width: number;
}

/** The keys `low` to `high` (MIDI notes), as percent positions over the white keys' width; a black key straddles the line after its white. */
export function keyboardLayout(low: number, high: number): readonly KeyLayout[] {
  const whites: number[] = [];
  for (let note = low; note <= high; note++) if (!isBlackKey(note)) whites.push(note);
  const width = 100 / Math.max(1, whites.length);
  const layout: KeyLayout[] = [];
  for (let note = low; note <= high; note++) {
    if (!isBlackKey(note)) layout.push({ note, black: false, left: whites.indexOf(note) * width, width });
    else {
      const below = whites.indexOf(note - 1);
      layout.push({ note, black: true, left: (below + 1) * width - width * 0.3, width: width * 0.6 });
    }
  }
  return layout;
}

/** The fewest and most octaves a keyboard shows. */
export const OCTAVES_MIN = 1;
export const OCTAVES_MAX = 8;
/** The narrowest a white key is drawn, in px: a mouse's, and a finger's (decision 016). */
export const KEY_MIN = { fine: 28, coarse: 44 } as const;

/** The white keys from `low` to `high`. */
export const whitesIn = (low: number, high: number): number => {
  let n = 0;
  for (let note = low; note <= high; note++) if (!isBlackKey(note)) n++;
  return n;
};

/** A span from C to C, at least one octave, inside MIDI's 0 … 127 (the top G9 where it runs past). */
export interface Span {
  readonly low: number;
  readonly high: number;
}

/**
 * The span shown in `width` px of a span wanted: all of it where each white key is at least `min` px, else as many whole
 * octaves as fit (at least one), around the wanted span's middle, so a span shrinks before its keys do.
 */
export function fitSpan(wanted: Span, width: number, min: number = KEY_MIN.fine): Span {
  if (!(width > 0) || whitesIn(wanted.low, wanted.high) * min <= width) return wanted;
  const octaves = Math.max(OCTAVES_MIN, Math.floor((width / min - 1) / 7));
  const want = Math.round((wanted.high - wanted.low) / 12);
  if (octaves >= want) return wanted;
  const middle = (wanted.low + wanted.high) / 2;
  const low = Math.max(0, Math.min(120 - 12 * octaves, 12 * Math.round((middle - 6 * octaves) / 12)));
  return { low, high: Math.min(127, low + 12 * octaves) };
}

/** A span moved by `by` octaves, or itself where that would leave MIDI's notes. */
export function shiftSpan(span: Span, by: number): Span {
  const low = span.low + 12 * by;
  const high = span.high + 12 * by;
  return low < 0 || high > 127 ? span : { low, high };
}

/** A span of `octaves` octaves (1 to 8) from the C of `octave` (4: middle C's). */
export const spanOf = (octave: number, octaves: number): Span => {
  const n = Math.max(OCTAVES_MIN, Math.min(OCTAVES_MAX, Math.round(octaves)));
  const low = Math.max(0, Math.min(120 - 12 * n, 12 * (Math.round(octave) + 1)));
  return { low, high: Math.min(127, low + 12 * n) };
};

/** A key's name, scientific pitch (C4 middle C, sharps and flats as the theory names them): what a screen reader says. */
export const keyName = (note: number): string => `${NOTE_NAMES[pitchClass(note)]}${Math.floor(note / 12) - 1}`;

/** The softest velocity a key gives when struck at its very top; its bottom gives 127 (lower is louder, as a piano's key). */
export const SOFTEST = 32;

/** The velocity (1 … 127) of a key struck `y` px down a key `height` px tall: lower is louder; outside the key, its edge. */
export function velocityAt(y: number, height: number): number {
  const t = height > 0 && Number.isFinite(y) ? Math.max(0, Math.min(1, y / height)) : 1;
  return Math.round(SOFTEST + (127 - SOFTEST) * t);
}

/**
 * Each pitch class's hue, C red round to B (the chromatic hairline's twelve stops, `--cell-ui-spectrum`), the colour a
 * key is lit in.
 */
export const PITCH_HUES: readonly number[] = [0, 15, 30, 42.5, 55, 120, 157.5, 195, 232.5, 270, 295, 320];
export const hueOf = (note: number): number => PITCH_HUES[pitchClass(note)]!;
