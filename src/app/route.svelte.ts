// Where the app is: a view and the page open in it, in the address's hash (`#/samples/samples/pack/00-kick`), so the
// browser's back button and a bookmark work.
export const VIEWS = [
  { id: 'overview', label: 'Library' },
  { id: 'samples', label: 'Samples' },
  { id: 'patches', label: 'Patches' },
  { id: 'projects', label: 'Projects' },
  { id: 'sets', label: 'Sets & packs' },
  { id: 'cells', label: 'Cells' },
  { id: 'devices', label: 'Devices' },
  { id: 'compose', label: 'Compose a pack' },
  { id: 'import', label: 'Import' },
] as const;
export type View = (typeof VIEWS)[number]['id'];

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
export const viewOf = (kind: string): View =>
  (({ sample: 'samples', patch: 'patches', project: 'projects', set: 'sets', cells: 'cells', device: 'devices' }) as Record<string, View>)[kind] ?? 'overview';
