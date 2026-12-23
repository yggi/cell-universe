import { describe, expect, it } from 'vitest';
import type { LivePlayer } from '@yggi/cells/web';
import { pieceOn } from './live';

/** A shell whose moves wait till it is closed, and are refused then, as cells' are; one asked `bad` is refused at once. */
function shell() {
  const waiting: ((e: Error) => void)[] = [];
  let asks = 0;
  const wait = (x?: unknown) => {
    asks++;
    return x === 'bad' ? Promise.reject(new Error('refused')) : new Promise<never>((_, reject) => waiting.push(reject));
  };
  const s = {
    sampleRate: 48000,
    knob: wait,
    load: wait,
    set: wait,
    press: wait,
    release: wait,
    async close() {
      for (const reject of waiting) reject(new Error('cells: the shell was closed'));
    },
  } as unknown as LivePlayer;
  return { piece: pieceOn(s, 0, { currentTime: 1 }, () => {}), asks: () => asks };
}
const unheard = { ok: false, frame: 48000, wait: 0 };

describe('a live piece closed', () => {
  it('drops what it was still asked, not heard and no failure (#455)', async () => {
    const { piece } = shell();
    const asked = [piece.load('a'), piece.knob('k', 1), piece.set(0, 1), piece.press('v', 0, 1), piece.release('v', 0)];
    piece.close();
    expect(await Promise.all(asked)).toEqual(asked.map(() => unheard));
  });

  it('asks its shell nothing more', async () => {
    const { piece, asks } = shell();
    piece.close();
    expect(await piece.load('a')).toEqual(unheard);
    expect(asks()).toBe(0);
  });

  it('says any other refusal while it plays', async () => {
    await expect(shell().piece.load('bad')).rejects.toThrow('refused');
  });
});
