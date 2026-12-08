import { describe, expect, it } from 'vitest';
import { FORMAT, readLibrary } from '../format/library';
import {
  CIRCUIT_TRACKS_DRIVER,
  DRIVERS,
  EP_133_DRIVER,
  LIVETRAK_L6_DRIVER,
  LIVETRAK_L6MAX_DRIVER,
  compareVersions,
  firmwareKnown,
  keptReleaseOf,
  releaseFiles,
  releasesOf,
  updateFor,
  type ReleaseFile,
} from './index';

const sha256 = async (bytes: Uint8Array) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>))].map((b) => b.toString(16).padStart(2, '0')).join('');

describe("a firmware line's releases (cell-universe#81)", () => {
  it('compares versions by their numbers', () => {
    expect(compareVersions('1.10', '1.9')).toBe(1);
    expect(compareVersions('2.5.1', '2.5')).toBe(1);
    expect(compareVersions('v1.2', '1.2.0')).toBe(0);
    expect(compareVersions('1.0', '1.10')).toBe(-1);
  });

  it('names where each release was read, and a file or the tool that installs it', () => {
    for (const d of DRIVERS)
      for (const r of d.releases ?? []) {
        expect(r.seen, `${d.name} ${r.version}`).toMatch(/\d{4}-\d{2}-\d{2}|novationmusic/);
        expect(r.file ?? r.by, `${d.name} ${r.version}`).toBeTruthy();
        expect(
          d.firmware?.chain.some((id) => id.startsWith(`${r.line}@`)),
          `${d.name}: ${r.line} is a line it runs`,
        ).toBe(true);
      }
  });

  it('says an update where what a unit runs is older than the latest announced', () => {
    const said = firmwareKnown(LIVETRAK_L6MAX_DRIVER, { firmware: 'zoom-livetrak-l6max@1.00' })!;
    expect(updateFor(LIVETRAK_L6MAX_DRIVER, said)).toMatchObject({ runs: '1.00', how: 'said', newer: true, words: '1.00 said; 1.10 announced, newer' });
    const latest = firmwareKnown(LIVETRAK_L6MAX_DRIVER, { firmware: 'zoom-livetrak-l6max@1.10' })!;
    expect(updateFor(LIVETRAK_L6MAX_DRIVER, latest)).toMatchObject({ newer: false, words: '1.10 said: the latest announced' });
  });

  it('knows each LiveTrak release its supplementary manual names, the latest first, none changing MIDI (cell-universe#109)', () => {
    expect(releasesOf(LIVETRAK_L6_DRIVER, 'zoom-livetrak-l6').map((r) => r.version)).toEqual(['1.20', '1.10']);
    for (const d of [LIVETRAK_L6_DRIVER, LIVETRAK_L6MAX_DRIVER])
      for (const r of d.releases ?? []) {
        expect(r.notes, `${d.name} ${r.version}`).toMatch(/Supplementary\.pdf$/);
        expect(r.changes, `${d.name} ${r.version}`).toMatch(/nothing over MIDI/);
        expect(
          d.documents?.some((doc) => doc.url === r.notes),
          `${d.name} ${r.version}'s notes a document`,
        ).toBe(true);
      }
    const said = firmwareKnown(LIVETRAK_L6_DRIVER, { firmware: 'zoom-livetrak-l6@1.10' })!;
    expect(said.note).toBeUndefined();
    expect(updateFor(LIVETRAK_L6_DRIVER, said)?.words).toBe('1.10 said; 1.20 announced, newer');
  });

  it('knows no update where what it runs is not known', () => {
    const u = updateFor(EP_133_DRIVER, firmwareKnown(EP_133_DRIVER, {})!);
    expect(u).toMatchObject({ latest: { version: '2.5.1' } });
    expect(u?.newer).toBeUndefined();
    expect(u?.words).toBe('2.5.1 announced; what it runs not known');
    expect(updateFor(CIRCUIT_TRACKS_DRIVER, firmwareKnown(CIRCUIT_TRACKS_DRIVER, {})!)?.words).toBe('1.2 assumed: the latest announced');
  });

  it('keeps a release’s file as a data page under firmware/, read back as the library reads it', async () => {
    const [r] = releasesOf(LIVETRAK_L6MAX_DRIVER, 'zoom-livetrak-l6max');
    const release = r as typeof r & { file: ReleaseFile };
    const kept = await releaseFiles(LIVETRAK_L6MAX_DRIVER.id, release, new Uint8Array([80, 75, 3, 4]), {
      sha256,
      added: '2026-12-08T10:00:00Z',
      title: 'LiveTrak L6max firmware 1.10',
      from: 'downloaded by hand',
    });
    expect(kept.name).toBe('firmware/zoom-livetrak-l6max/zoom-livetrak-l6max/1-10');
    const texts: Record<string, string> = { 'universe.md': `---\nformat: ${FORMAT}\n---\n` };
    for (const f of kept.files) if (typeof f.data === 'string') texts[f.path] = f.data;
    const files = kept.files.filter((f) => typeof f.data !== 'string').map((f) => f.path);
    expect(files).toEqual(['firmware/zoom-livetrak-l6max/zoom-livetrak-l6max/l6max-v1-10-e.zip']);
    const library = readLibrary(texts, files);
    expect(library.problems).toEqual([]);
    const page = library.pages.get(kept.name)!;
    expect(keptReleaseOf(page as never)).toEqual({ driver: 'zoom-livetrak-l6max', release: 'zoom-livetrak-l6max@1.10' });
    expect(page).toMatchObject({ kind: 'data', attachment: 'l6max-v1-10-e.zip', source: { text: 'https://zoomcorp.com/documents/3873/L6max_v1.10_E.zip' } });
  });
});
