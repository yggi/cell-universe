/**
 * The LiveTraks' model (decisions 112 and 227): its three MIDI ports as Zoom's manual names them on macOS, the Mixer
 * Control Port taking its controls' CCs and its scenes' program changes on its channel (decisions 055 and 056), each
 * moved by hand sent there as it sends it, a scene recalled forgetting what it sets; ZOOM L6 Editor's port answering who
 * it is, its settings and its pads' files as it was recorded answering the editor; and its USB audio's label. Read in
 * its operation manual, midi.guide's map and philmillman/zoom-l6-companion's captures, not yet run against hardware
 * (cell-universe#60).
 */
import { parameterModel, type DeviceModel, type Driver } from '../sdk';
import { EDITOR_OPEN, LIVETRAK_INQUIRY, padFileRequest } from './dump';
import type { LiveTrak, LiveTrakModel } from './jacks';
import { COMPANION, PADS } from './settings';

const MAP = "midi.guide's default CC map, the same as L6 Editor's recorded dump (decisions 055 and 227)";

// Lifted from philmillman/zoom-l6-companion src/midi/sysex/zoomL6/__tests__/fixtures/editor-captures.json @ d97fb14
// (MIT, © 2025 philmillman): what a unit sent L6 Editor as it connected, past each message's command and pad.
const CAPTURED: Readonly<Record<LiveTrakModel, { readonly from: string; readonly dump: string; readonly pads: readonly string[] }>> = {
  L6: {
    from: '01-connect',
    dump:
      '0301010100000101010131313131000000000000000102030405060b0c0d0e0f1015161718191a2122232425262b2c2d2e2f3035363738393a3f4041424344494a4b4c4d4e53' +
      '54555657585d5e5f6667686d6e717275773c3e40410000000028003200320032005a001e003d02230073053200010101010101010101010101000000000000',
    pads: [
      '0000270000320036003000330000300033005f0000310039003000300000310033002e0000570041005600',
      '0000270000320036003000330000300033005f0000310039003000310000330037002e0000570041005600',
      '7f7f0000',
      '7f7f0000',
    ],
  },
  L6max: {
    from: 'maxA-connect',
    dump:
      '2e01000100000100000000000001010101313131310000000000000001020304050607080b0c0d0e0f10111215161718191a1b1c2122232425262728292a2b2c2d2e2f303132' +
      '333435363738393a3b3c3d3e3f404142434445464748494a4b4c4d4e4f5051525354555657585d5e5f666768696a6d6e717275773c3e40410000000028003200320032005a00' +
      '1e007f0323001d0432000101000000000000000000000000000000000000000000000000',
    pads: ['7f7f0000', '7f7f0000', '7f7f0000', '7f7f0000'],
  },
};
const bytesOf = (hex: string): number[] => hex.match(/../g)!.map((x) => parseInt(x, 16));
const same = (a: ArrayLike<number>, b: ArrayLike<number>) => a.length === b.length && Array.from(b).every((x, i) => a[i] === x);

/**
 * A model of one of them: its mixer on `channel` (1 by default, as L6 Editor sets it), its firmware `version` (four
 * characters), its dump's bytes changed by `dump`, by where they are in it; `silent`, its editor port saying nothing, as
 * while L6 Editor has it.
 */
export const liveTrakModel =
  (m: LiveTrak) =>
  (driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel => {
    const M = `${m.manual}, read 2026-12-06`;
    const captured = CAPTURED[m.model];
    const channel = typeof options.channel === 'number' ? options.channel : undefined;
    const version = typeof options.version === 'string' ? options.version : '1.10';
    const dump = bytesOf(captured.dump);
    for (const [at, x] of Object.entries((options.dump as Record<string, number> | undefined) ?? {})) dump[Number(at)] = x;
    // (where the L6's holds its channel; where the L6max's does is not known)
    if (channel && m.model === 'L6') dump[20] = channel - 1;
    const zoom = (...bytes: number[]) => [0xf0, 0x52, 0x00, 0x00, ...bytes, 0xf7];
    const port = (id: string, name: string, more: { readonly spoken: boolean; readonly reads?: boolean }) => ({
      id,
      name,
      manufacturer: 'ZOOM Corporation',
      system: 'macos' as const,
      ...more,
      seen: `${M}: "USB MIDI port overview", macOS`,
    });
    return parameterModel(driver, {
      ports: [
        port('io', `${m.model} MIDI I/O Port`, { spoken: false }),
        port('control', `${m.model} Mixer Control Port`, { spoken: true }),
        port('editor', 'for L6 Editor Port', { spoken: false, reads: true }),
      ],
      audio: [
        {
          label: `ZOOM ${m.model}`,
          system: 'macos',
          inputs: m.usbOut,
          outputs: 4,
          seen: `${M}: "Using with Mac computers", ${m.usbOut} channels to the computer, USB 1/2 and 3/4 back`,
        },
      ],
      ...(channel ? { channels: { mixer: channel } } : {}),
      receive(bytes) {
        if (options.silent) return null;
        // (the L6's own reply, recorded; the L6max's was not, so it answers the same here)
        if (same(bytes, LIVETRAK_INQUIRY)) return [[0xf0, 0x7e, 0x00, 0x06, 0x02, 0x52, 0x72, 0x00, 0x0b, 0x00, ...Array.from(version.slice(0, 4), (c) => c.charCodeAt(0)), 0xf7]];
        if (same(bytes, EDITOR_OPEN)) return [zoom(0x2a, ...dump)];
        const pad = PADS.find((n) => same(bytes, padFileRequest(n)));
        return pad ? [zoom(0x45, 0x02, pad - 1, ...bytesOf(captured.pads[pad - 1]!))] : null;
      },
      behaviours: [
        { what: 'Its faders, knobs and buttons set by their CCs on the Mixer Control Port, and sent there as they are moved', seen: MAP },
        { what: `A scene recalled by Program Change 0–${m.scenes - 1}, forgetting what the scene sets`, seen: `${M}: MIDI implementation chart (decision 056)` },
        { what: 'Its mixer on one channel, set in ZOOM L6 Editor', seen: 'decision 055' },
        { what: 'Who it is, its settings and its pads’ files answered on ZOOM L6 Editor’s port', seen: `${COMPANION}, \`${captured.from}\`` },
      ],
      unmodelled: [
        'what a scene holds: every control is unknown after a recall',
        'its settings written: its dump is as captured',
        'its audio: what its channels hear and send to the computer',
        'its MIDI I/O port: nothing is sent to it',
      ],
    });
  };
