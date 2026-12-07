// cells off the page (decisions 003, 039): the person's fragments filed as cells' layer, its catalogue listed, a
// fragment's neighbours found and a piece rendered here, so the seed's hundreds of fragments are read and a render runs
// without stalling a frame. It keeps the last layer it was given.
import { writeWav } from '@yggi/cells';
import {
  cellsFileOf,
  cellsRepository,
  checkCells,
  entriesOf,
  facetFolders,
  layerOf,
  neighboursOf,
  pinnedFiles,
  pinnedParts,
  pointOf,
  renderCells,
  stylesNear,
  type CatalogueEntry,
  type LearnedLayer,
} from '../../core/cells/cells';
import { instrumentOf, scoreThrough } from '../../core/cells/through';
import { runCellsProcessor } from '../../core/cells/events';
import { readPiece, readWav, type Sound } from '@yggi/cells';
import { readMidi } from '../../core/midi/smf';
import type { EntryView, FromCells, ToCells } from './messages';

let layer: LearnedLayer | undefined;
let entries: readonly CatalogueEntry[] = [];
let pageOf = new Map<string, string>();

const post = (m: FromCells, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(m, transfer);

function view(e: CatalogueEntry): EntryView {
  const point = pointOf(e);
  const s = e.signature;
  return {
    id: e.id,
    path: e.path,
    ...(pageOf.has(e.id) ? { page: pageOf.get(e.id)! } : {}),
    source: e.source,
    facets: e.facets,
    text: e.text,
    signature: s ? { heads: s.names, main: s.main, optional: s.optional } : null,
    takes: e.takes,
    point,
    styles: Object.keys(point).length ? stylesNear(point, 3).map((n) => ({ name: n.style.name, distance: n.distance })) : [],
  };
}

self.onmessage = (e: MessageEvent<ToCells>) => {
  const m = e.data;
  try {
    if (m.type === 'layer') {
      const got = layerOf(m.pages);
      layer = got.layer;
      // each filed fragment's page, as cells read it, not as a pattern over its text
      pageOf = new Map(got.pageOf);
      entries = entriesOf(layer);
      post({ type: 'layer', id: m.id, entries: entries.map(view), left: got.left, folders: [...facetFolders()] });
    } else if (m.type === 'file') {
      const r = cellsFileOf(m.name, m.text);
      post('problems' in r ? { type: 'problem', id: m.id, problem: r.problems.join('; ') } : { type: 'file', id: m.id, text: r.text, role: r.role });
    } else if (m.type === 'remote') {
      // another tag's banks aren't split: the pinned cells reads only its own documents' parts
      const r = m.files ? cellsRepository(m.root, m.files, []) : cellsRepository(m.root, pinnedFiles(), pinnedParts());
      post({ type: 'remote', id: m.id, pages: r.pages, problems: r.problems });
    } else if (m.type === 'check') {
      post({ type: 'check', id: m.id, diagnostics: checkCells(m.text, layer) });
    } else if (m.type === 'near') {
      const entry = entries.find((x) => x.id === m.entry);
      post({ type: 'near', id: m.id, near: entry && layer ? neighboursOf(entry, layer, m.k) : [] });
    } else if (m.type === 'events') {
      // a score run through a processor's cells block (decision 059)
      const piece = readPiece(m.page);
      if ('problems' in piece) return post({ type: 'problem', id: m.id, problem: piece.problems.map((p) => `line ${p.line}: ${p.message}`).join('; ') });
      const input = readMidi(m.midi);
      if ('problem' in input) return post({ type: 'problem', id: m.id, problem: input.problem });
      const r = runCellsProcessor(m.midi, piece.text, input, m.title);
      post('problem' in r ? { type: 'problem', id: m.id, problem: r.problem } : { type: 'events', id: m.id, file: r });
    } else {
      let text: string;
      if (m.type === 'through') {
        const instrument = instrumentOf(m.page);
        if (!instrument) return post({ type: 'problem', id: m.id, problem: 'the page takes no instrument of cells (a from line)' });
        const t = scoreThrough(m.midi, instrument);
        if ('problem' in t) return post({ type: 'problem', id: m.id, problem: t.problem });
        text = t.text;
      } else text = m.text;
      const role = m.type === 'through' ? 'piece' : m.role;
      // the library's recordings its voices name, read as cells reads a WAV (decision 071); one that isn't, said
      const sounds = new Map<string, Sound>();
      const unread: string[] = [];
      for (const [ref, bytes] of Object.entries(m.sounds ?? {}))
        try {
          sounds.set(ref, readWav(bytes));
        } catch (err) {
          unread.push(`sound(${ref}): ${err instanceof Error ? err.message : String(err)}`);
        }
      const r = renderCells({
        role,
        text,
        ...(m.seconds ? { seconds: m.seconds } : {}),
        ...(layer ? { layer } : {}),
        ...(sounds.size ? { sounds } : {}),
        ...(m.type === 'render' && m.rate ? { rate: m.rate } : {}),
        ...(m.type === 'render' && m.tail !== undefined ? { tail: m.tail } : {}),
      });
      if ('problem' in r) return post({ type: 'problem', id: m.id, problem: r.problem });
      const wav = writeWav(r.channels, r.rate, 'float32');
      post({ type: 'render', id: m.id, wav, seconds: r.channels[0].length / r.rate, peakDb: r.peakDb, diagnostics: [...unread, ...r.diagnostics] }, [wav.buffer]);
    }
  } catch (err) {
    post({ type: 'problem', id: m.id, problem: err instanceof Error ? err.message : String(err) });
  }
};
