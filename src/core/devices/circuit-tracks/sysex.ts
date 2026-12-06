/**
 * The Circuit Tracks' SysEx, as this driver speaks and hears it. Two kinds of fact, kept apart:
 *
 * - **Documented** (Novation's Circuit Tracks Programmer's Reference Guide v3, read; run here only against a fake
 *   device): the Current Patch Dump Request `F0 00 20 29 01 64 40 <0 synth 1 | 1 synth 2> F7` is answered over USB with
 *   a 350-byte Replace Current Patch holding that synth's patch (p. 14); Replace Current Patch `F0 00 20 29 01 64 00
 *   <synth> 00 <340> F7` puts a patch in the synth's working memory, nothing written to flash (p. 13); messages are at
 *   least 20 ms apart.
 * - **Heard, not documented**: what the device says on its own as it is played, read in the code of NC Editor and NC
 *   Companion (TouchOSC layouts by "Circuit Hacks", their Lua scripts, read 2026-12-06 from the owner's copies, not run
 *   here): `F0 00 20 29 01 64 04 03 <track>` when a track is chosen on the device (0–1 the synths, 2–3 the MIDI tracks,
 *   4–7 the drums), `… 04 <10|11> …` when its Projects or Packs view opens. Only listened for: nothing here is sent
 *   because of them but the documented dump request.
 *
 * Also in those scripts, and **not sent here** (decision 013: a read sends what a vendor documented or was recorded
 * sending): a ping `F0 00 20 29 00 70 F7` answered by `… 00 70 …` with the model at byte 7 (3 the Circuit, 4 the Circuit
 * Tracks); `F0 00 20 29 01 64 49 F7` answered by `… 64 09 …` with the five tracks' channels at bytes 7–11 and the pack
 * loaded at byte 22; the pack list over the file protocol's `03 40`, `03 0B 02` and `03 41`; Replace Patch to flash as
 * `F0 00 20 29 01 64 01 <pack> 00 <slot 0–127> 00 <340> F7`. docs/devices.md keeps them.
 */
import type { Link } from '../driver';
import { patchSysex, PATCH_BYTES } from '../../circuit/patch';

const HEADER = [0xf0, 0x00, 0x20, 0x29, 0x01, 0x64] as const;
const fromTracks = (b: ArrayLike<number>) => HEADER.every((x, i) => b[i] === x);

export const dumpRequest = (synth: 0 | 1) => Uint8Array.from([...HEADER, 0x40, synth, 0xf7]);
export const isCurrentPatch = (synth: 0 | 1) => (b: Uint8Array) => b.length === 350 && fromTracks(b) && b[6] === 0x00 && b[7] === synth;

/** Synth 1's (0) or 2's (1) patch as the device answers, its whole message, or null when nothing came back within a second. */
export const currentPatch = (link: Link, synth: 0 | 1): Promise<Uint8Array | null> => link.request(dumpRequest(synth), isCurrentPatch(synth), 1000);

/** What loading a patch into a synth's working memory came to. */
export type Loaded = { readonly ok: true } | { readonly ok: false; readonly problem: string };

/**
 * A patch put into synth 1's (0) or 2's (1) working memory (Replace Current Patch, p. 13), then asked for again (p. 14)
 * to check it took: what came back must be the 340 bytes sent. Nothing is written to flash; the device forgets it on a
 * restart, or keeps it only when the person saves on the device.
 */
export async function loadCurrentPatch(link: Link, synth: 0 | 1, body: Uint8Array): Promise<Loaded> {
  if (body.length !== PATCH_BYTES) return { ok: false, problem: `a patch is ${PATCH_BYTES} bytes, not ${body.length}` };
  link.send(patchSysex(body, synth));
  await link.pause(20);
  const back = await currentPatch(link, synth);
  if (!back) return { ok: false, problem: `sent to synth ${synth + 1}, but it said nothing back within a second to check it` };
  const differs = body.findIndex((b, i) => back[9 + i] !== b);
  return differs < 0 ? { ok: true } : { ok: false, problem: `sent to synth ${synth + 1}, but it holds something else (byte ${differs} differs)` };
}

/** The device's tracks in its own order, as its notices number them. */
export const TRACK_ORDER = ['synth1', 'synth2', 'midi1', 'midi2', 'drum1', 'drum2', 'drum3', 'drum4'] as const;
export type TrackId = (typeof TRACK_ORDER)[number];

/** Something the device said on its own: a track chosen on it, or its Projects or Packs view opened (heard, not documented). */
export type Notice = { readonly kind: 'track'; readonly track: TrackId } | { readonly kind: 'projects' };

export function readNotice(b: ArrayLike<number>): Notice | null {
  if (!fromTracks(b) || b[6] !== 0x04) return null;
  if (b[7] === 0x03) {
    const track = TRACK_ORDER[b[8] ?? -1];
    return track ? { kind: 'track', track } : null;
  }
  if (b[7] === 0x10 || b[7] === 0x11) return { kind: 'projects' };
  return null;
}

/** Both synths' current patches, asked for in turn 20 ms apart (p. 14): each message as it came, or why it didn't. */
export async function currentPatches(link: Link): Promise<{ readonly replies: readonly (Uint8Array | null)[]; readonly problems: readonly string[] }> {
  const replies: (Uint8Array | null)[] = [];
  const problems: string[] = [];
  for (const synth of [0, 1] as const) {
    if (synth) await link.pause(20);
    const reply = await currentPatch(link, synth);
    if (!reply) problems.push(`synth ${synth + 1}: no patch came back within a second`);
    replies.push(reply);
  }
  return { replies, problems };
}
