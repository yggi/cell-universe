import { describe, expect, it } from 'vitest';
import { blockSays, DRIVERS, fencedParts, type DevicePage, type TierText } from '../../core';
import { activitiesHere, FENCE_NAMES, fenceOf, flowOf, type Activity } from '../contrib';
import { blocksOf } from './device-blocks';

const pageOf = (driver: string) => ({ name: `devices/${driver}`, title: driver, kind: 'device', driver, tags: [], body: '', meta: {}, links: [] }) as unknown as DevicePage;
const textOf = (page: DevicePage, a: Activity) => (a.block?.laid as ((s: object) => TierText) | undefined)?.({ type: 'page', page });

describe('a device’s pages as first drawn (decision 221)', () => {
  it('are blocks every one declared, in a layout declared, for every driver', () => {
    let read = 0;
    for (const d of DRIVERS) {
      const page = pageOf(d.id);
      for (const a of activitiesHere({ type: 'page', page })) {
        const text = textOf(page, a);
        if (!text) continue;
        read++;
        expect(text.layout === undefined || !!flowOf(text.layout), `${d.id} ${a.id}: ${text.layout}`).toBe(true);
        const parts = fencedParts(text.body, FENCE_NAMES);
        expect(parts.length, `${d.id} ${a.id}`).toBeGreaterThan(0);
        for (const p of parts) expect('fence' in p && !!fenceOf(p.fence)?.device, `${d.id} ${a.id}: ${JSON.stringify(p)}`).toBe(true);
      }
    }
    expect(read).toBeGreaterThan(DRIVERS.length * 2);
  });
  it('are Play its inside, the face pressed, its keys and knobs; a device no driver knows its programs first', () => {
    const laid = (driver: string, id: string) => {
      const page = pageOf(driver);
      const text = textOf(
        page,
        activitiesHere({ type: 'page', page }).find((a) => a.id === id)!,
      )!;
      return fencedParts(text.body, FENCE_NAMES).map((p) => ('fence' in p ? `${p.fence} ${blockSays(p.text).of ?? ''}`.trim() : p.prose));
    };
    expect(laid('circuit-tracks', 'play')).toEqual(['graph inside', 'face chosen', 'keys', 'knobs']);
    expect(laid('midi-device', 'voices')).toEqual(['names programs', 'library for']);
    expect(laid('circuit-tracks', 'driver')).toContain('names parts, jacks');
  });
  it('offer each other’s blocks, each once, and each thing with a page of its own by its id', () => {
    const labels = blocksOf(pageOf('circuit-tracks')).map((b) => b.label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).toEqual(expect.arrayContaining(['graph of inside', 'graph of outside', 'keys', 'names of programs', 'block of firmware', 'about of facts']));
  });
});
