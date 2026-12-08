/**
 * The L6max's model (decision 112): its three MIDI ports as Zoom's manual names them on macOS, the Mixer Control Port
 * taking its controls' CCs and its scenes' program changes on its channel (decisions 055 and 056), each moved by hand
 * sent there as it sends it, a scene recalled forgetting what it sets, and its USB audio's label. Read in its operation
 * manual and midi.guide's map, not yet run against hardware (cell-universe#60).
 */
import type { Driver } from '../driver';
import { parameterModel, type DeviceModel } from '../model';

const M = 'Zoom L6max operation manual, read 2026-12-06';
const MAP = "midi.guide's default CC map, the same as L6 Editor's recorded dump (decision 055)";

/** Its model, its mixer on `channel` (1 by default, as L6 Editor sets it). */
export function l6maxModel(driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel {
  const channel = typeof options.channel === 'number' ? options.channel : undefined;
  const port = (id: string, name: string, spoken: boolean) => ({
    id,
    name,
    manufacturer: 'ZOOM Corporation',
    system: 'macos' as const,
    spoken,
    seen: `${M}: "USB MIDI port overview", macOS`,
  });
  return parameterModel(driver, {
    ports: [port('io', 'L6max MIDI I/O Port', false), port('control', 'L6max Mixer Control Port', true), port('editor', 'for L6 Editor Port', false)],
    audio: [
      { label: 'ZOOM L6max', system: 'macos', inputs: 14, outputs: 4, seen: `${M}: "Using with Mac computers", 14 channels to the computer in Multi Track, USB 1/2 and 3/4 back` },
    ],
    ...(channel ? { channels: { mixer: channel } } : {}),
    behaviours: [
      { what: 'Its faders, knobs and buttons set by their CCs on the Mixer Control Port, and sent there as they are moved', seen: MAP },
      { what: 'A scene recalled by Program Change 0–3, forgetting what the scene sets', seen: `${M}: MIDI implementation chart (decision 056)` },
      { what: 'Its mixer on one channel, set in ZOOM L6 Editor', seen: 'decision 055' },
    ],
    unmodelled: [
      'what a scene holds: every control is unknown after a recall',
      'its menus (USB audio mode, MIDI OUT mode), set only on the unit',
      'its audio: what its channels hear and send to the computer',
      'its MIDI I/O and editor ports: nothing is sent to them',
    ],
  });
}
