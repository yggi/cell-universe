import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SEED_FILES } from '@yggi/cells/library';
import { encodeInstrument } from '../../cells/encode';
import { modelLink } from '../model';
import { clampTo } from '../state';
import {
  encodePlay,
  heldPiece,
  isPlay,
  pieceReady,
  pieceSlots,
  playNumber,
  playSlots,
  playsAmong,
  PROTOCELL_DRIVER,
  PROTOCELL_MANIFEST,
  protocellModel,
  readPieceBack,
  readPlay,
  sendPiece,
  slotFor,
  slotWords,
  wholePlay,
  type HeardPlay,
  type HeardPart,
} from './index';

const takes = PROTOCELL_MANIFEST.cells!;
/** A play as microcell's own native test writes it (test/test_cells_play/play.txt). */
const theirs = Uint8Array.from(
  readFileSync(new URL('../../../../fixtures/microcell/cells-play.txt', import.meta.url), 'utf8')
    .replace(/\s/g, '')
    .match(/../g)!,
  (h) => parseInt(h, 16),
);
const page = (id: string) => Object.values(SEED_FILES).find((f) => new RegExp(`^id: ${id}$`, 'm').test(f))!;
const codeOf = (id: string) => {
  const made = encodeInstrument(page(id), id);
  if ('problem' in made) throw new Error(made.problem);
  return made.code;
};
const part = (over: Partial<HeardPart> = {}): HeardPart => ({
  name: 'Bass',
  drums: false,
  level: 1,
  knobs: {},
  code: Uint8Array.of(1),
  notes: [{ at: 0, length: 0.25, key: 36, velocity: 100 }],
  ...over,
});
const heard = (parts: readonly HeardPart[], over: Partial<HeardPlay> = {}): HeardPlay => ({ bpm: 120, seconds: 2, bar: 2, loops: true, parts, ...over });
const made = (h: HeardPlay, most = 4) => {
  const p = wholePlay(h, most);
  if ('problem' in p) throw new Error(p.problem);
  return p;
};

describe('a whole play as protocell reads it (decision 206)', () => {
  it('the firmware’s own, byte for byte, both ways', () => {
    const p = readPlay(theirs);
    if ('problem' in p) throw new Error(p.problem);
    expect(p).toMatchObject({ ticks: 192, bpm: 96.5, length: 768, loops: true });
    expect(p.parts.map((x) => [x.channel, x.name, x.notes.length])).toEqual([
      [1, 'Bass', 4],
      [10, 'Drums', 4],
    ]);
    expect(p.parts[0]!.notes[1]).toEqual({ at: 192, length: 96, key: 48, velocity: 80 });
    expect(encodePlay(p)).toEqual(theirs);
  });

  it('cut short anywhere, or longer, it is refused', () => {
    for (let n = 0; n < theirs.length; n += 7) expect(readPlay(theirs.slice(0, n)), `${n} bytes`).toHaveProperty('problem');
    expect(readPlay(Uint8Array.of(...theirs, 0))).toHaveProperty('problem');
    expect(isPlay(codeOf('synthbass'))).toBe(false);
  });

  it('notes in seconds laid on its ticks, a loop to the end of its bar', () => {
    const p = made(
      heard(
        [
          part({
            notes: [
              { at: 1.5, length: 0.5, key: 40, velocity: 90 },
              { at: 0.125, length: 0.001, key: 36, velocity: 200 },
            ],
          }),
        ],
        { seconds: 2.1 },
      ),
    );
    expect(p.length).toBe(8 * 192);
    expect(p.parts[0]!.notes).toEqual([
      { at: 48, length: 1, key: 36, velocity: 127 },
      { at: 576, length: 192, key: 40, velocity: 90 },
    ]);
    expect(made(heard([part()], { seconds: 2.0001 })).length).toBe(4 * 192);
    expect(made(heard([part()], { seconds: 2.25, loops: false })).length).toBe(864);
  });

  it('a tempo past the clock’s halved or doubled, every note where it was', () => {
    const notes = [{ at: 1, length: 0.5, key: 36, velocity: 100 }];
    for (const bpm of [20, 60, 239, 300, 1000]) {
      const p = made(heard([part({ notes })], { bpm }));
      expect(p.bpm).toBeGreaterThanOrEqual(40);
      expect(p.bpm).toBeLessThanOrEqual(240);
      expect((p.parts[0]!.notes[0]!.at / p.ticks) * (60 / p.bpm)).toBeCloseTo(1, 2);
    }
  });

  it('drums on 10, the others past it, silent parts out, parts of one sound joined', () => {
    const p = made(
      heard([
        part({ name: 'Bässe', code: Uint8Array.of(1) }),
        part({ name: 'Off', level: 0 }),
        part({ name: 'None', notes: [] }),
        part({ name: 'Drums', drums: true, code: Uint8Array.of(2) }),
        part({ name: 'Lead', code: Uint8Array.of(1), notes: [{ at: 0, length: 1, key: 30, velocity: 1 }] }),
        part({ name: 'Bright', knobs: { cutoff: 0.5 } }),
        part({ name: 'More drums', drums: true, code: Uint8Array.of(3) }),
      ]),
    );
    expect(p.parts.map((x) => [x.channel, x.name, x.notes.map((n) => n.key)])).toEqual([
      [1, 'Basse, Lead', [30, 36]],
      [10, 'Drums', [36]],
      [2, 'Bright', [36]],
      [3, 'More drums', [36]],
    ]);
    expect(readPlay(encodePlay(p))).toMatchObject({ parts: [{ name: 'Basse, Lead' }, {}, { knobs: { cutoff: 128 / 255 } }, {}] });
  });

  it('refused with why: too many sounds, or none', () => {
    const five = [1, 2, 3, 4, 5].map((n) => part({ code: Uint8Array.of(n) }));
    expect(wholePlay(heard(five), 4)).toEqual({ problem: expect.stringMatching(/5 parts of different sounds, and 4/) });
    expect(wholePlay(heard([part({ level: 0 })]), 4)).toEqual({ problem: expect.stringMatching(/nothing of it is heard/) });
  });
});

describe('plays in protocell’s slots', () => {
  it('its clock started is known as started, its 14-bit switch on', () => {
    const on = PROTOCELL_DRIVER.parameters!.find((p) => p.id === 'clock.play')!;
    expect([8191, 8192, 16383].map((v) => clampTo(on.domain, clampTo(on.domain, v)))).toEqual([0, 16383, 16383]);
  });

  const setPlay = (link: ReturnType<typeof modelLink>, n: number) => {
    const c = PROTOCELL_MANIFEST.controls.find((x) => x.id === 'play.whole')!;
    const wire = Math.round((n * 16383) / c.hi);
    for (const m of [
      [0xb0, 99, c.nrpn! >> 7],
      [0xb0, 98, c.nrpn! & 127],
      [0xb0, 6, wire >> 7],
      [0xb0, 38, wire & 127],
    ])
      link.send(Uint8Array.from(m));
  };

  it('its own sixteen, apart from the instruments', () => {
    expect(playSlots(takes)).toEqual({ first: 2049, last: 2064 });
    expect([12, 2048, 2049, 2064, 2065].map((s) => playNumber(takes, s))).toEqual([undefined, undefined, 1, 16, undefined]);
    expect([slotWords(takes, 12), slotWords(takes, 2050)]).toEqual(['program 12', 'play 2']);
    expect(playSlots({})).toBeUndefined();
  });

  it('one sent, listed, chosen, playing, read back as it was', async () => {
    const link = modelLink(protocellModel(PROTOCELL_DRIVER, {}));
    const slot = slotFor('Night', [], playSlots(takes)!)!;
    const play = made(heard([part({ name: 'Bass', code: codeOf('synthbass') }), part({ name: 'Drums', drums: true, code: codeOf('ensemble_kit') })]));
    const code = encodePlay(play);
    expect(await sendPiece(link, slot, { name: 'Night', code })).toBeNull();
    expect(await pieceSlots(link)).toEqual([]);
    const listed = playsAmong(takes, (await pieceSlots(link, 1000, playSlots(takes)!.first)) as never);
    expect(listed).toMatchObject([{ slot: 2049, name: 'Night', size: code.length }]);
    expect(await readPieceBack(link, listed[0]!)).toEqual(code);
    setPlay(link, 1);
    expect(await pieceReady(link, 2049)).toMatchObject({ state: 'ready', program: 2049, name: 'Bass' });
    expect(heldPiece(listed[0]!, code, 1)).toMatchObject({ slot: 'play-1', format: 'cells-play', ext: 'cpl' });
  });

  it('one it can’t play refused whole, with the part’s name', async () => {
    const link = modelLink(protocellModel(PROTOCELL_DRIVER, {}));
    const code = encodePlay(made(heard([part({ name: 'Lead' })])));
    expect(await sendPiece(link, 2049, { name: 'No', code })).toMatch(/^Lead: bytecode/);
    expect(await sendPiece(link, 2065, { name: 'No', code })).toMatch(/no such slot/);
  });
});
