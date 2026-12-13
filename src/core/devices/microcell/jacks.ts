// ChromaField's jacks (decision 053), as yggi/microcell devices/chromafield (README.md and platformio.ini @ 7464287)
// builds them: USB MIDI on the S3 (two ports, music and configuration), a serial MIDI in on its RX pin. Its LEDs are
// light, no stream this app carries. Read in its source, not yet seen on a unit.
import { inp, jack, outp, type Jack } from '../sdk';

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

// SoundPal Color's jacks, as yggi/microcell devices/soundpal_color (README.md and board_soundpal.h @ 4d19826,
// yggi/microcell#6) builds them on an ESP32-S3 Super Mini: USB MIDI (music and configuration; its hands go out as
// notes, pressure, bend and CCs on the music port), and its sound from one GPIO as 1-bit PDM, a piezo bridged with a
// second pin by default, or an RC line out. No DIN: the board's fifteen header pins are all its controls'. Its matrix
// is light, no stream this app carries. Read in its source, not yet seen on a unit.
export const SOUNDPAL_SOURCE = 'yggi/microcell devices/soundpal_color @ 4d19826';

export const SOUNDPAL_JACKS: readonly Jack[] = [
  jack(
    'usb',
    'USB',
    'USB-C',
    [inp('midi'), outp('midi')],
    `${SOUNDPAL_SOURCE}: TinyUSB MIDI, its ports "SoundPal Color" and "SoundPal Color Config" (board_soundpal.h); its pads, joystick and encoder out on the first by its routes`,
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
