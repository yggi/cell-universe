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
  pagesResolver,
  withPages,
  type CatalogueEntry,
  type LearnedLayer,
} from '../../core/cells/cells';
import { CELLS_KIT, instrumentOf, instrumentText, scoreThrough } from '../../core/cells/through';
import { drumMembersOf, headFor, headsOf, isCollection, panelOf, rangeOf } from '../../core/cells/perform';
import { mixedVoices } from '../../core/cells/hands';
import { encodeInstrument } from '../../core/cells/encode';
import { midiIn, sectionsIn } from '../../core/cells/sections';
import { sweptPiece } from '../../core/cells/sweeps';
import { replayTake } from '../../core/cells/take';
import { resolverOf } from '@yggi/cells/library';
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
    } else if (m.type === 'replay') {
      // a take's moves made again where they were made live, on the player the shell runs (decision 116)
      const sounds = new Map<string, Sound>();
      for (const [ref, bytes] of Object.entries(m.sounds ?? {}))
        try {
          sounds.set(ref, readWav(bytes));
        } catch {
          // (a recording cells can't read stays silent, live and here alike)
        }
      const r = replayTake(m.take, m.frames, { compile: { resolve: pagesResolver(layer, m.pages) }, ...(sounds.size ? { sounds } : {}) });
      if (!r.channels[0].length) return post({ type: 'problem', id: m.id, problem: r.problems.join('; ') || 'the take’s piece did not compile' });
      let peak = 0;
      for (const ch of r.channels) for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]!));
      const wav = writeWav(r.channels, m.take.rate, 'float32');
      post({ type: 'render', id: m.id, wav, seconds: m.frames / m.take.rate, peakDb: peak > 0 ? 20 * Math.log10(peak) : -Infinity, diagnostics: r.problems }, [wav.buffer]);
    } else if (m.type === 'encode') {
      const r = encodeInstrument(m.page, m.title, withPages(layer, [{ name: m.name, text: m.page }]), m.knobs);
      post('problem' in r ? { type: 'problem', id: m.id, problem: r.problem } : { type: 'encode', id: m.id, piece: r });
    } else if (m.type === 'sections') {
      post({ type: 'sections', id: m.id, sections: sectionsIn(m.text, { resolve: resolverOf(withPages(layer, [])) }) });
    } else if (m.type === 'midi') {
      const r = midiIn(m.text, m.title, m.seconds, { resolve: m.pages ? pagesResolver(undefined, m.pages) : resolverOf(withPages(layer, [])) });
      post('problem' in r ? { type: 'problem', id: m.id, problem: r.problem } : { type: 'midi', id: m.id, bytes: r });
    } else if (m.type === 'panel') {
      // an instrument's knobs (its signature's optional shares) or a kit's members, read off what cells compiles (decision 105)
      const text = instrumentText(m.page);
      if (text === undefined) return post({ type: 'problem', id: m.id, problem: 'the page is no cells page' });
      const resolve = resolverOf(withPages(layer, [{ name: m.name, text: m.page }]));
      const kit = isCollection(text);
      const heads = kit ? [] : headsOf(text);
      const own = kit || heads.length > 1 ? undefined : instrumentOf(m.page);
      post({
        type: 'panel',
        id: m.id,
        knobs: kit ? [] : panelOf(text, { resolve }),
        members: drumMembersOf(text, { resolve }),
        heads,
        range: kit ? null : rangeOf(text, { resolve }),
        voices: own ? mixedVoices(own, { resolve }) : [],
      });
    } else {
      let text: string;
      let using = layer;
      if (m.type === 'through') {
        const instrument = instrumentOf(m.page);
        if (!instrument) return post({ type: 'problem', id: m.id, problem: 'the page takes no instrument of cells (a from line)' });
        // an instrument page that is a fragment is filed for this render, so one written since the layer was filed is heard
        using = withPages(layer, [{ name: 'instruments/audition', text: m.page }]);
        const own = instrumentText(m.page);
        // a kit plays the drums, and the lines it can't on cells' keys; a pitched instrument the lines, the drums on cells' kit
        // (one of several heads, a kit with knobs among them, plays the drums by its heads and the lines on its first)
        const kit = own !== undefined && isCollection(own);
        const heads = own === undefined ? [] : headsOf(own);
        const t = kit
          ? scoreThrough(m.midi, 'keys', instrument, 'Audition', drumMembersOf(own!, { resolve: resolverOf(using) }) ?? undefined)
          : heads.length > 1
            ? scoreThrough(m.midi, instrument, instrument, 'Audition', heads, headFor(heads))
            : scoreThrough(m.midi, instrument, CELLS_KIT);
        if ('problem' in t) return post({ type: 'problem', id: m.id, problem: t.problem });
        text = t.text;
      } else if (m.type === 'perform') {
        using = withPages(layer, m.pages);
        const resolve = resolverOf(using);
        // a kit's members, read off its page, so a drum it lacks is lent by cells' kit; an instrument's heads, so a voice
        // takes one of several by its name (`&v5Voice=riser`)
        const kits = new Map<string, readonly string[]>();
        const heads = new Map<string, readonly string[]>();
        for (const pg of m.pages) {
          const id = instrumentOf(pg.text);
          const own = instrumentText(pg.text);
          if (!id || own === undefined) continue;
          const members = drumMembersOf(own, { resolve });
          if (members) kits.set(id, members);
          heads.set(id, headsOf(own));
        }
        const voices = m.performance.voices.map((v) =>
          v.drums
            ? !v.members && kits.has(v.instrument)
              ? { ...v, members: kits.get(v.instrument)! }
              : v
            : { ...v, ...(headFor(heads.get(v.instrument) ?? [], v.head) ? { head: headFor(heads.get(v.instrument) ?? [], v.head)! } : {}) },
        );
        // (its voices' sweeps written on it by cells, decision 124)
        const t = sweptPiece({ ...m.performance, voices }, { resolve });
        if ('problem' in t) return post({ type: 'problem', id: m.id, problem: t.problem });
        text = t.text;
      } else text = m.text;
      const role = m.type === 'through' || m.type === 'perform' ? 'piece' : m.role;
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
        ...(using ? { layer: using } : {}),
        ...(sounds.size ? { sounds } : {}),
        ...(m.type === 'render' && m.rate ? { rate: m.rate } : {}),
        ...((m.type === 'render' || m.type === 'perform') && m.tail !== undefined ? { tail: m.tail } : {}),
      });
      if ('problem' in r) return post({ type: 'problem', id: m.id, problem: r.problem });
      const wav = writeWav(r.channels, r.rate, 'float32');
      post({ type: 'render', id: m.id, wav, seconds: r.channels[0].length / r.rate, peakDb: r.peakDb, diagnostics: [...unread, ...r.diagnostics] }, [wav.buffer]);
    }
  } catch (err) {
    post({ type: 'problem', id: m.id, problem: err instanceof Error ? err.message : String(err) });
  }
};
