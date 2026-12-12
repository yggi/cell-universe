// The MS-70CDR's jacks (decisions 053 and 126), as Zoom's MS-70CDR Operation Manual names them: its part names (pp. 4-5),
// its batteries' note (p. 6) and its specifications (p. 33); read in docs, not yet seen on hardware. Its USB "Firmware
// update" alone by Zoom's word; MIDI on it by the community's (g200kg/zoom-ms-utility `midimessage.md`), accepted by
// the owner as its source (decision 126).
import { inp, jack, outp, streamKey, type Jack, type Through } from '../sdk';

export const MANUAL = "Zoom's MS-70CDR Operation Manual";
export const COMMUNITY = 'g200kg/zoom-ms-utility midimessage.md (master, "a non-official document", read 2026-12-12)';

export const MS_70CDR_JACKS: readonly Jack[] = [
  jack(
    'inputs',
    'INPUT (L/MONO, R)',
    '¼″ TS ×2',
    [{ ...inp('audio', 2), names: ['L/MONO', 'R'] }],
    `${MANUAL}, pp. 4-5: "INPUT jack … Use the MONO jack for a mono connection"; p. 33: "Standard monaural phone jack x 2"; p. 6: on batteries it powers on "when a cable is connected to the L input jack"`,
  ),
  jack(
    'outputs',
    'OUTPUT (L/MONO, R)',
    '¼″ TS ×2',
    [{ ...outp('audio', 2), names: ['L/MONO', 'R'] }],
    `${MANUAL}, pp. 4-5: "OUTPUT jacks … Use the MONO jack for a mono connection"; p. 33: "Standard monaural phone jack x 2"`,
  ),
  jack('usb', 'USB', 'USB', [inp('midi'), outp('midi')], `${MANUAL}, pp. 4-5 and p. 33: "USB: Firmware update", and bus power; MIDI both ways by ${COMMUNITY}, not by Zoom`, {
    usb: true,
  }),
];

/**
 * What passes it: its inputs through its effects to its outputs, mono or stereo (pp. 4-5); whether a mono input reaches
 * both outputs depends on the effect (a stereo chorus or delay makes stereo of mono, pp. 24-29), so its channels are
 * not said.
 */
export const MS_70CDR_THROUGH: readonly Through[] = [
  {
    from: streamKey('inputs', inp('audio')),
    to: streamKey('outputs', outp('audio')),
    seen: `${MANUAL}, pp. 4-5: INPUT and OUTPUT, mono or stereo; its effects between them, pp. 24-29; read, not run`,
  },
];
