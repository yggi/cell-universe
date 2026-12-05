/**
 * The Circuit Tracks' current patch, asked for: the Current Patch Dump Request `F0 00 20 29 01 64 40 <0 synth 1 | 1
 * synth 2> F7` is answered over USB with a 350-byte Replace Current Patch holding that synth's patch (Programmer's
 * Reference Guide v3 p. 14, read; run here only against a fake device). Messages are at least 20 ms apart.
 */
import type { Link } from './driver';

export const dumpRequest = (synth: 0 | 1) => Uint8Array.from([0xf0, 0x00, 0x20, 0x29, 0x01, 0x64, 0x40, synth, 0xf7]);
export const isCurrentPatch = (synth: 0 | 1) => (b: Uint8Array) => b.length === 350 && b[5] === 0x64 && b[6] === 0x00 && b[7] === synth;

/** Synth 1's (0) or 2's (1) patch as the device answers, its whole message, or null when nothing came back within a second. */
export const currentPatch = (link: Link, synth: 0 | 1): Promise<Uint8Array | null> => link.request(dumpRequest(synth), isCurrentPatch(synth), 1000);
