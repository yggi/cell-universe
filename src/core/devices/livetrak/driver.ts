/**
 * The Zoom LiveTrak L6 and L6max (decisions 054 to 056, cell-universe#7): a mixer, an audio interface and a recorder,
 * found by its Mixer Control Port and its USB audio, its jacks drawn in a setup, the L6max's controls named and followed
 * as it sends them (`mixer.ts`). Zoom documents no request it answers (no SysEx, no state read), so what a control is set
 * to is known only once heard: the L6max's controls are set from its page by their CCs, asked first where never heard
 * (no way back), and its scenes A–C recalled by Program Change, always asked (decisions 004, 022 and 056); the L6 is
 * sent nothing. Its MIDI implementation chart, port names and audio device name are its operation manuals'
 * [zoomcorp.com/manuals/l6-en and l6max-en, read 2026-12-06], none yet seen on hardware (cell-universe#60).
 */
import {
  foldFirmware,
  hardwareOf,
  MIDI_1_0,
  PROBED_ON_DEMAND,
  type DeviceDocument,
  type DeviceLook,
  type Driver,
  type Firmware,
  type Hardware,
  type HardwareFamily,
  type Release,
} from '../sdk';
import { L6, L6MAX, L6MAX_EFX, L6MAX_RECORDER, liveTrakJacks, liveTrakThrough, liveTrakTracks, type LiveTrak } from './jacks';
import { L6MAX_MIXER, L6MAX_MIXER_SPEC, mixerControls } from './mixer';
import { L6MAX_PARAMETERS } from './parameters';
import { l6maxModel } from './model';

const L6MAX_MANUAL: DeviceDocument = {
  id: 'operation-manual',
  title: 'LiveTrak L6max Operation Manual',
  kind: 'manual',
  url: 'https://zoomcorp.com/media/documents/E_L6max.pdf',
  format: 'pdf',
  version: 'Z2I-5717-01',
  language: 'en',
  midi: 'its MIDI implementation chart, p. 154',
  fetchable: false,
  seen: 'zoomcorp.com, 2026-12-07: no CORS header',
};
const L6_MANUAL: DeviceDocument = {
  id: 'operation-manual',
  title: 'LiveTrak L6 Operation Manual',
  kind: 'manual',
  url: 'https://zoomcorp.com/documents/3263/E_L6.pdf',
  format: 'pdf',
  version: 'Z2I-5357-01',
  language: 'en',
  midi: 'its MIDI implementation chart',
  fetchable: false,
  seen: 'zoomcorp.com, 2026-12-07: no CORS header',
};

const L6MAX_UPDATE_GUIDE: DeviceDocument = {
  id: 'firmware-update-guide',
  title: 'LiveTrak L6max Firmware Update Guide',
  kind: 'guide',
  url: 'https://zoomcorp.com/media/documents/L6max_Firmware_Update_Guide_EN.pdf',
  format: 'pdf',
  language: 'en',
  fetchable: false,
  seen: 'its support page, 2026-12-08: no CORS header',
};
const L6_UPDATE_GUIDE: DeviceDocument = {
  ...L6MAX_UPDATE_GUIDE,
  title: 'LiveTrak L6 Firmware Update Guide',
  url: 'https://zoomcorp.com/media/documents/L6_Firmware_Update_Guide_EN.pdf',
};

/** Zoom's supplementary manual for a release: what it added, each read 2026-12-08 (cell-universe#109). */
const supplement = (id: string, title: string, url: string, version: string): DeviceDocument => ({
  id,
  title,
  kind: 'manual',
  url,
  format: 'pdf',
  version,
  language: 'en',
  fetchable: false,
  seen: 'its support page, 2026-12-08: no CORS header',
});
const L6MAX_V1_1 = supplement(
  'v1-1-supplementary',
  'LiveTrak L6max V1.1 Supplementary Manual',
  'https://zoomcorp.com/media/documents/E_L6max_v1.1_Supplementary.pdf',
  'Z2I-5852-01',
);
const L6_V1_1 = supplement('v1-1-supplementary', 'LiveTrak L6 V1.10 Supplementary Manual', 'https://zoomcorp.com/media/documents/E_L6_v1.1_Supplementary.pdf', 'Z2I-5528-01');
const L6_V1_2 = supplement('v1-2-supplementary', 'LiveTrak L6 V1.20 Supplementary Manual', 'https://zoomcorp.com/media/documents/E_L6_v1.2_Supplementary.pdf', 'Z2I-5919-01');

/**
 * Its releases, each with what its supplementary manual says it added, read 2026-12-08 (cell-universe#109): none
 * documents a MIDI message, so none changes what this driver sends or hears. Zoom's support page serves only the latest,
 * a zip with no CORS header, so downloaded by hand; installed from the microSD by its update guide's steps, never from
 * here (cell-universe#180).
 */
function liveTrakReleases(m: LiveTrak): Release[] {
  const line = `zoom-livetrak-${m.model.toLowerCase()}`;
  const latest = (version: string, url: string, size: number, modified: string) => ({
    file: { url, format: 'zip' as const, size, fetchable: false },
    by: 'its microSD, by Zoom’s update guide',
    seen: `its support page, 2026-12-08: "${m.model} System Version ${version}", the zip last modified ${modified}, no CORS header; its supplementary manual read`,
  });
  return m.model === 'L6max'
    ? [
        {
          line,
          version: '1.10',
          notes: L6MAX_V1_1.url,
          changes: 'each track’s USB send level set on its menu (multitrack mode), effects on the SUB-MIX and MIX MINUS: nothing over MIDI',
          ...latest('1.10', 'https://zoomcorp.com/documents/3873/L6max_v1.10_E.zip', 1597957, '2025-11-20'),
        },
      ]
    : [
        {
          line,
          version: '1.20',
          notes: L6_V1_2.url,
          changes: 'a microSD card’s write speed tested from ZOOM L6 Editor: nothing over MIDI',
          ...latest('1.20', 'https://zoomcorp.com/documents/3581/L6_v1.20_E.zip', 2958823, '2026-11-25'),
        },
        {
          line,
          version: '1.10',
          notes: L6_V1_1.url,
          changes: 'its USB audio’s channels set at power-on: automatic, 12 in and 4 out, or 2 in and 2 out; nothing over MIDI',
          by: 'none served now: Zoom’s page offers only its latest',
          seen: 'its V1.10 Supplementary Manual (Z2I-5528-01), read 2026-12-08',
        },
      ];
}

const manualOf = (m: LiveTrak) => `${m.manual} @ zoomcorp.com/manuals/${m.model.toLowerCase()}-en, read 2026-12-06`;

/** What the LiveTrak's models share (decision 126): their maker, and nothing written to either. */
export const LIVETRAK_FAMILY: HardwareFamily = { id: 'zoom-livetrak', label: 'Zoom LiveTrak', maker: 'Zoom', recovery: 'none needed: nothing is written to it' };

/** What no firmware changes: its ports on each system, its other ports, its audio and its jacks (decisions 077 and 126). */
export function liveTrakHardware(m: LiveTrak): Hardware {
  const M = manualOf(m);
  return hardwareOf(LIVETRAK_FAMILY, {
    id: `zoom-livetrak-${m.model.toLowerCase()}`,
    name: `LiveTrak ${m.model}`,
    title: `LiveTrak ${m.model}`,
    documents: m.model === 'L6max' ? [L6MAX_MANUAL, L6MAX_UPDATE_GUIDE, L6MAX_V1_1] : [L6_MANUAL, L6_UPDATE_GUIDE, L6_V1_1, L6_V1_2],
    releases: liveTrakReleases(m),
    // its support page by Zoom, firmware and manuals, seen 2026-12-07
    support:
      m.model === 'L6max'
        ? 'https://zoomcorp.com/en/us/digital-mixer-multi-track-recorders/digital-mixer-recorder/livetrak-l6max/l6max-support/'
        : 'https://zoomcorp.com/en/us/digital-mixer-multi-track-recorders/digital-mixer-recorder/livetrak-l6-final/l6-support/',
    // the port that controls the mixer, by its name on each system; its MIDI I/O port is its jacks', and the third is ZOOM L6 Editor's
    ports: [
      { pattern: new RegExp(`^${m.model} Mixer Control Port\\b`), system: 'macos', seen: `${M}: "USB MIDI port overview", macOS` },
      { pattern: new RegExp(`^MIDI(?:IN|OUT)2 \\(ZOOM ${m.model}\\)$`), system: 'windows', seen: `${M}: "USB MIDI port overview", Windows` },
      // Android names each port by the product, `L6max` (Windows' first port is `ZOOM L6max`, the jacks'): of three, the control port taken as the second, as Windows numbers it (MIDIIN2)
      {
        pattern: new RegExp(`^${m.model}$`),
        system: 'android',
        nth: 1,
        alike: 3,
        seen: `the owner's L6max on Chrome for Android, 2026-12-07: its ports named "L6max" (cell-universe#60); which is the control port inferred from ${M}'s Windows order, not yet seen`,
      },
      // and should Android list one port alone, that one, whichever of the three it is: to be seen (cell-universe#60)
      {
        pattern: new RegExp(`^${m.model}$`),
        system: 'android',
        alike: 1,
        seen: `the owner's L6max on Chrome for Android, 2026-12-07: one name "L6max" listed; whether it is one port or three, and which, not yet seen against ${M}`,
      },
    ],
    // its other two ports, known as its so none is offered as a device of its own; nothing is sent to either
    siblings: [
      {
        role: 'jacks',
        label: 'its MIDI IN and OUT jacks',
        ports: [
          { pattern: new RegExp(`^${m.model} MIDI I/O Port\\b`), system: 'macos', seen: `${M}: "USB MIDI port overview", macOS` },
          { pattern: new RegExp(`^ZOOM ${m.model}$`), system: 'windows', seen: `${M}: "USB MIDI port overview", Windows` },
          {
            pattern: new RegExp(`^${m.model}$`),
            system: 'android',
            nth: 0,
            alike: 3,
            seen: `the first of three named "${m.model}" on Android, by ${M}'s Windows order; not yet seen`,
          },
        ],
      },
      {
        role: 'editor',
        label: "ZOOM L6 Editor's, which Zoom says not to use",
        ports: [
          { pattern: /^for L6 Editor Port\b/, system: 'macos', seen: `${M}: "USB MIDI port overview", macOS` },
          { pattern: new RegExp(`^MIDI(?:IN|OUT)3 \\(ZOOM ${m.model}\\)$`), system: 'windows', seen: `${M}: "USB MIDI port overview", Windows` },
          {
            pattern: new RegExp(`^${m.model}$`),
            system: 'android',
            nth: 2,
            alike: 3,
            seen: `the third of three named "${m.model}" on Android, by ${M}'s Windows order; not yet seen`,
          },
        ],
      },
    ],
    // "In Audio Devices, select “ZOOM L6max”" (macOS); Windows' and other systems' labels not stated
    audio: [{ pattern: new RegExp(`^(?:ZOOM )?${m.model}${m.model === 'L6' ? '(?!max)' : ''}\\b`, 'i'), seen: `${M}: "Using with Mac computers", "ZOOM ${m.model}"` }],
    jacks: liveTrakJacks(m),
    through: liveTrakThrough(m),
    recordTracks: (channels) => liveTrakTracks(m, channels),
    look: liveTrakLook(m),
  });
}

const bound = (bind: readonly string[] | undefined) => (bind ? { bind } : {});

/** Its strips as Zoom draws them: three rows of knobs, a mute each and a fader each, the L6max's tied to its mixer's parameters (decision 074). */
function liveTrakLook(m: LiveTrak): DeviceLook {
  const strips = m.mono + m.stereo;
  // only the L6max's mixer is declared as parameters (decision 055); the L6's strips are drawn, tied to nothing
  const each = (p: string) => (m.model === 'L6max' ? Array.from({ length: strips }, (_, i) => `${p}-${i + 1}`) : undefined);
  return {
    aspect: 1.7,
    body: '#1b1c1f',
    ink: '#737881',
    parts: [
      { kind: 'knobs', x: 4, y: 4, w: 76, h: 9, count: strips, ...bound(each('eq-hi')) },
      { kind: 'knobs', x: 4, y: 13, w: 76, h: 9, count: strips, ...bound(each('eq-lo')) },
      { kind: 'knobs', x: 4, y: 22, w: 76, h: 9, count: strips, ...bound(each('pan')) },
      { kind: 'buttons', x: 4, y: 33, w: 76, h: 5, cols: strips, rows: 1, ...bound(each('mute')), lit: '#ff5a4a' },
      // its faders open its mixer where it has one (decision 146)
      { kind: 'faders', x: 4, y: 40, w: 76, h: 16, count: strips, ...bound(each('level')), ...(m.model === 'L6max' ? { tool: 'mixer' } : {}) },
      { kind: 'screen', x: 83, y: 5, w: 13, h: 9 },
      { kind: 'buttons', x: 83, y: 18, w: 13, h: 12, cols: 2, rows: 2 },
      { kind: 'faders', x: 83, y: 40, w: 13, h: 16, count: 1 },
    ],
    seen: `drawn after Zoom's pictures of the ${m.model}: per strip its knobs, a mute and a fader, the master on the right`,
  };
}

/**
 * Zoom's stock line for a model, one release so far, its version not read (Zoom documents no request it answers): what
 * its operation manual documents. MIDI 1.0's inquiry and notes are taken away: Zoom documents no identity reply, nor
 * notes on its Mixer Control Port, so neither is sent (decision 054).
 */
export function liveTrakStock(m: LiveTrak): Firmware {
  const max = m.model === 'L6max';
  return {
    id: `zoom-livetrak-${m.model.toLowerCase()}@unread`,
    line: `zoom-livetrak-${m.model.toLowerCase()}`,
    version: 'unread',
    seen: `${manualOf(m)}; the release a unit runs not read, since Zoom documents no request it answers`,
    base: MIDI_1_0,
    removes: ['identity', 'notes'],
    // its own driver knows it: the device probe a tool on demand (decision 158)
    replaces: [PROBED_ON_DEMAND],
    adds: [
      {
        id: 'found',
        capability: {
          what: 'Found by its Mixer Control Port and its USB audio',
          tier: 'read',
          standing: 'done',
          needs: ['midi'],
          via: 'the port names in its operation manual',
          issue: '#7',
        },
        gives: {},
      },
      {
        id: 'jacks-drawn',
        capability: { what: 'Its jacks and what passes them drawn in a setup', tier: 'read', standing: 'done', via: 'its operation manual (decision 053)' },
        gives: {},
      },
      {
        id: 'usb-audio',
        capability: {
          what: `Takes recorded from its USB audio, ${m.usbOut} channels in`,
          tier: 'read',
          standing: 'done',
          needs: ['audio-in'],
          via: 'class-compliant USB audio at 48 kHz, played to and recorded from as a soundcard (decision 046)',
        },
        gives: {},
      },
      max
        ? {
            id: 'controls',
            capability: {
              what: 'Its controls named, and followed as they move',
              tier: 'read',
              standing: 'done',
              needs: ['midi'],
              via: "the CCs it sends when operated, by the default map: midi.guide's, the same as the dump Zoom's editor was recorded reading (decision 055)",
            },
            gives: {
              parts: [L6MAX_MIXER],
              controls: (channels) => mixerControls(channels[L6MAX_MIXER.id] ?? L6MAX_MIXER.channel),
              parameters: L6MAX_PARAMETERS,
              // what it would do with them, for the tests and the end-to-end runs (decision 112)
              model: l6maxModel,
            },
          }
        : {
            id: 'controls',
            capability: {
              what: 'Its controls named, and followed as they move',
              tier: 'read',
              standing: 'planned',
              needs: ['midi'],
              via: "the CCs it sends when operated, by midi.guide's L6 map, not yet checked against a trace",
            },
            gives: {},
          },
      {
        id: 'mixer-set',
        capability: {
          what: 'Faders, mutes, pans, EQ and sends set from here, and presets sent',
          tier: 'spec',
          standing: max ? 'done' : 'blocked',
          needs: ['midi'],
          via: 'Control Change, documented; a control never heard has no way back, so it is asked first (decision 056)',
        },
        // its EFX a passage beside the jacks' (decision 142), each channel's send among the controls it sets
        gives: max
          ? {
              mixer: L6MAX_MIXER_SPEC,
              effects: [L6MAX_EFX],
              // its mixer, heard and set, a tool of its page (decisions 055 and 146)
              tools: [{ id: 'mixer', label: 'Mixer', group: 'control', icon: 'gain', roles: ['mixer', 'effect'], hint: 'its faders, mutes, pans, EQ and sends, heard and set' }],
            }
          : {},
      },
      {
        id: 'scenes',
        capability: {
          what: max ? 'Scenes A to D recalled' : 'Scenes A to C recalled',
          tier: 'spec',
          standing: max ? 'done' : 'blocked',
          needs: ['midi'],
          via: max
            ? "Program Change 0–2, its MIDI implementation chart, and D as 3, the next, not stated there but seen recalled on the owner's unit (2026-12-07, cell-universe#109); always asked: the mixer's settings are lost unless saved on it (decision 056)"
            : "Program Change 0–2, its MIDI implementation chart, always asked: the mixer's settings are lost unless saved on it (decision 056)",
        },
        gives: {},
      },
      {
        id: 'pads',
        capability: {
          what: 'Its sound pads played by notes',
          tier: 'spec',
          standing: max ? 'planned' : 'blocked',
          needs: ['midi'],
          via: "Note On by the mapping set in ZOOM L6 Editor, velocity ignored, its operation manual's MIDI chart; the notes' numbers not published, so learned first",
        },
        gives: {},
      },
      {
        id: 'sd-card',
        capability: {
          what: "Its microSD's recordings read in file transfer mode",
          tier: 'read',
          standing: 'planned',
          needs: ['folder'],
          via: 'USB mass storage, the folder mirror (decision 015)',
        },
        // what it records there (decision 142): the L6max's read in its manual, the L6's not yet
        gives: max ? { recorder: L6MAX_RECORDER } : {},
      },
    ],
  };
}

const liveTrak = (m: LiveTrak): Driver => foldFirmware(liveTrakHardware(m), liveTrakStock(m));

export const LIVETRAK_L6_DRIVER = liveTrak(L6);
export const LIVETRAK_L6MAX_DRIVER = liveTrak(L6MAX);
