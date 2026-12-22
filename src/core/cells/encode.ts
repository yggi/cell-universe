/**
 * An instrument of cells as a device takes it (decision 192): its page's fragment cored (cells' decision 077: what it
 * takes from others written out, its interface kept), then written as cells' bytecode (its decision 139), its header
 * saying which reader and profile it needs. The same text gives the bytes cells' own native vectors hold. Pure.
 */
import { coreHeader, encodeCore } from '@yggi/cells';
import { EMPTY_LAYER } from '@yggi/cells/repository';
import { LIBRARY, resolverOf } from '@yggi/cells/library';
import { coreFragment } from '@yggi/cells/repository';
import type { Piece } from '../devices/microcell';
import type { LearnedLayer } from './cells';
import { instrumentText } from './through';

/** An instrument's page as a piece to send, or why it can't be one. */
export function encodeInstrument(page: string, name: string, layer: LearnedLayer = EMPTY_LAYER): Piece | { readonly problem: string } {
  const text = instrumentText(page);
  if (text === undefined) return { problem: 'the page is no instrument of cells' };
  // (a recording it names stays in the library: a device has none)
  if (/\bs=sound\(/.test(text)) return { problem: 'it plays a recording, and a device takes cells’ own sounds alone' };
  try {
    const cored = coreFragment(text, { resolve: resolverOf(layer), library: LIBRARY, standalone: true });
    const code = encodeCore(cored.source);
    const head = coreHeader(code);
    return { name, code, bytecode: head.version, dictionary: head.dictionary, profile: head.profile };
  } catch (e) {
    return { problem: e instanceof Error ? e.message : String(e) };
  }
}
