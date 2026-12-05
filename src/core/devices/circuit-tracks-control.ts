/**
 * The Circuit Tracks' remote control (decision 020), made here: nothing open plays it from a browser. Every number is from
 * Novation's Circuit Tracks Programmer's Reference Guide v3 (2022-10-19, read) and its User Guide v3 (read), page by page
 * in docs/devices.md; none is run on hardware yet.
 *
 * - Synth 1 and 2: notes on the synth's channel (User Guide p. 38: "MIDI note data Receive is ON", out-of-scale notes
 *   snap to the scale), and the eight macro knobs' positions, CC 80–87, 0–127 (Programmer's Reference Guide pp. 5–8).
 * - Drums 1–4: notes 60, 62, 64, 65 on the drums' channel (p. 11, the Drum Notes Table).
 * - The channels: Synth 1 on 1, Synth 2 on 2, the drums on 10 by default, each settable to 1–15, 16 the project's
 *   (User Guide p. 103; Programmer's Reference Guide pp. 3 and 11).
 */
import type { Panel } from '@yggi/webmidi/panels';
import { channelsOf, type RemoteControl } from './remote-control';

const GUIDE = "Novation, Circuit Tracks Programmer's Reference Guide v3";
const USER_GUIDE = 'Novation, Circuit Tracks User Guide v3';

/** The macro knobs' positions, macro knob 1 to 8 (pp. 5–8). */
export const CIRCUIT_MACRO_CCS = [80, 81, 82, 83, 84, 85, 86, 87] as const;
/** Drum 1 to 4's notes (p. 11). */
export const CIRCUIT_DRUM_NOTES = [60, 62, 64, 65] as const;

export const CIRCUIT_TRACKS_CONTROL: RemoteControl = {
  parts: [
    { id: 'synth1', label: 'Synth 1', channel: 1, channels: [1, 15], seen: `${USER_GUIDE}, p. 103; ${GUIDE}, p. 3` },
    { id: 'synth2', label: 'Synth 2', channel: 2, channels: [1, 15], seen: `${USER_GUIDE}, p. 103; ${GUIDE}, p. 3` },
    { id: 'drums', label: 'Drums', channel: 10, channels: [1, 15], seen: `${USER_GUIDE}, p. 103; ${GUIDE}, p. 11` },
  ],
  panel(given): Panel {
    const ch = channelsOf(CIRCUIT_TRACKS_CONTROL, given);
    // the device's face (webmidi's decision 015): one track played at a time, chosen as its track buttons choose it, the
    // synth's eight macros in a row over its notes; its colour the device's black as it looks, not a vendor's value
    return {
      id: 'circuit-tracks-control',
      name: 'Circuit Tracks',
      templates: {
        synth: {
          params: [],
          columns: 1,
          children: [
            {
              group: 'macros',
              label: 'MACROS',
              columns: 8,
              children: CIRCUIT_MACRO_CCS.map((cc, i) => ({ type: 'knob', id: `macro${i + 1}`, label: `M${i + 1}`, bind: [{ kind: 'cc', number: cc }] })),
            },
            { type: 'keyboard', id: 'keys', low: 48, high: 72 },
          ],
        },
      },
      children: [
        {
          group: 'tracks',
          tabs: true,
          tint: '#2a2b2e',
          children: [
            { group: 'synth1', label: `SYNTH 1 · CH ${ch.synth1}`, channel: ch.synth1!, use: 'synth' },
            { group: 'synth2', label: `SYNTH 2 · CH ${ch.synth2}`, channel: ch.synth2!, use: 'synth' },
            {
              group: 'drums',
              label: `DRUMS · CH ${ch.drums}`,
              channel: ch.drums!,
              children: [{ type: 'pads', id: 'pads', label: 'Drum', notes: [...CIRCUIT_DRUM_NOTES], labels: ['1', '2', '3', '4'], columns: 4, size: 1.25 }],
            },
          ],
        },
      ],
    };
  },
  leftOut: [
    { what: 'Synth parameters beyond the macros (CC and NRPN, pp. 3–4)', why: 'out of this remote control’s scope; documented, so they can be added' },
    { what: 'The macros’ destinations, start and end positions and depths (NRPN 3:0–3:127, pp. 5–8)', why: 'they edit the patch, not play it' },
    {
      what: 'Drum control (patch select, level, pitch, decay, distortion, EQ, pan: CC on the drums’ channel, p. 11)',
      why: 'out of this remote control’s scope; documented, so they can be added',
    },
    {
      what: 'Project control (reverb, delay, master filter, sidechain, mixer, FX bypass on channel 16, p. 12)',
      why: 'out of this remote control’s scope; documented, so they can be added',
    },
    { what: 'Program change (patch and project select, p. 10)', why: 'it loads a saved patch or project over what is playing: decision 020 sends none' },
    {
      what: 'The MIDI tracks (channels 3 and 4 by default, User Guide p. 103)',
      why: 'they sequence other gear (User Guide p. 57); the guides document no sound of the Circuit Tracks on them to play',
    },
  ],
  sources: [
    `${GUIDE} (fael-downloads-prod.focusrite.com/customer/prod/downloads/circuit_tracks_programmer_s_reference_guide_v3.pdf)`,
    `${USER_GUIDE} (fael-downloads-prod.focusrite.com/customer/prod/downloads/circuit_tracks_user_guide_v3_en.pdf)`,
  ],
};
