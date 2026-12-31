import { describe, expect, it } from 'vitest';
import { driverFor, driverOf } from '../devices';
import { COMPUTER, readEntry, type DevicePage, type LibraryPage } from '../format/library';
import { foldSettings, graphOf, insideOf, litWires, partsHold, settingLines, THRU_SHOWN, usbStreams, usbWords, LIT_MS } from './index';

const device = (name: string, driver: string, extra = ''): DevicePage =>
  (readEntry(`devices/${name}`, `---\nkind: device\ntitle: ${name}\ndriver: ${driver}\n${extra}---\n`) as { page: LibraryPage }).page as DevicePage;
const ct = device('ct', 'circuit-tracks', 'port: Circuit Tracks\n');
const l6 = device('l6', 'zoom-livetrak-l6max', 'port: L6max\naudio: L6max\n');
const pages = new Map([ct, l6].map((d) => [d.name, d]));
const setup = {
  devices: ['devices/ct', 'devices/l6'],
  routes: [{ from: 'devices/ct', to: 'devices/l6', signal: 'audio' as const }],
  modes: [{ device: 'devices/ct', jack: 'midi-thru', mode: 'duplicate' }],
};
const { nodes, wires } = graphOf(setup, (n) => pages.get(n), driverFor);
const node = (id: string) => nodes.find((n) => n.id === id)!;
const usbOf = (id: string) => wires.filter((w) => w.via === 'usb' && (w.from === id || w.to === id));

describe("a setup's Net (cell-universe#282)", () => {
  it('names what a USB cable carries, from its jacks: MIDI both ways, audio by channels each way, the clock where it goes', () => {
    expect(usbWords(usbStreams(node('devices/ct'), usbOf('devices/ct'), false))).toBe('MIDI ⇄');
    expect(usbWords(usbStreams(node('devices/ct'), usbOf('devices/ct'), true))).toBe('MIDI ⇄ · clock');
    expect(usbWords(usbStreams(node('devices/l6'), usbOf('devices/l6'), false))).toMatch(/^MIDI ⇄ · audio 14→ \d+←$/);
  });

  it("draws what passes inside a device as its driver says: the Circuit Tracks' mix, its MIDI Thru only in its Thru mode", () => {
    const inside = insideOf(node('devices/ct'));
    const mix = inside.find((p) => p.kind === 'mix')!;
    expect(mix.label).toBe('mix 8');
    expect(mix.voices).toBeGreaterThan(0);
    expect(mix.from).toEqual(['inputs.audio.in']);
    // the setup uses its MIDI Thru as a duplicate of the Out: nothing passes from the MIDI In to it
    expect(inside.some((p) => p.from.includes('midi-in.midi.in'))).toBe(false);
    const thru = insideOf({ ...node('devices/ct'), modes: {} });
    expect(thru.some((p) => p.kind === 'thru' && p.from[0] === 'midi-in.midi.in' && p.to[0] === 'midi-thru.midi.out')).toBe(true);
  });

  it("folds a mixer's every input to every bus into one box, and draws its effect and recorder", () => {
    const inside = insideOf(node('devices/l6'));
    const thru = inside.filter((p) => p.kind === 'thru');
    expect(thru).toHaveLength(1);
    expect(thru[0]!.label).toMatch(/^thru \d+$/);
    expect(Number(thru[0]!.label.split(' ')[1])).toBeGreaterThan(THRU_SHOWN);
    expect(inside.some((p) => p.kind === 'effect')).toBe(true);
    expect(inside.find((p) => p.kind === 'record')?.label).toBe('rec 14');
  });

  it('lists the settings a setup gives a device: its loads in order, its modes, the controls bound, folded past five', () => {
    const lines = settingLines(
      node('devices/ct'),
      {
        loads: [
          { device: 'devices/ct', part: 'synth1', slot: 4 },
          { device: 'devices/ct', part: 'synth2', preset: 'presets/warm' },
        ],
        controls: [{ from: 'devices/ct', channel: 1, cc: 74, to: 'instruments/saw', knob: 'cutoff' }],
      },
      (n) => n.split('/').pop()!,
      (p) => (p === 'synth2' ? 'Synth 2' : p),
    );
    expect(lines.map((l) => l.words)).toEqual(['1. Synth 1 patch 5', '2. Synth 2: warm', 'MIDI Thru as Duplicate', 'CC 74 ch 1 → saw cutoff']);
    expect(foldSettings(lines)).toEqual({ shown: lines, more: 0 });
    const many = [...lines, ...lines];
    expect(foldSettings(many).shown).toHaveLength(4);
    expect(foldSettings(many).more).toBe(4);
  });

  it('says what each part holds, edited where a value it recalls changed since', () => {
    const d = driverOf('circuit-tracks')!;
    const state = {
      values: {
        'synth1.patch': { value: 4, how: 'sent' as const, at: '2026-12-12T10:00:00Z' },
        'synth2.patch': { value: 11, how: 'sent' as const, at: '2026-12-12T10:00:00Z' },
        [d.parameters!.find((p) => p.id.startsWith('synth2.') && p.id !== 'synth2.patch')!.id]: { value: 3, how: 'heard' as const, at: '2026-12-12T10:05:00Z' },
      },
    };
    const held = partsHold(d, state, { synth1: 1, synth2: 2, drums: 10, project: 16 });
    expect(held.map((h) => `${h.label} ${h.words}${h.edited ? ' edited' : ''}`)).toEqual(['Synth 1 patch 5', 'Synth 2 patch 12 edited']);
  });

  it('lights a USB MIDI wire for LIT_MS after a message passed its way, and an audio wire into the computer while its input sounds', () => {
    const now = 10_000;
    const passed = (d: string) => (d === 'devices/ct' ? { rx: now - 100, tx: now - LIT_MS - 1 } : undefined);
    const lit = litWires(wires, now, passed, (input) => input === 'devices/l6');
    expect([...lit].sort()).toEqual([`audio:usb:devices/l6>${COMPUTER}`, `midi:usb:devices/ct>${COMPUTER}`]);
  });
});
