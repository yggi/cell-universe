/**
 * Audio interfaces (decision 046 §3, cell-universe#46): a device's audio ports found by the labels the browser gives
 * its audio inputs and outputs, as its MIDI ports are by their names (decision 013). A driver that is an audio interface
 * declares its labels' patterns (`Driver.audio`); the soundcard, a generic driver, claims any interface no other driver
 * claims. Labels, never ids: an id is per site and per machine and changes when the site's data is cleared.
 */

import type { DevicePage, LibraryPage } from '../format/library';
import { fitsPort, pageFor, type Driver } from './driver';
import { soundcardModel } from './soundcard-model';
import { inp, jack, outp } from './jacks';

/** An audio input or output as the browser lists it (`MediaDeviceInfo`). */
export interface AudioPort {
  readonly id: string;
  readonly label: string;
  readonly kind: 'input' | 'output';
}

/** An audio interface found among the inputs and outputs: its driver, the name its ports share, and the ports. */
export interface AudioFound {
  readonly driver: Driver;
  readonly name: string;
  readonly input?: AudioPort;
  readonly output?: AudioPort;
}

/** The browser's own entries for whatever the system's default is, not interfaces of their own. */
const PSEUDO = new Set(['default', 'communications']);

/**
 * An audio port's label without what a system or browser adds to it, so an interface's input and output pair: Chrome's
 * `Default - ` and `Communications - ` and USB ids (` (2367:0008)`), Windows' `Speakers (…)` and `Microphone (…)`,
 * PulseAudio's ` Analog Stereo`; inferred from those systems' habits, the EP-133's own labels not yet seen.
 */
export function audioName(label: string): string {
  let s = label
    .trim()
    .replace(/^(?:default|communications)\s*-\s*/i, '')
    .replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '');
  const wrapped = /^(?:speakers|microphone|line(?: in| out)?|headphones|headset|digital audio interface)\s*\((.+)\)$/i.exec(s);
  if (wrapped) s = wrapped[1]!.trim();
  s = s.replace(/^\d+-\s*/, '').replace(/\s+(?:analog|digital|multichannel)(?:\s+(?:stereo|mono|surround[\s\d.]*))?$/i, '');
  return s.trim() || label;
}

/** Every audio interface among the ports, its driver the first whose pattern its name fits, the soundcard's last. */
export function discoverAudio(ports: readonly AudioPort[], drivers: readonly Driver[]): AudioFound[] {
  const named = new Map<string, { input?: AudioPort; output?: AudioPort }>();
  for (const p of ports) {
    if (PSEUDO.has(p.id) || !p.label || /^monitor of /i.test(p.label)) continue;
    const name = audioName(p.label);
    const pair = named.get(name) ?? {};
    if (!pair[p.kind]) pair[p.kind] = p;
    named.set(name, pair);
  }
  const ordered = [...drivers.filter((d) => !d.fallback), ...drivers.filter((d) => d.fallback)];
  const found: AudioFound[] = [];
  for (const [name, pair] of named) {
    const driver = ordered.find((d) => d.audio?.some((p) => fitsPort(p, name)));
    if (driver) found.push({ driver, name, ...pair });
  }
  return found;
}

/** The library's device page an audio interface is: its driver's with its audio name, else its driver's only one with none named. */
export const pageOfAudio = (found: AudioFound, pages: Iterable<LibraryPage>): DevicePage | undefined => pageFor(found.driver, 'audio', found.name, pages);

/** Whether a device is reached over MIDI: every driver's but one that is an audio interface alone, as the soundcard is. */
export const speaksMidi = (driver: Driver | undefined): boolean => !driver || !(driver.audio && !driver.ports.length);

/**
 * The soundcard: any audio interface no other driver claims, the computer's own among them. Nothing is written to it. In a
 * setup it is no device of its own but one of this computer's ports (`LOCAL_DRIVER`, cell-universe#80).
 */
export const SOUNDCARD_DRIVER: Driver = {
  id: 'soundcard',
  name: 'Soundcard',
  maker: 'Generic',
  engines: [],
  recovery: 'none needed: nothing is stored on it',
  ports: [],
  fallback: true,
  audio: [{ pattern: /./, seen: 'any audio interface the browser lists that no other driver claims' }],
  // what any interface does, its own jacks unknown: what comes in goes to the computer, what the computer plays comes out
  jacks: [
    jack('usb', 'USB', 'USB', [outp('audio'), inp('audio')], 'the browser lists its input and output (decision 046)', { usb: true }),
    jack('inputs', 'Inputs', 'its own', [inp('audio')], 'any audio interface: its jacks are its own, not yet named'),
    jack('outputs', 'Outputs', 'its own', [outp('audio')], 'any audio interface: its jacks are its own, not yet named'),
  ],
  through: [
    { from: 'inputs.audio.in', to: 'usb.audio.out', seen: 'what an audio interface is: its inputs recorded by the computer' },
    { from: 'usb.audio.in', to: 'outputs.audio.out', seen: 'what an audio interface is: the computer played through its outputs' },
  ],
  capabilities: [
    { what: 'Plays what the app plays', tier: 'read', standing: 'done', via: 'Web Audio, AudioContext.setSinkId (decision 046)' },
    { what: 'Records takes', tier: 'read', standing: 'done', needs: ['audio-in'], via: 'getUserMedia and the recorder worker (decision 024)' },
  ],
  // what any interface would do, for the tests and the end-to-end runs (decision 112)
  model: soundcardModel,
  look: {
    aspect: 2.4,
    body: '#30343b',
    ink: '#9aa2ad',
    parts: [
      { kind: 'din', x: 4, y: 8, w: 22, h: 26 },
      { kind: 'knobs', x: 30, y: 8, w: 40, h: 26, count: 2 },
      { kind: 'din', x: 74, y: 8, w: 22, h: 26 },
    ],
    seen: 'any audio interface: its inputs, its gains and its outputs',
  },
};
