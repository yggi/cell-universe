/**
 * The Zoom LiveTrak L6 and L6max (decision 054, cell-universe#7): a mixer, an audio interface and a recorder, found by
 * its Mixer Control Port and its USB audio, its jacks drawn in a setup. Nothing is sent to it yet: Zoom documents no
 * request it answers (no SysEx, no state read), its CC numbers are the person's mapping in ZOOM L6 Editor with no
 * defaults published, and a scene recalled by Program Change replaces settings nothing here can read back first
 * (decisions 004 and 022). Its MIDI implementation chart, port names and audio device name are its operation manuals'
 * [zoomcorp.com/manuals/l6-en and l6max-en, read 2026-12-06], none yet seen on hardware.
 */
import type { Driver } from '../driver';
import { L6, L6MAX, liveTrakJacks, liveTrakThrough, type LiveTrak } from './jacks';

function liveTrak(m: LiveTrak): Driver {
  const M = `${m.manual} @ zoomcorp.com/manuals/${m.model.toLowerCase()}-en, read 2026-12-06`;
  return {
    id: `zoom-livetrak-${m.model.toLowerCase()}`,
    name: `LiveTrak ${m.model}`,
    maker: 'Zoom',
    engines: [],
    recovery: 'none needed: nothing is written to it',
    // the port that controls the mixer, by its name on each system; its MIDI I/O port is its jacks', and the third is ZOOM L6 Editor's
    ports: [
      { pattern: new RegExp(`^${m.model} Mixer Control Port\\b`), seen: `${M}: "USB MIDI port overview", macOS` },
      { pattern: new RegExp(`^MIDI(?:IN|OUT)2 \\(ZOOM ${m.model}\\)$`), seen: `${M}: "USB MIDI port overview", Windows` },
    ],
    // "In Audio Devices, select “ZOOM L6max”" (macOS); Windows' and other systems' labels not stated
    audio: [{ pattern: new RegExp(`^(?:ZOOM )?${m.model}${m.model === 'L6' ? '(?!max)' : ''}\\b`, 'i'), seen: `${M}: "Using with Mac computers", "ZOOM ${m.model}"` }],
    jacks: liveTrakJacks(m),
    through: liveTrakThrough(m),
    capabilities: [
      { what: 'Found by its Mixer Control Port and its USB audio', tier: 'read', standing: 'done', via: 'the port names in its operation manual', issue: 'cell-universe#7' },
      { what: 'Its jacks and what passes them drawn in a setup', tier: 'read', standing: 'done', via: 'its operation manual (decision 053)' },
      {
        what: `Takes recorded from its USB audio, ${m.usbOut} channels in`,
        tier: 'read',
        standing: 'done',
        via: 'class-compliant USB audio at 48 kHz, played to and recorded from as a soundcard (decision 046)',
      },
      {
        what: 'Faders, mutes, pans, EQ and sends as a panel',
        tier: 'spec',
        standing: 'blocked',
        via: 'Control Change by the mapping the person makes in ZOOM L6 Editor: Zoom publishes no default numbers, so they are learned on its page first (decision 027)',
      },
      {
        what: `Scenes A to ${'ABCD'[m.scenes - 1]} recalled`,
        tier: 'spec',
        standing: 'blocked',
        via: 'Program Change 0–2, its MIDI implementation chart; a recall replaces unsaved settings, and nothing reads them back first',
      },
      { what: "Its microSD's recordings read in file transfer mode", tier: 'read', standing: 'planned', via: 'USB mass storage, the folder mirror (decision 015)' },
    ],
  };
}

export const LIVETRAK_L6_DRIVER = liveTrak(L6);
export const LIVETRAK_L6MAX_DRIVER = liveTrak(L6MAX);
