// Where the app is: a view and the page open in it, in the address's hash (`#/recordings/recordings/pack/00-kick`), so the
// browser's back button and a bookmark work. The views follow the library's kinds (decision 012), grouped.
import type { LibraryPage } from '../core';

export const VIEWS = [
  { id: 'overview', label: 'Library', group: '' },
  { id: 'recordings', label: 'Recordings', group: 'Static', kinds: ['recording'] },
  { id: 'scores', label: 'Scores', group: 'Static', kinds: ['score'] },
  { id: 'instruments', label: 'Instruments', group: 'Transform', kinds: ['instrument'] },
  { id: 'processors', label: 'Processors', group: 'Transform', kinds: ['processor'] },
  { id: 'cells', label: 'Cells', group: 'Transform' },
  { id: 'bundles', label: 'Bundles', group: 'Hold', kinds: ['bundle'] },
  { id: 'crates', label: 'Crates', group: 'Hold', kinds: ['crate'] },
  { id: 'devices', label: 'Devices', group: 'Hold' },
  { id: 'setups', label: 'Setups', group: 'Hold' },
  { id: 'repositories', label: 'Repositories', group: 'Hold', kinds: ['repository'] },
  { id: 'data', label: 'Data & notes', group: 'Hold', kinds: ['data', 'prose'] },
  { id: 'tags', label: 'Tags', group: 'Hold' },
  { id: 'compose', label: 'Compose a pack', group: 'Do' },
  { id: 'import', label: 'Import', group: 'Do' },
  { id: 'record', label: 'Record', group: 'Do' },
  { id: 'midi', label: 'MIDI log', group: 'Do' },
  { id: 'settings', label: 'Settings', group: 'Do' },
] as const satisfies readonly { id: string; label: string; group: string; kinds?: readonly LibraryPage['kind'][] }[];
export type View = (typeof VIEWS)[number]['id'];

/** What each kind is, in a line, for the views' heads (decision 012). */
export const ABOUT: { readonly [K in LibraryPage['kind']]?: string } = {
  recording: 'Static audio: a sample, a song, a live set, a multitrack. Free to play: the channels’ levels.',
  score: 'Static events, played through instruments: MIDI, cells. Free to play: tempo and swing.',
  instrument: 'Events in, audio out: a synth patch, a kit, a cells instrument, a DX7 voice; its engine reads it.',
  processor: 'Gives what it takes: audio to audio (a filter, a delay) or events to events (an arpeggiator, a sequencer).',
  bundle: 'Parts in slots, loaded or played as one: a pack, a project, a snapshot of a device.',
  crate: 'Pages by your choosing, in your order; a page may be in many crates.',
  setup: 'What is plugged in and how it is wired: devices, the routes between them, each checked, absent or declared.',
  repository: 'Places outside the library that hold pages, added as a device is: a folder synced both ways, and later cells, SilverBullet, a shared library, the web.',
  data: 'A file of unknown use, kept as it is.',
};

class Route {
  view = $state<View>('overview');
  page = $state<string | null>(null);
  /** The pages opened last, the latest first, for the palette (decision 023). */
  recent = $state<readonly string[]>([]);

  constructor() {
    this.read();
    globalThis.addEventListener?.('hashchange', () => this.read());
  }

  private read(): void {
    // each segment decoded on its own, a malformed one kept as written rather than thrown
    const decoded = (s: string) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    };
    const [view, ...rest] = (globalThis.location?.hash.replace(/^#\/?/, '') ?? '').split('/').map(decoded);
    this.view = VIEWS.some((v) => v.id === view) ? (view as View) : 'overview';
    this.page = rest.length ? rest.join('/') : null;
    if (this.page && this.view !== 'tags') this.recent = [this.page, ...this.recent.filter((p) => p !== this.page)].slice(0, 8);
  }

  go(view: View, page: string | null = null): void {
    location.hash = hrefOf(view, page).slice(1);
  }
}

export const route = new Route();

/** The address of a view, and of a page (or a tag) in it: each segment of the name encoded, its `/` kept. */
export const hrefOf = (view: View, page?: string | null): string => `#/${view}${page ? `/${page.split('/').map(encodeURIComponent).join('/')}` : ''}`;

/** The address of a page, in the view of its kind. */
export const pageHref = (p: { readonly kind: string; readonly name: string }): string => hrefOf(viewOf(p.kind), p.name);

/** The view a page of a kind is shown in. */
export const viewOf = (kind: string): View =>
  VIEWS.find((v) => 'kinds' in v && (v.kinds as readonly string[]).includes(kind))?.id ?? (kind === 'device' ? 'devices' : kind === 'setup' ? 'setups' : 'overview');
