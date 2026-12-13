// Circuit patch pages drawn from their bytes (decision 165): each page's sketch read once from its file and kept for
// this visit, by its name and attachment, so a list draws each icon as its row comes; a page whose file is not at hand
// stays undrawn rather than fetched. A category's hue, the same on every list.
import { CATEGORIES, readPatchSysex, sketchOf, type PatchSketch } from '../../../core';
import { fileOf } from '../../page-file';

const kept = $state<Record<string, PatchSketch | null>>({});
const asked = new Set<string>();

const keyOf = (p: { readonly name: string; readonly attachment?: string }) => `${p.name}\n${p.attachment ?? ''}`;

export const sketches = {
  /** A patch page's sketch, read on first ask; undefined until read, null where it can't be. */
  of(p: { readonly name: string; readonly title: string; readonly attachment?: string }): PatchSketch | null | undefined {
    const key = keyOf(p);
    if (!asked.has(key)) {
      asked.add(key);
      fileOf(p, false).then(
        (bytes) => {
          const patch = readPatchSysex(bytes);
          kept[key] = 'problem' in patch ? null : sketchOf(patch.body);
        },
        () => (kept[key] = null),
      );
    }
    return kept[key];
  },
};

/** A category's hue, spread round the wheel by its place among Components' categories; none for None. */
export function categoryHue(category: string): number | undefined {
  const i = (CATEGORIES as readonly string[]).indexOf(category);
  return i > 0 ? Math.round(((i - 1) * 360) / (CATEGORIES.length - 1)) : undefined;
}

/** A sketch in words, for its icon's title. */
export function sketchWords(s: PatchSketch): string {
  const waves = s.waves.map((w) => w.shape).join(' and ') || 'no oscillator';
  const filter = `${s.filter.kind}-pass ${Math.round(s.filter.frequency * 100)}% open`;
  const attack = s.amp.attack > 0.4 ? 'slow attack' : 'fast attack';
  const tail = s.amp.release > 0.5 ? 'long release' : 'short release';
  return `${s.category}: ${waves}${s.noise > 0 ? ' with noise' : ''}, ${filter}, ${attack}, ${tail}`;
}
