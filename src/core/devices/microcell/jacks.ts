// ChromaField's jacks (decision 053), as yggi/microcell devices/chromafield (README.md and platformio.ini @ 7464287)
// builds them: USB MIDI on the S3 (two ports, music and configuration), a serial MIDI in on its RX pin. Its LEDs are
// light, no stream this app carries. Read in its source, not yet seen on a unit.
import { inp, jack, outp, streamKey, type Jack, type Through } from '../sdk';

export const CHROMAFIELD_SOURCE = 'yggi/microcell devices/chromafield @ 7464287';

export const CHROMAFIELD_JACKS: readonly Jack[] = [
  jack(
    'usb',
    'USB',
    'USB-C',
    [inp('midi'), outp('midi')],
    `${CHROMAFIELD_SOURCE}: TinyUSB MIDI on the ESP32-S3, its ports "ChromaField" and "ChromaField Config" (board_chromafield.h); none on the C3`,
    { usb: true },
  ),
  jack('midi-in', 'MIDI IN', 'DIN or TRS, by its build', [inp('midi')], `${CHROMAFIELD_SOURCE}: UART MIDI in at 31250 baud on its RX pin (GPIO 11 on the S3, 20 on the C3)`),
];

// ChipCell's jacks, as yggi/microcell devices/chipcell (README.md and platformio.ini @ 189a455, yggi/microcell#2) builds
// them: USB MIDI on the S3 (music and configuration), serial MIDI in through an optocoupler and out through two
// resistors, and its sound from one GPIO as 1-bit PDM, an RC filter making it a line out or a piezo on one or two pins.
// Read in its source, not yet seen on a unit.
export const CHIPCELL_SOURCE = 'yggi/microcell devices/chipcell @ 189a455';

export const CHIPCELL_JACKS: readonly Jack[] = [
  jack(
    'usb',
    'USB',
    'USB-C',
    [inp('midi'), outp('midi')],
    `${CHIPCELL_SOURCE}: TinyUSB MIDI on the ESP32-S3, its ports "ChipCell" and "ChipCell Config" (board_chipcell.h); none on the C3`,
    { usb: true },
  ),
  jack(
    'midi-in',
    'MIDI IN',
    'DIN or TRS, by its build',
    [inp('midi')],
    `${CHIPCELL_SOURCE}: UART MIDI in at 31250 baud through a 6N138 on its RX pin (GPIO 11 on the S3, 20 on the C3)`,
  ),
  jack(
    'midi-out',
    'MIDI OUT',
    'DIN or TRS, by its build',
    [outp('midi')],
    `${CHIPCELL_SOURCE}: UART MIDI out through 33 Ω and 10 Ω on its TX pin (GPIO 12 on the S3, 21 on the C3), a soft thru of MIDI IN and the replies to SysEx that came in there`,
  ),
  jack(
    'audio-out',
    'Audio out',
    'a GPIO through an RC filter to a jack, or a piezo',
    [outp('audio', 1)],
    `${CHIPCELL_SOURCE}: mono 1-bit PDM on GPIO 4, filtered by 1 kΩ/10 nF and 10 kΩ/1 nF to about 1 Vrms, or a piezo through 470 Ω (bridged with GPIO 5 inverted)`,
  ),
];

// SoundPal's jacks, as yggi/microcell devices/soundpal (README.md and board_soundpal.h @ fc46cc7,
// yggi/microcell#6) builds them on an ESP32-S3 Super Mini: USB MIDI (music and configuration; its hands go out as
// notes, pressure, bend and CCs on the music port), and its sound from one GPIO as 1-bit PDM, a piezo bridged with a
// second pin by default, or an RC line out. No DIN: the board's fifteen header pins are all its controls'. Its matrix
// is light, no stream this app carries. Read in its source, not yet seen on a unit.
export const SOUNDPAL_SOURCE = 'yggi/microcell devices/soundpal @ fc46cc7';

export const SOUNDPAL_JACKS: readonly Jack[] = [
  jack(
    'usb',
    'USB',
    'USB-C',
    [inp('midi'), outp('midi')],
    `${SOUNDPAL_SOURCE}: TinyUSB MIDI, its ports "SoundPal" and "SoundPal Config" (board_soundpal.h); its pads, joystick and encoder out on the first by its routes`,
    { usb: true },
  ),
  jack(
    'audio-out',
    'Audio out',
    'a piezo, or a GPIO through an RC filter to a jack',
    [outp('audio', 1)],
    `${SOUNDPAL_SOURCE}: mono 1-bit PDM on GPIO 43, a piezo through 470 Ω bridged with GPIO 3 inverted as built, or filtered by 1 kΩ/10 nF and 10 kΩ/1 nF to a line out`,
  ),
];

// Companion's jacks (decision 170), as yggi/microcell devices/companion (README.md, board_atoms3r.h @ 68f1ce0,
// yggi/microcell#17) builds them on an M5Stack AtomS3R with an M5Stack Unit MIDI: its USB-C hosts the Launchkey Mini MK4
// and is no computer's MIDI device; the Unit MIDI's DIN in is its configuration port, and in the unit's Bypass mode
// passes on to its DIN out, the AtomS3R's own sends reaching only the SAM2695, whose sound leaves by the unit's audio
// jack; two TRS outs, Bus B for the L6max and Bus C for other gear and its replies. Read in its source and M5Stack's
// page for the Unit MIDI (docs.m5stack.com/en/unit/Unit_MIDI), not yet seen answering.
export const COMPANION_SOURCE = 'yggi/microcell devices/companion @ 68f1ce0';

export const COMPANION_JACKS: readonly Jack[] = [
  jack(
    'usb-host',
    'USB-C (host)',
    'USB-C',
    [inp('midi'), outp('midi')],
    `${COMPANION_SOURCE}, README.md: USB host for the Launchkey Mini MK4 (its DAW port's pads, encoders and OLED); no USB MIDI device toward a computer`,
  ),
  jack(
    'midi-in',
    'MIDI IN',
    'DIN (Unit MIDI)',
    [inp('midi')],
    `${COMPANION_SOURCE}, board_atoms3r.h: the Unit MIDI's DIN in, on the AtomS3R's GPIO 1 (Bus A's RX): its configuration port`,
  ),
  jack(
    'midi-out',
    'MIDI OUT',
    'DIN (Unit MIDI)',
    [outp('midi')],
    `M5Stack's page for the Unit MIDI: in Bypass mode (as ${COMPANION_SOURCE}, README.md sets it) DIN out repeats DIN in, the AtomS3R's sends going to the SAM2695 alone`,
  ),
  jack('audio-out', 'Audio out', '3.5 mm (Unit MIDI)', [outp('audio')], `M5Stack's page for the Unit MIDI: its SAM2695's sound on a 3.5 mm jack; companion plays it on Bus A`),
  jack('bus-b', 'Bus B', 'TRS type A', [outp('midi')], `${COMPANION_SOURCE}, README.md and board_atoms3r.h: TRS MIDI out on GPIO 5 for the Zoom LiveTrak L6max's mixer CCs`),
  jack(
    'bus-c',
    'Bus C',
    'TRS type A',
    [outp('midi')],
    `${COMPANION_SOURCE}, README.md and board_atoms3r.h: TRS MIDI out on GPIO 6 for other synths and grooveboxes, and the replies to what came in on MIDI IN (docs/control-protocol.md)`,
  ),
];

export const COMPANION_THROUGH: readonly Through[] = [
  {
    from: streamKey('midi-in', inp('midi')),
    to: streamKey('midi-out', outp('midi')),
    seen: "M5Stack's page for the Unit MIDI: Bypass mode passes DIN in to DIN out; read, not run",
  },
];

// fifth's jacks (decision 171), as yggi/microcell devices/fifth (README.md "The brain" and "MIDI wiring", board_tab5.h
// @ 23e9f43) builds them on an M5Stack Tab5: its USB-A hosts the Launchkey (TinyUSB's host), its USB-C is a computer's
// USB MIDI device of two cables, "fifth" (the clock out) and "fifth Config" (its configuration port); companion's buses
// on the Tab5's ports: Bus A on Port A to an M5Stack Unit MIDI (the SAM2695 and its DIN out), Bus B and C TRS outs on
// the M5-Bus; its speaker and headphone jack. Read in its source and run on the owner's Tab5 (its hardware test, all 17
// checks, 2026-12-14); the brain's ports not yet checked one by one.
export const FIFTH_SOURCE = 'yggi/microcell devices/fifth @ 23e9f43';

export const FIFTH_JACKS: readonly Jack[] = [
  jack(
    'usb-c',
    'USB-C',
    'USB-C',
    [inp('midi'), outp('midi')],
    `${FIFTH_SOURCE}, README.md: a USB MIDI device of two cables, "fifth" (its clock out) and "fifth Config" (its configuration port)`,
    { usb: true },
  ),
  jack('usb-host', 'USB-A (host)', 'USB-A', [inp('midi'), outp('midi')], `${FIFTH_SOURCE}, README.md: USB host for the Launchkey MK4 (TinyUSB), its pages companion's`),
  jack(
    'bus-a',
    'Port A (Unit MIDI)',
    'Grove',
    [inp('midi'), outp('midi')],
    `${FIFTH_SOURCE}, README.md "MIDI wiring": Bus A on Port A (G53/G54), an M5Stack Unit MIDI as on companion: the SAM2695 and its DIN out`,
  ),
  jack('bus-b', 'Bus B', 'TRS type A (M5-Bus G6)', [outp('midi')], `${FIFTH_SOURCE}, README.md "MIDI wiring": TRS MIDI out on G6, the L6max's as on companion`),
  jack('bus-c', 'Bus C', 'TRS type A (M5-Bus G52)', [outp('midi')], `${FIFTH_SOURCE}, README.md "MIDI wiring": TRS MIDI out on G52, for other gear as on companion`),
  jack(
    'bus-d',
    'Bus D',
    'TRS type A (M5-Bus G17)',
    [outp('midi')],
    'yggi/microcell devices/fifth @ fae8a12, README.md "MIDI wiring": a second TRS MIDI out for other gear, on G17, fifth’s own',
  ),
  jack('speaker', 'Speaker', 'built in', [outp('audio')], `${FIFTH_SOURCE}, README.md: the ES8388's speaker; a click only in its first version`),
  jack('headphones', 'Headphones', '3.5 mm', [outp('audio')], `${FIFTH_SOURCE}, README.md: the ES8388's jack`),
];

// protocell's jacks (decision 192), as yggi/microcell devices/protocell (README.md "Wiring" and board.h @ c3b639e) builds
// them on a Waveshare ESP32-S3-Zero: USB MIDI of two cables, and a MAX98357A amplifier on I2S with a speaker on it, both of
// its slots the same mono signal. Its serial MIDI (GPIO 5 and 6) is joined by a jumper for its hardware test, no jack yet.
// Its sound path and USB were run on the owner's unit (2026-12-22); its slots read, not yet run.
export const PROTOCELL_SOURCE = 'yggi/microcell devices/protocell @ c3b639e';

export const PROTOCELL_JACKS: readonly Jack[] = [
  jack(
    'usb',
    'USB',
    'USB-C',
    [inp('midi'), outp('midi')],
    `${PROTOCELL_SOURCE}, README.md: a USB MIDI device of two cables, "protocell" (its notes) and "protocell Config" (its configuration port)`,
    { usb: true },
  ),
  jack('speaker', 'Speaker', 'on its amplifier', [outp('audio', 1)], `${PROTOCELL_SOURCE}, README.md "Wiring": a MAX98357A on I2S, mono, its speaker on the amplifier's terminals`),
];
