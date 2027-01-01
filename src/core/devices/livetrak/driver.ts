/**
 * The Zoom LiveTrak L6 and L6max (decisions 054 to 056 and 227, cell-universe#7): a mixer, an audio interface and a
 * recorder. The L6 is the foundation (`liveTrakLayers`): found by its Mixer Control Port and its USB audio, its jacks
 * drawn in a setup, its controls named, followed and set by their CCs (`mixer.ts`), its settings read over ZOOM L6
 * Editor's port (`dump.ts`). The L6max is the same layers for its own channels, and a layer of its own on top
 * (`L6MAX_LAYER`). What a control stands at is known only once heard: a control never heard has no way back, so setting
 * it is asked first, and a scene recalled by Program Change is always asked (decisions 004, 022 and 056). Its MIDI
 * implementation chart, port names and audio device name are its operation manuals' [zoomcorp.com/manuals/l6-en and
 * l6max-en, read 2026-12-06]; the editor's port answers as philmillman/zoom-l6-companion recorded it (@ d97fb14), read,
 * not yet run on hardware (cell-universe#60).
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
  type Layer,
  type Release,
} from '../sdk';
import { L6, L6MAX, liveTrakJacks, liveTrakRecorder, liveTrakThrough, liveTrakTracks, type LiveTrak } from './jacks';
import { DUMP_SEEN, readLiveTrak } from './dump';
import { LIVETRAK_MIXER, liveTrakMixer } from './mixer';
import { mixerParameters } from './parameters';
import { L6MAX_SETTINGS, liveTrakSettings } from './settings';
import { liveTrakModel } from './model';
import { liveTrakGraph } from './graph';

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

/** What the LiveTrak's models share (decision 126): their maker, and nothing either keeps written. */
export const LIVETRAK_FAMILY: HardwareFamily = {
  id: 'zoom-livetrak',
  label: 'Zoom LiveTrak',
  maker: 'Zoom',
  recovery: 'none needed: nothing it keeps is written, only its controls moved and its scenes recalled, as by hand',
};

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
    // its other two ports, known as its so none is offered as a device of its own: nothing is sent to the jacks', and the editor's is read over (decision 227)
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
        label: "ZOOM L6 Editor's, which its settings are read over",
        reads: true,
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

/** Its strips as Zoom draws them: three rows of knobs, a mute each and a fader each, each tied to its mixer's parameters (decision 074). */
function liveTrakLook(m: LiveTrak): DeviceLook {
  const strips = m.mono + m.stereo;
  const each = (p: string) => ({ bind: Array.from({ length: strips }, (_, i) => `${p}-${i + 1}`) });
  return {
    aspect: 1.7,
    body: '#1b1c1f',
    ink: '#737881',
    parts: [
      { kind: 'knobs', x: 4, y: 4, w: 76, h: 9, count: strips, ...each('eq-hi') },
      { kind: 'knobs', x: 4, y: 13, w: 76, h: 9, count: strips, ...each('eq-lo') },
      { kind: 'knobs', x: 4, y: 22, w: 76, h: 9, count: strips, ...each('pan') },
      { kind: 'buttons', x: 4, y: 33, w: 76, h: 5, cols: strips, rows: 1, ...each('mute'), lit: '#ff5a4a' },
      // its faders open its mixer (decision 146)
      { kind: 'faders', x: 4, y: 40, w: 76, h: 16, count: strips, ...each('level'), tool: 'mixer' },
      { kind: 'screen', x: 83, y: 5, w: 13, h: 9 },
      { kind: 'buttons', x: 83, y: 18, w: 13, h: 12, cols: 2, rows: 2 },
      { kind: 'faders', x: 83, y: 40, w: 13, h: 16, count: 1 },
    ],
    seen: `drawn after Zoom's pictures of the ${m.model}: per strip its knobs, a mute and a fader, the master on the right`,
  };
}

/** Both models' layers, the L6's all it has: what each does the same, by its own channels. */
function liveTrakLayers(m: LiveTrak): Layer[] {
  const mix = liveTrakMixer(m);
  const last = mix.scenes.at(-1)!;
  return [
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
    { id: 'inside', gives: { graph: liveTrakGraph(m) } },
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
    {
      id: 'controls',
      capability: {
        what: 'Its controls named, and followed as they move',
        tier: 'read',
        standing: 'done',
        needs: ['midi'],
        via: "the CCs it sends when operated, by the default map: midi.guide's, the same as the dump Zoom's editor was recorded reading (decisions 055 and 227)",
      },
      gives: {
        parts: [LIVETRAK_MIXER],
        controls: (channels) => mix.named(channels[LIVETRAK_MIXER.id] ?? LIVETRAK_MIXER.channel),
        parameters: [...mixerParameters(mix), ...liveTrakSettings(m)],
        // what it would do with them, for the tests and the end-to-end runs (decision 112)
        model: liveTrakModel(m),
      },
    },
    {
      id: 'mixer-set',
      capability: {
        what: 'Faders, mutes, pans, EQ and sends set from here, and presets sent',
        tier: 'spec',
        standing: 'done',
        needs: ['midi'],
        via: 'Control Change, documented; a control never heard has no way back, so it is asked first (decision 056)',
      },
      gives: {
        mixer: mix.spec,
        // its mixer, heard and set, a tool of its page (decisions 055 and 146)
        tools: [{ id: 'mixer', label: 'Mixer', group: 'control', icon: 'gain', roles: ['mixer', 'effect'], hint: 'its faders, mutes, pans, EQ and sends, heard and set' }],
      },
    },
    {
      id: 'scenes',
      capability: {
        what: `Scenes A to ${last.label} recalled`,
        tier: 'spec',
        standing: 'done',
        needs: ['midi'],
        via: `Program Change 0–2, its MIDI implementation chart${last.seen ? `, and ${last.label} as ${last.program}, the next, not stated there but ${last.seen}` : ''}; always asked: the mixer's settings are lost unless saved on it (decision 056)`,
      },
      gives: {},
    },
    {
      id: 'settings-set',
      capability: {
        what: 'Its settings changed from here: effect knobs, AUX send points, pads, modes',
        tier: 'replay',
        standing: 'planned',
        needs: ['midi'],
        via: "the SysEx ZOOM L6 Editor was recorded writing them by; the editor's session it needs, and a way back for each, not built (decision 227)",
      },
      gives: {},
    },
    {
      id: 'pads',
      capability: {
        what: 'Its sound pads played by notes',
        tier: 'spec',
        standing: 'planned',
        needs: ['midi'],
        via: "Note On by the mapping set in ZOOM L6 Editor, velocity ignored, its operation manual's MIDI chart; each pad's note read where the dump is known to hold it",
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
      // what it records there (decision 142)
      gives: { recorder: liveTrakRecorder(m) },
    },
  ];
}

/** What the L6max has past the L6's layers made for its channels: its own settings, read in its manual. */
const L6MAX_LAYER: Layer = {
  id: 'l6max',
  requires: ['controls'],
  capability: {
    what: 'Its USB audio mode, mix minus, Monitor Point, Sub-Out Point and the pads’ clock told apart',
    tier: 'read',
    standing: 'done',
    via: 'its operation manual, pp. 64-67, 85-86 and 114-117; three of them read from it (decision 227)',
  },
  gives: { parameters: L6MAX_SETTINGS },
};

/**
 * Zoom's stock line for a model: what its operation manual documents, and what its editor's port was recorded
 * answering, where its release is read from. MIDI 1.0's notes are taken away: Zoom documents none on its Mixer Control
 * Port (decision 054).
 */
export function liveTrakStock(m: LiveTrak): Firmware {
  const line = `zoom-livetrak-${m.model.toLowerCase()}`;
  return {
    id: `${line}@unread`,
    line,
    version: 'unread',
    seen: `${manualOf(m)}; the release a unit runs read from its identity reply on ZOOM L6 Editor's port (decision 227)`,
    base: MIDI_1_0,
    removes: ['notes'],
    replaces: [
      {
        id: 'identity',
        capability: {
          what: `Asked who it is, its firmware and its settings${m.model === 'L6max' ? ' (three of them yet)' : ''} on Read, its faders never: nothing tells them`,
          tier: 'read',
          standing: 'done',
          needs: ['midi'],
          via: `${DUMP_SEEN}, on that port alone; not while ZOOM L6 Editor is open`,
        },
        gives: { read: readLiveTrak(m) },
      },
      // its own driver knows it: the device probe a tool on demand (decision 158)
      PROBED_ON_DEMAND,
    ],
    adds: [...liveTrakLayers(m), ...(m.model === 'L6max' ? [L6MAX_LAYER] : [])],
  };
}

const liveTrak = (m: LiveTrak): Driver => foldFirmware(liveTrakHardware(m), liveTrakStock(m));

export const LIVETRAK_L6_DRIVER = liveTrak(L6);
export const LIVETRAK_L6MAX_DRIVER = liveTrak(L6MAX);
