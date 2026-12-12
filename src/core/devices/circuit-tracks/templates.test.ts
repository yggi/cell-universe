import { describe, expect, it } from 'vitest';
import type { Link } from '../driver';
import { modelLink, modelOf } from '../model';
import { CIRCUIT_TRACKS_DRIVER, readCircuitTracks } from './driver';
import { NTS_1_TEMPLATE, NTS_1_TEMPLATE_PAGE, CIRCUIT_TRACKS_TEMPLATES, decodeTemplate, defaultTemplateKnobs, readTemplates, templateReply, type TemplateKnob } from './templates';
import { NTS_1_CONTROL } from '../nts-1';
import {
  playedBy,
  templateFor,
  templateFrom,
  numbersText,
  rangeText,
  sameTemplates,
  sendsText,
  templateNamed,
  templateOfPage,
  templatePageFiles,
  templatePlays,
  templatesNamed,
} from '../templates';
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

  it('sets up a template for a device from its known controls, names what each plays there, and encodes it as the device keeps it', () => {
    const nts = NTS_1_CONTROL.controls!({ 'nts-1': 5 });
    const t = templateFrom(CIRCUIT_TRACKS_TEMPLATES, 2, 'NTS-1', nts);
    expect(t.controls).toHaveLength(8);
    expect(t.controls.every((c) => c.kind === 'cc' && c.channel === 5)).toBe(true);
    expect(new Set(t.controls.map((c) => c.number)).size).toBe(8);
    const names = t.controls.map((c) => playedBy(c, nts)?.name);
    expect(names.every(Boolean)).toBe(true);
    // on the track's channel, a CC is the device's on any of its channels
    expect(playedBy({ ...t.controls[0]!, channel: 'track' }, nts)?.name).toBe(names[0]);
    expect(playedBy({ ...t.controls[0]!, channel: 6 }, nts)).toBeUndefined();
    // its bytes are what the device answers with, read back the same
    const bytes = CIRCUIT_TRACKS_TEMPLATES.encode!(t);
    const back = CIRCUIT_TRACKS_TEMPLATES.decode(bytes).templates[0]!;
    expect(back.index).toBe(2);
    expect(back.name).toBe('NTS-1');
    expect(back.controls).toEqual(t.controls);
  });

  it('keeps the device a template is for as a link, read back by templateFor', async () => {
    const t = templateFrom(CIRCUIT_TRACKS_TEMPLATES, 0, 'NTS-1', NTS_1_CONTROL.controls!({}));
    const sha256 = async () => 'cd'.repeat(32);
    const made = await templatePageFiles(
      { ...t, bytes: CIRCUIT_TRACKS_TEMPLATES.encode!(t) },
      { title: 'NTS-1', driver: 'circuit-tracks', for: 'devices/nts-1', taken: '2026-12-12T10:00:00Z', sha256, says: 'Set up.' },
    );
    const page = readPage(made.files[1]!.data as string);
    if ('problems' in page) throw new Error('not a page');
    expect(templateFor(page.frontmatter)).toBe('devices/nts-1');
  });

  it('brings its NTS-1 template to a library: each knob one of the NTS-1’s, named by its driver, no type switch among them', async () => {
    expect(CIRCUIT_TRACKS_DRIVER.brings).toEqual([NTS_1_TEMPLATE_PAGE]);
    const nts = NTS_1_CONTROL.controls!({ 'nts-1': 3 });
    expect(NTS_1_TEMPLATE.controls.map((c) => playedBy(c, nts)?.name)).toEqual([
      'Oscillator · OSC A',
      'Oscillator · OSC B',
      'Filter · CUTOFF',
      'Filter · RESONANCE',
      'Envelope · ATTACK',
      'Envelope · RELEASE',
      'Delay · DELAY MIX',
      'Reverb · REVERB MIX',
    ]);
    const files = await NTS_1_TEMPLATE_PAGE.files({ sha256: async () => 'ef'.repeat(32), taken: '2026-12-12T10:30:00Z' });
    expect(files.map((f) => f.path)).toEqual(['templates/circuit-tracks/nts-1.syx', 'templates/circuit-tracks/nts-1.md']);
    const page = readPage(files[1]!.data as string);
    if ('problems' in page) throw new Error('not a page');
    expect(templatePlays(page.frontmatter)).toBe('nts-1-mk2');
    expect(page.frontmatter.attachment).toBe('nts-1.syx');
    expect(templateOfPage(page.frontmatter)?.controls).toEqual(NTS_1_TEMPLATE.controls);
    const told = CIRCUIT_TRACKS_TEMPLATES.decode(files[0]!.data as Uint8Array).templates[0]!;
    expect(told).toMatchObject({ name: 'NTS-1', controls: NTS_1_TEMPLATE.controls });
  });
});
