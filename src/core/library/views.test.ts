import { describe, expect, it } from 'vitest';
import { readEntry, type LibraryPage } from '../format/library';
import { fencedParts } from './fences';
import { isPastHome, PAST_HOME_BODIES, screenPage, viewPage, viewPagesToWrite, viewQuery } from './views';

const page = (name: string, text: string) => (readEntry(name, text) as { page: LibraryPage }).page;
const VIEWS = [
  { view: 'scores', title: 'Scores', query: 'scores where listed group by folder' },
  { view: 'recordings', title: 'Recordings', query: 'recordings where listed group by folder' },
];

describe('the views as pages', () => {
  it('writes each view once, as a note with its query', () => {
    const files = viewPagesToWrite([], VIEWS);
    expect(files.map((f) => f.path)).toEqual(['views/scores.md', 'views/recordings.md', 'views/screens/home.md']);
    const p = page('views/scores', files[0]!.data as string);
    expect(p.kind).toBe('prose');
    expect(p.title).toBe('Scores');
    expect(viewQuery(p, 'scores').text).toBe('scores where listed group by folder');
  });
  it('writes the home as a screen in its layout, its blocks each in an area (decisions 089 and 174)', () => {
    const home = page('views/screens/home', viewPagesToWrite([], VIEWS).at(-1)!.data as string);
    expect(home.title).toBe('Home');
    expect(home.meta.layout).toBe('home');
    const blocks = fencedParts(home.body, ['setup', 'status']).flatMap((p) => ('fence' in p ? [`${p.fence}@${p.args.area}`] : []));
    expect(blocks).toEqual(['setup@setup', 'status@status']);
    expect(isPastHome(home)).toBe(false);
  });
  it('knows a home the app wrote before, the person never changed (decision 174)', () => {
    for (const body of PAST_HOME_BODIES) {
      const old = page('views/screens/home', screenPage('home', 'Home', 'control-room', body).data as string);
      expect(isPastHome(old)).toBe(true);
      const mimic = page('views/screens/home', screenPage('home', 'Home', 'control-room', body.replace('setup area=setup', 'setup area=mimic')).data as string);
      expect(isPastHome(mimic)).toBe(true);
      const mine = page('views/screens/home', screenPage('home', 'Home', 'control-room', body.replace('limit 8', 'limit 4')).data as string);
      expect(isPastHome(mine)).toBe(false);
    }
  });
  it('writes none once the library has any view of the person’s', () => {
    const mine = page('views/scores', viewPage('scores', 'Scores', 'scores').data as string);
    expect(viewPagesToWrite([mine], VIEWS)).toEqual([]);
  });
  it('runs the page’s query, or the default where it is gone or does not read', () => {
    const mine = page('views/scores', viewPage('scores', 'Scores', 'scores where tags = bass').data as string);
    expect(viewQuery(mine, 'scores where listed')).toMatchObject({ text: 'scores where tags = bass', own: true });
    expect(viewQuery(undefined, 'scores where listed')).toMatchObject({ text: 'scores where listed', own: false });
    const bad = page('views/scores', viewPage('scores', 'Scores', 'scores sorted').data as string);
    const r = viewQuery(bad, 'scores where listed');
    expect(r).toMatchObject({ text: 'scores where listed', own: false });
    expect(r.problem).toMatch(/^views\/scores: /);
  });
});
