/**
 * The Zoom LiveTrak L6 and L6max (decisions 054 and 055, cell-universe#7): a mixer, an audio interface and a recorder,
 * found by its Mixer Control Port and its USB audio, its jacks drawn in a setup, the L6max's controls named and followed
 * as it sends them (`mixer.ts`). Nothing is sent to it: Zoom documents no request it answers (no SysEx, no state read),
 * so a control set from here or a scene recalled would overwrite what nothing can read back first (decisions 004 and
 * 022). Its MIDI implementation chart, port names and audio device name are its operation manuals'
 * [zoomcorp.com/manuals/l6-en and l6max-en, read 2026-12-06], none yet seen on hardware.
 */
import type { Driver } from '../driver';
import { L6, L6MAX, liveTrakJacks, liveTrakThrough, type LiveTrak } from './jacks';
import { mixerControls } from './mixer';

function liveTrak(m: LiveTrak): Driver {
  const M = `${m.manual} @ zoomcorp.com/manuals/${m.model.toLowerCase()}-en, read 2026-12-06`;
  return {
    id: `zoom-livetrak-${m.model.toLowerCase()}`,
    name: `LiveTrak ${m.model}`,
    title: `LiveTrak ${m.model}`,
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
    ...(m.model === 'L6max' ? { controls: mixerControls } : {}),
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
      ...(m.model === 'L6max'
        ? [
            {
              what: 'Its controls named, and followed as they move',
              tier: 'read' as const,
              standing: 'done' as const,
              via: "the CCs it sends when operated, by the default map: midi.guide's, the same as the dump Zoom's editor was recorded reading (decision 055)",
            },
          ]
        : [
            {
              what: 'Its controls named, and followed as they move',
              tier: 'read' as const,
              standing: 'planned' as const,
              via: "the CCs it sends when operated, by midi.guide's L6 map, not yet checked against a trace",
            },
          ]),
      {
        what: 'Faders, mutes, pans, EQ and sends set from here',
        tier: 'spec',
        standing: 'blocked',
        via: 'Control Change, documented; but nothing reads what it would overwrite, so there is no way back (decision 004)',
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
