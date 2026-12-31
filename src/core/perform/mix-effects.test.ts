import { describe, expect, it } from 'vitest';
import { FORMAT, FORMATS, migrateLibrary } from '../format/library';
import { EFFECTS_MOST, mixOf } from '../format/play';
import { linkedPage } from '../format/library';
import { stageChanges } from './changes';
import { withStrip } from './mix';
import { mixEffectsOf, renameEffect, sendsOf, withEffect, withEffectAudio, withEffectStrip, withoutEffect, withSend } from './mix-effects';
import { mixShape } from './mix-groups';
import { performanceFrontmatter, performanceOf, performanceParameters, type Performance } from './performance';
import { addInSlot, slotsFor } from './use-in-play';

const play: Performance = {
  voicings: [
    { part: '0:0', to: 'instruments/kick' },
    { part: '1:1', to: 'instruments/bass' },
  ],
  transpose: 0,
  tempo: 1,
  swing: 0.5,
  loop: true,
  names: { '0:0': 'Kick' },
};
const ECHO = 'processors/seed/tape-echo';
const echoed = withSend(withSend(withEffect(play, ECHO, { dry: 0 }), '0:0', 'Tape echo', 0.4), '1:1', 'Tape echo', 1.5);

describe('effects a play’s parts share by sends (decision 197)', () => {
  it('is named by its processor, sent to by each part’s strip, and read back from the page it is written on', () => {
    expect(performanceFrontmatter('t', '', 'scores/x', echoed).mix).toEqual({
      strips: [
        { part: 'Kick', sends: { 'Tape echo': 0.4 } },
        { part: '1:1', sends: { 'Tape echo': 1 } },
      ],
      effects: [{ name: 'Tape echo', audio: [{ page: `[[${ECHO}]]`, values: { dry: 0 } }] }],
    });
    expect(performanceOf(performanceFrontmatter('t', '', 'scores/x', echoed)).mix).toEqual(echoed.mix);
    expect(performanceOf({ parameters: performanceParameters(echoed) }).mix).toEqual(echoed.mix);
    expect(sendsOf(echoed, 'Kick')).toEqual([{ effect: 'Tape echo', amount: 0.4 }]);
  });

  it('keeps a strip’s sends as its level moves, and drops the strip where they were all it said', () => {
    expect(withStrip(echoed, '0:0', { level: 0.5 }).mix!.strips.find((s) => s.part === 'Kick')).toEqual({ part: 'Kick', level: 0.5, sends: { 'Tape echo': 0.4 } });
    expect(withSend(echoed, '0:0', 'Tape echo', 0).mix!.strips.map((s) => s.part)).toEqual(['1:1']);
    expect(withSend(echoed, '0:0', 'No such', 1)).toBe(echoed);
  });

  it('takes its sends with it when it goes, itself or its last processor', () => {
    expect(withoutEffect(echoed, 'Tape echo').mix).toBeUndefined();
    expect(withEffectAudio(withStrip(echoed, '0:0', { pan: 1 }), 'Tape echo', []).mix).toEqual({ strips: [{ part: 'Kick', pan: 1 }], main: [] });
  });

  it('is renamed with what is sent to it, never to another’s name', () => {
    const two = withEffect(echoed, ECHO);
    expect(mixEffectsOf(two).map((e) => e.name)).toEqual(['Tape echo', 'Tape echo 2']);
    expect(renameEffect(two, 'Tape echo', 'Tape echo 2')).toBe(two);
    expect(sendsOf(renameEffect(two, 'Tape echo', 'Space'), '1:1')).toEqual([{ effect: 'Space', amount: 1 }]);
  });

  it('is no more than there is room for, each with a processor, sent to by name alone', () => {
    let p = play;
    for (let i = 0; i <= EFFECTS_MOST; i++) p = withEffect(p, ECHO);
    expect(mixEffectsOf(p)).toHaveLength(EFFECTS_MOST);
    const read = mixOf(
      {
        strips: [{ part: 'a', sends: { Room: 0.5, Gone: 1, Off: 0 } }],
        effects: [{ name: 'Room', audio: ['[[p/room]]'], level: 0.5, solo: true }, { name: 'Off', audio: [] }, { audio: ['[[p/x]]'] }],
      },
      linkedPage,
    );
    expect(read).toEqual({ strips: [{ part: 'a', sends: { Room: 0.5 } }], main: [], effects: [{ name: 'Room', audio: ['p/room'], level: 0.5 }] });
  });

  it('is moved as it plays but played again for a part that starts or stops sending', () => {
    expect(mixShape(withSend(echoed, '0:0', 'Tape echo', 0.9))).toBe(mixShape(echoed));
    expect(mixShape(withEffectStrip(echoed, 'Tape echo', { level: 0.2 }))).toBe(mixShape(echoed));
    expect(mixShape(withSend(echoed, '0:0', 'Tape echo', 0))).not.toBe(mixShape(echoed));
  });

  it('says what of it changed', () => {
    expect([...stageChanges(withEffectStrip(echoed, 'Tape echo', { level: 0.2 }), echoed)]).toEqual(['effect:Tape echo']);
    expect([...stageChanges(withSend(echoed, '1:1', 'Tape echo', 0.1), echoed)]).toEqual(['mix:1:1']);
    expect(stageChanges(play, echoed)).toContain('effects');
  });

  it('is a place a processor of audio goes to, a new one or one there', () => {
    expect(slotsFor({ kind: 'audio', name: 'p/room' }, echoed, []).map((s) => s.id)).toEqual(['audio:effect:Tape echo', 'effect', 'audio:main']);
    expect(mixEffectsOf(addInSlot(echoed, 'audio:effect:Tape echo', 'p/room', { size: 1 }))[0]).toMatchObject({ audio: [ECHO, 'p/room'], audioValues: [{ dry: 0 }, { size: 1 }] });
    expect(mixEffectsOf(addInSlot(echoed, 'effect', 'p/room'))[1]).toEqual({ name: 'Room', audio: ['p/room'] });
  });

  it('is version 13’s: a library of version 12 changes its own page alone', () => {
    expect(FORMATS).toContain('cell-universe/12');
    expect(FORMATS).toContain('cell-universe/13');
    const v12 = { 'universe.md': '---\nformat: cell-universe/12\n---\n', 'plays/a.md': '---\nkind: play\ntitle: A\n---\n' };
    // (and version 16's: a play a layer, decision 210)
    expect(migrateLibrary(v12)).toEqual([
      { path: 'universe.md', data: `---\nformat: ${FORMAT}\n---\n` },
      { path: 'plays/a.md', data: '---\nkind: layer\ntitle: A\nparts: []\n---\n' },
    ]);
  });
});
