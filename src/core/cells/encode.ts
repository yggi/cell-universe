/**
 * An instrument of cells as a device takes it (decision 192): its page's fragment cored (cells' decision 077: what it
 * takes from others written out, its interface kept), then written as cells' bytecode (its decision 139), its header
 * saying which reader and profile it needs. The same text gives the bytes cells' own native vectors hold. Knobs set where
 * it is played are written in as where they rest, since a device knows them by place alone. Pure.
 */
import { coreHeader, encodeCore } from '@yggi/cells';
import { EMPTY_LAYER } from '@yggi/cells/repository';
import { LIBRARY, resolverOf } from '@yggi/cells/library';
import { coreFragment } from '@yggi/cells/repository';
import type { Piece } from '../devices/microcell';
import type { LearnedLayer } from './cells';
import { panelOf } from './perform';
import { instrumentText } from './through';

/** An instrument's text with its knobs resting where they are set, each cell's one number written anew, as cells writes it (`.4`); null where one can't be. */
function atRest(text: string, knobs: Readonly<Record<string, number>>, layer: LearnedLayer): string | null {
  const set = Object.entries(knobs).map(([k, v]) => [k, Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000] as const);
  if (!set.length) return text;
  const out = set.reduce((t, [k, v]) => (/^\w+$/.test(k) ? t.replace(new RegExp(`^(&${k}\\s+)[-\\d.]+(?=\\s|$)`, 'm'), `$1${String(v).replace(/^0(?=\.)/, '')}`) : t), text);
  const panel = panelOf(out, { resolve: resolverOf(layer) });
  return set.every(([k, v]) => panel.some((x) => x.name === k && Math.abs(x.value - v) < 1e-6)) ? out : null;
}

/** An instrument's page as a piece to send, its knobs at rest at `knobs`, or why it can't be one. */
export function encodeInstrument(
  page: string,
  name: string,
  layer: LearnedLayer = EMPTY_LAYER,
  knobs: Readonly<Record<string, number>> = {},
): Piece | { readonly problem: string } {
  const text = instrumentText(page);
  if (text === undefined) return { problem: 'the page is no instrument of cells' };
  // (a recording it names stays in the library: a device has none)
  if (/\bs=sound\(/.test(text)) return { problem: 'it plays a recording, and a device takes cells’ own sounds alone' };
  try {
    const set = atRest(text, knobs, layer);
    if (set === null) return { problem: 'a knob of it can’t be set in its text' };
    const cored = coreFragment(set, { resolve: resolverOf(layer), library: LIBRARY, standalone: true });
    const code = encodeCore(cored.source);
    const head = coreHeader(code);
    return { name, code, bytecode: head.version, dictionary: head.dictionary, profile: head.profile };
  } catch (e) {
    return { problem: e instanceof Error ? e.message : String(e) };
  }
}
