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
