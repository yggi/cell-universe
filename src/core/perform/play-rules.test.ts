import { describe, expect, it } from 'vitest';
import contract from './sequencer.vectors.json';
import { PLAYED_BY, PlayRules, playedByOf, type PlayedBy } from './play-rules';

interface Event {
  readonly after: number;
  readonly on?: number;
  readonly velocity?: number;
  readonly off?: number;
  readonly run?: string;
  readonly transpose?: string;
}

describe('how a sequencer is played', () => {
  it('keeps the family’s contract, version 1', () => {
    expect([contract.contract, contract.version, contract.vectors.length]).toEqual(['sequencer', 1, 106]);
    for (const v of contract.vectors) {
      let by = playedByOf(v);
      const rules = new PlayRules(by, v.loop);
      const heard: number[][] = [];
      for (let n = -1; n < v.ticks; n++) {
        const h = n < 0 ? null : rules.tick();
        if (h && h.place % 6 === 0) heard.push([n, (h.place % v.loop) / 6, h.over.key, h.over.velocity]);
        for (const e of (v.events as Event[]).filter((x) => x.after === n)) {
          if (e.run || e.transpose) rules.set((by = { ...by, ...(e.run ? { run: e.run } : {}), ...(e.transpose ? { transpose: e.transpose } : {}) } as PlayedBy));
          if (e.on !== undefined) rules.strike(e.on, e.velocity!);
          if (e.off !== undefined) rules.letGo(e.off);
        }
      }
      expect(heard, `${v.name}, ${v.run}, ${v.transpose}`).toEqual(v.heard);
    }
  });

  it('starts from the top again with its clock, a key still held', () => {
    const rules = new PlayRules({ run: 'trigger', transpose: 'loop' }, 96);
    rules.strike(64, 90);
    for (let n = 0; n < 50; n++) rules.tick();
    rules.from();
    expect(rules.tick()).toEqual({ place: 0, over: { key: 64, velocity: 90 } });
    // (a clock joined on its way: on its next sixteenth; with the transport, wherever the clock is)
    rules.from(31);
    expect([31, 32, 33, 34, 35].map(() => rules.tick())).toEqual([null, null, null, null, null]);
    expect(rules.tick()).toMatchObject({ place: 0 });
    rules.set({ run: 'transport', transpose: 'off' });
    rules.from(31);
    expect(rules.tick()).toEqual({ place: 31, over: { key: 60, velocity: 100 } });
  });

  it('reads its switches off a stage’s values', () => {
    expect(playedByOf({ run: 'gate', transpose: 'loop' })).toEqual({ run: 'gate', transpose: 'loop' });
    expect(playedByOf({ run: 'chord' })).toEqual(PLAYED_BY);
    expect(playedByOf(undefined)).toEqual(PLAYED_BY);
  });
});
