import { describe, expect, it } from 'vitest';
import type { Link } from '../driver';
import { modelLink, modelOf } from '../model';
import { CIRCUIT_TRACKS_DRIVER, readCircuitTracks } from './driver';
import { decodeTemplate, defaultTemplateKnobs, readTemplates, templateReply, type TemplateKnob } from './templates';

const knobs: TemplateKnob[] = defaultTemplateKnobs().map((k) =>
  k.knob === 1
    ? { ...k, type: 'nrpn14', channel: 5, bipolar: true, number: 300, bottom: 10, top: 16000 }
    : k.knob === 7
      ? { ...k, type: 'off', channel: 'track', bipolar: false, number: 0, bottom: 0, top: 0 }
      : k,
);

describe('the Circuit Tracks’ MIDI templates', () => {
  it('reads a reply’s name and knobs: a CC on the track’s channel, a wide NRPN on its own, a knob off', () => {
    const got = decodeTemplate(Uint8Array.from(templateReply(2, { name: 'Moog', knobs })));
    expect(got).toEqual({ index: 2, name: 'Moog', knobs });
  });

  it('reads the bytes Circuit Hacks documents for a CC knob: 49 <knob> 02 00 00 <channel> <flags> 00 <cc> <top> <bottom>', () => {
    const reply = Uint8Array.from([0xf0, 0x00, 0x20, 0x29, 0x01, 0x64, 0x07, 0x00, 0x10, 0x42, 0x00, 0x49, 0x03, 0x02, 0, 0, 0x02, 0x00, 0, 74, 100, 20, 0xf7]);
    const got = decodeTemplate(reply);
    if ('problem' in got) throw new Error(got.problem);
    expect(got.knobs[3]).toEqual({ knob: 3, type: 'cc', channel: 3, bipolar: false, number: 74, bottom: 20, top: 100 });
    expect(got.knobs[0]!.type).toBe('off');
  });

  it('reads all eight from the model, and keeps them in a plain read as facts and as the device sent them', async () => {
    const model = modelOf(CIRCUIT_TRACKS_DRIVER, { templates: [{ name: 'Moog', knobs }] })!;
    const read = await readTemplates(modelLink(model));
    expect(read.templates.map((t) => t.name)).toEqual(['Moog', '', '', '', '', '', '', '']);
    const state = await readCircuitTracks(modelLink(model));
    expect(state.facts[0]).toEqual({ label: 'MIDI template 1', value: 'Moog: CC 1, NRPN 300 ch 5, CC 5, CC 11, CC 12, CC 13, CC 71, –' });
    expect(state.facts[1]!.value).toBe('CC 1, CC 2, CC 5, CC 11, CC 12, CC 13, CC 71, CC 74');
    const held = state.held.find((h) => h.slot === 'midi-templates')!;
    expect(held).toMatchObject({ kind: 'data', format: 'syx', name: 'MIDI templates' });
    expect(held.bytes.filter((b) => b === 0xf7)).toHaveLength(8);
  });

  it('asks no further once a template goes unanswered', async () => {
    const asked: number[] = [];
    const deaf: Link = { send: () => {}, request: async (b) => (asked.push(b[10]!), null), pause: async () => {} };
    const read = await readTemplates(deaf);
    expect(asked).toEqual([0]);
    expect(read.problems).toEqual(['MIDI template 1: no answer']);
  });
});
