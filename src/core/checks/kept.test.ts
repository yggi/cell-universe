import { describe, expect, it } from 'vitest';
import { readLibrary } from '../format/library';
import { readPage, writePage } from '../format/page';
import type { DeviceProfile } from './device';
import { deviceProfileFrontmatter, profileDifferences, readDeviceProfile, readRoutingMap, routingDifferences, routingMapFrontmatter } from './kept';
import type { ProbeTap, RoutingMap } from './probe';

const MIX = 'devices/livetrak-l6max';
const CT = 'devices/circuit-tracks';
const taps: ProbeTap[] = [1, 2, 3].map((i) => ({ id: `${MIX}#Input ${i}`, device: MIX, label: `Input ${i}`, jack: `input-${i}`, strip: i }));
const map: RoutingMap = {
  heard: { [CT]: [`${MIX}#Input 1`], 'devices/nts-1': [`${MIX}#Input 1`] },
  strips: [{ strip: 1, tap: `${MIX}#Input 1`, sources: [CT, 'devices/nts-1'], via: CT }],
  sends: [
    { send: 'aux-1', from: 1, returns: [`${MIX}#Input 1`], self: true },
    { send: 'sub-mix', from: 1, returns: [`${MIX}#Input 3`], self: false, point: 'pre' },
  ],
  silent: ['devices/ep-133'],
};
/** Written as a page's text and read back as the library reads it. */
const throughText = (fm: ReturnType<typeof routingMapFrontmatter>) => {
  const text = writePage({ frontmatter: fm, body: '' });
  const back = readPage(text);
  if ('problems' in back) throw new Error(JSON.stringify(back.problems));
  // and as a page of a library, whose reader holds keys such as `channels` to its own meaning wherever they are
  const lib = readLibrary({ 'universe.md': '---\nkind: library\ntitle: U\nformat: cell-universe/7\n---\n', 'devices/x/kept.md': text });
  const own = lib.problems.filter((p) => p.page === 'devices/x/kept' && !/link|no page/i.test(p.message));
  if (own.length) throw new Error(JSON.stringify(own));
  return back.frontmatter;
};

describe('a routing map kept as a page (decision 111)', () => {
  it('is written in the library’s YAML and read back the same', () => {
    const fm = routingMapFrontmatter({ setup: 'setups/show', title: 'Show', map, taps, captured: '2026-12-08T12:00:00Z' });
    expect(fm.setup).toBe('[[setups/show]]');
    expect(fm['heard-by']).toEqual([`[[${MIX}]]`]);
    const kept = readRoutingMap(throughText(fm))!;
    expect(kept.map).toEqual(map);
    expect(kept.taps).toEqual(taps);
    expect(kept.setup).toBe('setups/show');
    expect(kept.heardBy).toEqual([MIX]);
  });
  it('reads a page of another format as none', () => {
    expect(readRoutingMap({ format: 'cc-map' })).toBeUndefined();
  });
  it('says what a capture changes, key by key, before and after', () => {
    const title = (p: string) => p.split('/').pop()!;
    const tap = (id: string) => id.split('#')[1]!;
    const now: RoutingMap = { ...map, heard: { ...map.heard, [CT]: [`${MIX}#Input 2`] }, silent: [] };
    expect(routingDifferences(map, now, { tap, title })).toEqual([
      { key: `heard:${CT}`, label: 'circuit-tracks heard on', from: 'Input 1', to: 'Input 2' },
      { key: 'silent', label: 'Heard nowhere', from: 'ep-133', to: 'nothing' },
    ]);
    expect(routingDifferences(map, map, { tap, title })).toEqual([]);
    expect(routingDifferences(undefined, map, { tap, title }).every((d) => d.from === '—')).toBe(true);
  });
});

describe('a device profile kept as a page (decision 111)', () => {
  const profile: DeviceProfile = {
    device: CT,
    as: 'synthesizer',
    roles: ['synthesizer', 'control'],
    identity: [{ label: 'Maker', value: 'Novation' }],
    channels: [3],
    heardOn: [`${MIX}#Input 2`],
    sound: { peak: -12.34, bands: [-Infinity, -20, -18.5, -30, -40, -50, -60, -70] },
    latencyMs: 22,
    programs: { tried: 4, changed: [2, 3], silent: [4] },
    ccs: { tried: [70, 74], effective: [{ cc: 74, peak: 1.5, bands: 9.25 }] },
    answers: 'Circuit Tracks sent 5 messages.',
  };
  it('writes silence as null and reads it back as silence', () => {
    const fm = deviceProfileFrontmatter({ title: 'Circuit Tracks', profile, taps, captured: '2026-12-08T12:00:00Z' });
    expect((fm.sound as { bands: unknown[] }).bands[0]).toBeNull();
    const kept = readDeviceProfile(throughText(fm))!;
    expect(kept.profile).toEqual(profile);
    expect(kept.device).toBe(CT);
  });
  it('says what a capture changes', () => {
    const now = { ...profile, ccs: { tried: [70, 74], effective: [] }, latencyMs: 10 };
    expect(profileDifferences(profile, now, { tap: (t) => t })).toEqual([
      { key: 'latency', label: 'Its notes sound after', from: '22 ms', to: '10 ms' },
      { key: 'ccs', label: 'CCs that change it', from: 'CC 74', to: 'nothing' },
    ]);
  });
});
