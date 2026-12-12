import { describe, expect, it } from 'vitest';
import type { Link } from '../driver';
import { modelLink, modelOf } from '../model';
import { CIRCUIT_TRACKS_DRIVER, readCircuitTracks } from './driver';
import { CIRCUIT_TRACKS_TEMPLATES, decodeTemplate, defaultTemplateKnobs, readTemplates, templateReply, type TemplateKnob } from './templates';
import { numbersText, rangeText, sameTemplates, sendsText, templateNamed, templateOfPage, templatePageFiles, templatesNamed } from '../templates';
import { readPage } from '../../format/page';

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

  it('reads all eight from the model, and keeps them in a plain read as one fact and as the device sent them', async () => {
    const model = modelOf(CIRCUIT_TRACKS_DRIVER, { templates: [{ name: 'Moog', knobs }] })!;
    const read = await readTemplates(modelLink(model));
    expect(read.templates.map((t) => t.name)).toEqual(['Moog', '', '', '', '', '', '', '']);
    const state = await readCircuitTracks(modelLink(model));
    expect(state.facts).toEqual([{ label: 'MIDI templates', value: '8 read' }]);
    const held = state.held.find((h) => h.slot === CIRCUIT_TRACKS_TEMPLATES.slot)!;
    expect(held).toMatchObject({ kind: 'data', format: 'syx', name: 'MIDI templates' });
    expect(held.bytes.filter((b) => b === 0xf7)).toHaveLength(8);
    // told as every driver's templates are: its knobs by their labels, each what it sends
    const told = CIRCUIT_TRACKS_TEMPLATES.decode(held.bytes);
    expect(told.problems).toEqual([]);
    expect(told.templates).toHaveLength(8);
    const moog = told.templates[0]!;
    expect(moog.controls.map(sendsText)).toEqual(['CC 1', 'NRPN 2:44', 'CC 5', 'CC 11', 'CC 12', 'CC 13', 'CC 71', 'nothing']);
    expect(moog.controls[1]).toEqual({ control: 'Knob 2', kind: 'nrpn', channel: 5, number: 300, bottom: 10, top: 16000, bipolar: true });
    expect(rangeText(moog.controls[1]!)).toBe('10–16000, centred');
    expect(decodeTemplate(moog.bytes!)).toMatchObject({ index: 0, name: 'Moog' });
    expect(CIRCUIT_TRACKS_DRIVER.templates).toBe(CIRCUIT_TRACKS_TEMPLATES);
  });

  it('names what a template sends, on the track channels where it follows the track', async () => {
    const model = modelOf(CIRCUIT_TRACKS_DRIVER, { templates: [{ name: 'Moog', knobs }] })!;
    const state = await readCircuitTracks(modelLink(model));
    const moog = CIRCUIT_TRACKS_TEMPLATES.decode(state.held.find((h) => h.slot === 'midi-templates')!.bytes).templates[0]!;
    const named = templateNamed(moog, [3, 4], 'MIDI templates');
    expect(named.filter((c) => c.number === 74)).toEqual([]);
    expect(named.filter((c) => c.name === 'Moog · Knob 1').map((c) => c.channel)).toEqual([3, 4]);
    expect(named.find((c) => c.name === 'Moog · Knob 2')).toEqual({ name: 'Moog · Knob 2', channel: 5, kind: 'nrpn', number: 300, source: 'template' });
    // all eight: an address several send named by the templates that send it, which of them is chosen not known here
    const all = CIRCUIT_TRACKS_TEMPLATES.decode(state.held.find((h) => h.slot === 'midi-templates')!.bytes).templates;
    const every = templatesNamed(all, [3], 'MIDI templates');
    expect(every.find((c) => c.number === 74)?.name).toBe('Knob 8 (MIDI templates 2–8)');
    expect(every.find((c) => c.number === 1)?.name).toBe('Knob 1 (MIDI templates 1–8)');
    expect(every.find((c) => c.number === 300)?.name).toBe('Moog · Knob 2');
    expect(sameTemplates(all).map((g) => numbersText(g.templates.map((t) => t.index + 1)))).toEqual(['1', '2–8']);
    expect(numbersText([4, 1, 3])).toBe('1, 3–4');
  });

  it('keeps a template as a data page, its controls readable and its bytes beside it, and reads it back', async () => {
    const model = modelOf(CIRCUIT_TRACKS_DRIVER, { templates: [{ name: 'Moog', knobs }] })!;
    const state = await readCircuitTracks(modelLink(model));
    const moog = CIRCUIT_TRACKS_TEMPLATES.decode(state.held.find((h) => h.slot === 'midi-templates')!.bytes).templates[0]!;
    const sha256 = async () => 'ab'.repeat(32);
    const made = await templatePageFiles(moog, { title: 'Moog', driver: 'circuit-tracks', device: 'devices/ct', taken: '2026-12-12T09:00:00Z', sha256, says: 'Read.' });
    expect(made.name).toBe('templates/circuit-tracks/moog-abababab');
    expect(made.files.map((f) => f.path)).toEqual(['templates/circuit-tracks/moog-abababab.syx', 'templates/circuit-tracks/moog-abababab.md']);
    const text = made.files[1]!.data as string;
    expect(text).toContain('format: midi-template');
    expect(text).toMatch(/nrpn: "?2:44"?/);
    const page = readPage(text);
    if ('problems' in page) throw new Error('not a page');
    const back = templateOfPage(page.frontmatter);
    expect(back?.controls).toEqual(moog.controls);
    expect(back?.index).toBe(0);
  });

  it('asks no further once a template goes unanswered', async () => {
    const asked: number[] = [];
    const deaf: Link = { send: () => {}, request: async (b) => (asked.push(b[10]!), null), pause: async () => {} };
    const read = await readTemplates(deaf);
    expect(asked).toEqual([0]);
    expect(read.problems).toEqual(['MIDI template 1: no answer']);
  });
});
