// Where the app is: a view and the page open in it, in the address's hash (`#/sounds/sounds/pack/00-kick`), so the
// browser's back button and a bookmark work. The views follow the library's kinds (decision 012), grouped.
import type { LibraryPage } from '../core';

export const VIEWS = [
  { id: 'overview', label: 'Library', group: '' },
  { id: 'sounds', label: 'Sounds', group: 'Play', kinds: ['sound'] },
  { id: 'scores', label: 'Scores', group: 'Play', kinds: ['score'] },
  { id: 'snippets', label: 'Snippets', group: 'Play', kinds: ['snippet'] },
  { id: 'instruments', label: 'Instruments', group: 'Make', kinds: ['instrument'] },
  { id: 'engines', label: 'Engines', group: 'Make', kinds: ['engine'] },
  { id: 'modules', label: 'Modules', group: 'Make', kinds: ['module'] },
  { id: 'effects', label: 'Effects', group: 'Make', kinds: ['effect'] },
  { id: 'devices', label: 'Devices', group: 'Hold' },
  { id: 'sets', label: 'Sets & snapshots', group: 'Hold', kinds: ['set', 'snapshot'] },
  { id: 'data', label: 'Data & notes', group: 'Hold', kinds: ['data', 'prose'] },
  { id: 'compose', label: 'Compose a pack', group: 'Do' },
  { id: 'import', label: 'Import', group: 'Do' },
] as const satisfies readonly { id: string; label: string; group: string; kinds?: readonly LibraryPage['kind'][] }[];
export type View = (typeof VIEWS)[number]['id'];

/** What each kind is, in a line, for the views' heads (decision 012). */
export const ABOUT: { readonly [K in LibraryPage['kind']]?: string } = {
  sound: 'Plays on its own: a sample, a song, a live set, a recording. Free to play: the channels’ levels.',
  score: 'Played through instruments: MIDI, sheet music, cells events. Free to play: tempo and swing.',
  snippet: 'A narrow piece of a score: a theme, a phrase, a motif, a bassline.',
  instrument: 'Fills a role in a score, events to audio: a synth patch, a cells synthesizer, a DX7 voice.',
  engine: 'Makes instruments from parameters: the Circuit’s synth, Dexed, cells.',
  module: 'Events and parameters to events: arpeggiators, sequencers, arrangers.',
  effect: 'Audio in, audio out.',
  data: 'An opaque file, kept as it is.',
};

class Route {
  view = $state<View>('overview');
  page = $state<string | null>(null);

  constructor() {
    this.read();
    globalThis.addEventListener?.('hashchange', () => this.read());
  }

  private read(): void {
    const [view, ...rest] = decodeURIComponent(globalThis.location?.hash.replace(/^#\/?/, '') ?? '').split('/');
    this.view = VIEWS.some((v) => v.id === view) ? (view as View) : 'overview';
    this.page = rest.length ? rest.join('/') : null;
  }

  go(view: View, page: string | null = null): void {
    location.hash = `/${view}${page ? `/${page.split('/').map(encodeURIComponent).join('/')}` : ''}`;
  }
}

export const route = new Route();

/** The view a page of a kind is shown in. */
export const viewOf = (kind: string): View => VIEWS.find((v) => 'kinds' in v && (v.kinds as readonly string[]).includes(kind))?.id ?? (kind === 'device' ? 'devices' : 'overview');
