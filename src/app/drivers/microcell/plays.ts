// A play sent whole to a device that plays it alone (decision 206): its parts on instruments of cells gathered as they are
// heard (`playOnCells`), each instrument encoded as one sent by itself is, the play written as the device reads it, and
// sent to one of its slots for plays (`slots`). What can't go with it is said as the person is asked.
import { pieceProblem, wholePlay, type DevicePage, type HeardPart, type LibraryPage } from '../../../core';
import { encodeOf } from '../../../web/cells/client';
import { cells } from '../../cells.svelte';
import { drafts } from '../../drafts.svelte';
import { notify } from '../../notify.svelte';
import { playOnCells } from '../../perform.svelte';
import { sendSong, songTakers } from './songs';
import { playTakers, slots, takesOf, whichDevice } from './slots.svelte';

/** A play's page sent to a device, as it is saved. */
export async function sendPlay(page: DevicePage, play: LibraryPage): Promise<boolean> {
  const takes = takesOf(page);
  if (!takes?.wholes) return false;
  try {
    await cells.refresh();
    const heard = await playOnCells(play);
    const encoded = new Map<string, Uint8Array>();
    const parts: HeardPart[] = [];
    for (const { instrument, ...part } of heard.parts) {
      let code = encoded.get(instrument.name);
      if (!code) {
        const piece = await encodeOf(instrument.name, instrument.text, part.name).catch((e: unknown) => {
          throw new Error(`${part.name}: ${e instanceof Error ? e.message : String(e)}`);
        });
        const problem = pieceProblem(piece, takes);
        if (problem) throw new Error(`${part.name}: ${problem}`);
        encoded.set(instrument.name, (code = piece.code));
      }
      parts.push({ ...part, code });
    }
    const whole = wholePlay({ ...heard, parts }, takes.wholes.parts);
    if ('problem' in whole) throw new Error(whole.problem);
    return await slots.sendPlay(page, play.title, whole, [...heard.left, ...(drafts.has(play.name) ? ['changes not saved yet'] : [])]);
  } catch (e) {
    notify(`${play.title} can’t be sent to ${page.title}: ${e instanceof Error ? e.message : String(e)}.`, 'error');
    return false;
  }
}

/** The devices plugged in that play a play alone: kept whole in a slot, or as a song on a card (decision 222). */
export const playDevices = (): DevicePage[] => [...new Set([...playTakers(), ...songTakers()])];

/** A play's page sent to the device that plays it alone; which, asked where several do. */
export async function sendPlayToDevice(play: LibraryPage): Promise<boolean> {
  const page = await whichDevice(play, playDevices());
  return page ? (songTakers().some((p) => p.name === page.name) ? sendSong(page, play) : sendPlay(page, play)) : false;
}
