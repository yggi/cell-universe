import { describe, expect, it } from 'vitest';
import { copiesOf, floorOf, hearingChecked, hearingLines, type OpenedInput } from './hearing';
import type { RoutingMap } from './probe';

const taps = Array.from({ length: 9 }, (_, i) => (i < 8 ? `l6#Input ${i + 1}` : 'l6#Master'));
const l6 = (o: Partial<OpenedInput> = {}): OpenedInput => ({ device: 'l6', title: 'L6max', label: 'ZOOM L6max', channels: 14, expected: [14], taps, ...o });
const map = (heard: Record<string, string[]>): RoutingMap => ({ heard, strips: [], sends: [], silent: [] });
const noise = (n: number, seed: number) => Float32Array.from({ length: n }, (_, i) => Math.sin(i * seed) * 1e-3);

describe('what this computer hears (decision 101)', () => {
  it('tells copies of one signal from channels of their own', () => {
    const a = noise(256, 1.3);
    expect(copiesOf([a, a.slice()])).toBe(true);
    expect(copiesOf([a, noise(256, 2.7)])).toBe(false);
    expect(copiesOf([a])).toBeUndefined();
    expect(copiesOf([new Float32Array(8), new Float32Array(8)])).toBeUndefined();
    expect(floorOf([a])).toBeCloseTo(-60, 0);
  });

  it('warns of a channel count its driver does not know: the tablet’s microphone in the L6max’s place', () => {
    const lines = hearingLines([l6({ label: 'Default', channels: 1 })]);
    expect(lines.find((l) => l.verdict === 'warn')!.says).toBe("L6max gives 1 channel; its USB audio gives 14: probably not it, but a microphone or the system's default input.");
    expect(hearingChecked([l6()]).verdict).toBe('look');
  });

  it('says a device heard on one channel alone is heard on a line, and one heard on every channel alike a microphone', () => {
    const line = hearingLines([l6()], map({ ct: ['l6#Input 1'] }), (s) => (s === 'ct' ? 'Circuit Tracks' : s));
    expect(line.map((l) => l.says)).toContain('L6max heard Circuit Tracks on one channel alone: its own lines, not a microphone.');
    expect(line.some((l) => l.verdict !== 'clear')).toBe(false);

    const mic = hearingLines([l6({ copies: true })], map({ ct: taps }), (s) => (s === 'ct' ? 'Circuit Tracks' : s));
    expect(mic.filter((l) => l.verdict === 'warn').map((l) => l.says)).toEqual(['L6max heard Circuit Tracks on every channel alike: a microphone in the room, not the interface?']);
    expect(mic.some((l) => l.says.includes('hold one signal in silence'))).toBe(true);

    const none = hearingLines([l6()], map({ ct: [] }));
    expect(none.at(-1)!.verdict).toBe('look');
  });
});
