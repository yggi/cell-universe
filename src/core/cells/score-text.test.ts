import { describe, expect, it } from 'vitest';
import { compileSource, EXAMPLES, readPiece, references } from '@yggi/cells';
import { SEED_CELLS_PROCESSORS } from '../seed';
import { pagesResolver, throughPage } from './cells';
import { endlessText, linesOf, partNames, textPiece, type TextVoice } from './score-text';

const zell = (() => {
  const f = readPiece(EXAMPLES.zell.file);
  if ('problems' in f) throw new Error('zell');
  return f.text;
})();
const saw: TextVoice = { instrument: 'seed_saw_bass', heads: ['saw'], params: ['cutoff', 'res'] };
const kit: TextVoice = { instrument: 'seed_kit', heads: [], drums: true, members: ['bd', 'sd', 'hh'], params: [] };
const line = (text: string, name: string) => text.split('\n').filter((l) => l.includes(` from `) && l.includes(name));

describe('a score of cells performed from its text (decision 154)', () => {
  it('reads a part’s voices off its track’s name', () => {
    expect(partNames('bd(A1) sd')).toEqual(['bd', 'sd']);
    expect(partNames('bass')).toEqual(['bass']);
  });

  it('finds the line that takes each part, and none for a voice it writes itself', () => {
    expect(linesOf(zell, [{ names: ['bass'] }, { names: ['bd', 'sd'] }])?.get(1)?.id).toBe('drumkit');
    expect(linesOf(zell, [{ names: ['nothing'] }])).toBeNull();
  });

  it('puts a part on another instrument, its loop kept and an argument it lacks dropped', () => {
    const r = textPiece(zell, [
      { names: ['bass'], on: saw },
      { names: ['arpeggio'], on: { ...saw, knobs: { cutoff: 0.25 } } },
    ]);
    if ('problem' in r) throw new Error(r.problem);
    expect(line(r.text, '&bass')).toEqual(['&bass tags="bass" loop=A1 from seed_saw_bass']);
    // (the score's own sweep of the cutoff gives way to the knob the performer set)
    expect(line(r.text, '&arpeggio')).toEqual(['&arpeggio tags="arpeggio" loop=A3 from seed_saw_bass(cutoff=0.25)']);
    expect(r.text.split('\n').length).toBe(zell.split('\n').length);
  });

  it('splits a kit’s line where its parts go apart, a drum the kit lacks lent by cells’ kit, a part off silenced', () => {
    const r = textPiece(zell, [{ names: ['bd', 'sd'], on: kit }, { names: ['metal'] }]);
    if ('problem' in r) throw new Error(r.problem);
    expect(line(r.text, 'beat')).toEqual(['&bd, &sd tags="beat" from seed_kit', '&metal=tick tags="beat" off from drumkit']);
    const lent = textPiece(zell, [{ names: ['metal'], on: kit }]);
    if ('problem' in lent) throw new Error(lent.problem);
    expect(line(lent.text, 'beat')).toEqual(['&bd, &sd tags="beat" from drumkit', '&metal=tick tags="beat" from gm_kit']);
  });

  it('puts a kit’s drums on another kit by General MIDI’s name for each, `kick` its `bd` (#272)', () => {
    const f = readPiece(EXAMPLES.ensemble.file);
    if ('problems' in f) throw new Error('ensemble');
    const names = (references(f.text).find((r) => r.id === 'ensemble_kit')?.names ?? []).map((n) => n.replace(/^&/, ''));
    expect(names).toEqual(expect.arrayContaining(['kick', 'snare', 'hat']));
    const r = textPiece(f.text, [{ names, on: { ...kit, instrument: 'seed_drumkit' } }]);
    if ('problem' in r) throw new Error(r.problem);
    expect(line(r.text, 'seed_drumkit')[0]).toMatch(/&kick=bd, &snare=sd, &hat=hh\b.* from seed_drumkit/);
  });

  it('takes the heads of a voice of several, parts of their own, together', () => {
    const hyper = readPiece(EXAMPLES.hypercell.file);
    if ('problems' in hyper) throw new Error('hypercell');
    const lead: TextVoice = { instrument: 'seed_square_lead', heads: ['lead'], params: ['cutoff'] };
    const both = textPiece(hyper.text, [
      { names: ['hookV_hookA'], on: lead },
      { names: ['hookV_hookB'], on: lead },
    ]);
    if ('problem' in both) throw new Error(both.problem);
    expect(line(both.text, '&hookV')).toEqual(['&hookV tags="synths" loop=C5 from seed_square_lead']);
    expect(textPiece(hyper.text, [{ names: ['hookV_hookA'], on: lead }, { names: ['hookV_hookB'] }])).toEqual({ problem: 'the parts of hookV go to different instruments' });
  });

  it('leaves the text as it is where every part is on what it takes', () => {
    const same = textPiece(zell, [{ names: ['lead'], on: { instrument: 'zell_lead', heads: ['lead'], params: ['time'] } }]);
    expect(same).toEqual({ text: zell });
  });

  it('goes round with no end where it loops: its bar’s laps left out, whatever says them, and nothing else (#417)', () => {
    expect(endlessText('&bar meter=4/4 laps=4 cps=0.5 # laps=2\n&a laps=3')).toBe('&bar meter=4/4 cps=0.5 # laps=2\n&a laps=3');
    expect(endlessText('&bar laps=free(30, 1..60)\n&a')).toBe('&bar\n&a');
    expect(endlessText('&a laps=3')).toBe('&a laps=3');
  });

  it('puts a voice through processors of events on its own line, resolved from the texts handed to cells (decision 201 step 6)', () => {
    const arp = SEED_CELLS_PROCESSORS.find((x) => x.slug === 'arpeggiator')!.text;
    const lead: TextVoice = { instrument: 'zell_lead', heads: ['lead'], params: ['time'], through: [{ id: 'cu_0_0_x', args: null }] };
    const r = textPiece(zell, [{ names: ['lead'], on: lead }]);
    if ('problem' in r) throw new Error(r.problem);
    expect(line(r.text, '&lead')[0]).toMatch(/ from zell_lead.* through cu_0_0_x$/);
    const resolve = pagesResolver(undefined, [throughPage('cu_0_0_x', arp)]);
    const errors = compileSource(r.text, undefined, { resolve }).diagnostics.filter((d) => d.severity === 'error');
    expect(errors.map((d) => d.message)).toEqual([]);
    expect(textPiece(zell, [{ names: ['lead'], on: { ...lead, through: [] } }])).toEqual({ text: zell });
  });
});
