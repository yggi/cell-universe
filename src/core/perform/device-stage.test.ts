import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_DRIVER, controlOf, driverOf, stageProblems, type Driver } from '../devices';
import type { Wire } from '../setups/setup';
import { deviceFaceOf } from './device-faces';
import { deviceStageOf, type DeviceStageKnows } from './device-stage';
import { graphStages, nodeHigh, stageGraphOf } from './stage-graph';

const PROTOCELL = driverOf('microcell-protocell')!;
const CT = 'devices/ct';
const wire = (w: Partial<Wire> & Pick<Wire, 'from' | 'to' | 'signal'>): Wire => ({ key: `${w.from}>${w.to}:${w.signal}`, via: 'cable', cable: 'c', ...w });
const knows = (more: Partial<DeviceStageKnows> = {}): DeviceStageKnows => ({
  id: CT,
  value: () => undefined,
  wires: [],
  title: (n) => n.replace('devices/', '').toUpperCase(),
  ...more,
});
const voices = (d: Driver, k: DeviceStageKnows) => Object.fromEntries(deviceStageOf(d, k)!.parts.map((p) => [p.label, p.voices[0]!]));

describe('a device’s inside as a stage (decision 196)', () => {
  it('is none where its driver declares none', () => {
    expect(deviceStageOf(driverOf('midi-device')!, knows())).toBeUndefined();
  });

  it('says what a driver names that it hasn’t', () => {
    const s = CIRCUIT_TRACKS_DRIVER.stage!;
    const bad = { ...CIRCUIT_TRACKS_DRIVER, stage: { ...s, to: ['nowhere.audio.out'], parts: [{ ...s.parts[0]!, from: ['tape'] }] } };
    expect(stageProblems(bad)).toEqual(['stream nowhere.audio.out is not its own', 'source tape is not its own']);
  });

  it('draws the Circuit Tracks from its sequencer and MIDI in through five parts, a mixer and the master filter to its outputs', () => {
    const g = stageGraphOf(deviceStageOf(CIRCUIT_TRACKS_DRIVER, knows())!);
    const node = (id: string) => g.nodes.find((n) => n.id === id);
    expect(g.nodes.filter((n) => n.kind === 'source').map((n) => n.title)).toEqual(['Its sequencer', 'MIDI in']);
    expect(node('arrange')!.rows!.map((r) => [r.label, r.note])).toEqual([
      ['Synth 1', 'ch 1'],
      ['Synth 2', 'ch 2'],
      ['MIDI 1', 'ch 3'],
      ['MIDI 2', 'ch 4'],
      ['Drums', 'ch 10'],
    ]);
    expect(g.wires.filter((w) => w.to === 'arrange').map((w) => w.from)).toEqual(['source-0', 'source-1']);
    expect(node('mix')!.rows!.map((r) => r.note)).toEqual(['level not read', 'level not read', 'level not told', 'level not told', '4 levels not read']);
    expect(node('main-0')!.title).toBe('Master filter');
    // its reverb and delay sent to from the mixer, on no part's way, and nothing said of where they come back
    expect(g.wires.filter((w) => w.to.startsWith('send-')).map((w) => w.from)).toEqual(['mix', 'mix']);
    expect(g.wires.some((w) => w.from.startsWith('send-'))).toBe(false);
    expect(node('out')!.title).toBe('Outputs L/Mono and R, Headphones');
    // nothing laid over anything else in a column
    for (const a of g.nodes) for (const b of g.nodes) if (a !== b && a.x === b.x && a.y <= b.y) expect(b.y - a.y, `${a.id} over ${b.id}`).toBeGreaterThanOrEqual(58);
  });

  it('sets the levels its mix sets, by the same controls (decision 142)', () => {
    const levels = CIRCUIT_TRACKS_DRIVER.stage!.parts.flatMap((p) => p.strips);
    const mix = CIRCUIT_TRACKS_DRIVER.mix!;
    expect(levels.map((s) => s.label)).toEqual(mix.tracks.map((t) => t.label));
    for (const [i, t] of mix.tracks.entries())
      for (const what of ['level', 'pan'] as const) {
        const address = CIRCUIT_TRACKS_DRIVER.parameters!.find((p) => p.id === levels[i]![what])?.address;
        const control = t[what] && controlOf(CIRCUIT_TRACKS_DRIVER, t[what]);
        expect(address?.kind === 'cc' ? address.number : undefined, `${t.label} ${what}`).toBe(control?.number);
      }
    expect(CIRCUIT_TRACKS_DRIVER.stage!.to).toEqual(mix.to);
  });

  it('shows a level and a patch once known, and the channel its page sets', () => {
    const values: Record<string, number> = { 'project.mix.Synth 1 level': 127, 'synth1.patch': 4 };
    const s = deviceStageOf(CIRCUIT_TRACKS_DRIVER, knows({ value: (id) => values[id], channels: { synth1: 7 } }))!;
    expect(s.parts[0]).toMatchObject({ from: { note: 'ch 7' }, strip: { level: 1, plain: true }, voices: [{ title: 'Synth 1', sub: 'patch 5' }] });
  });

  it('says how much each part sends its reverb and its delay, the drums each their own, and what isn’t known', () => {
    const values: Record<string, number> = { 'project.reverb.Synth 1 send': 127, 'project.reverb.Drum 1 send': 0, 'project.reverb.Drum 3 send': 127, 'drums.drum2.level': 127 };
    const s = deviceStageOf(CIRCUIT_TRACKS_DRIVER, knows({ value: (id) => values[id] }))!;
    const said = (rows: readonly { readonly label: string; readonly level?: number; readonly note?: string }[]) => rows.map((r) => [r.label, r.level ?? r.note]);
    expect(said(s.sends![0]!.rows!)).toEqual([
      ['Synth 1', 1],
      ['Synth 2', 'not read'],
      ['MIDI 1', 'not told'],
      ['MIDI 2', 'not told'],
      ['Drums', '0 · – · 100 · –'],
    ]);
    expect(said(s.sends![1]!.rows!).map((r) => r[1])).toEqual(['not read', 'not read', 'not told', 'not told', 'not read']);
    expect(s.parts[4]!.strip!.note).toBe('– · 100 · – · –');
    // each effect as high as its rows, none over another
    const [a, b] = stageGraphOf(s).nodes.filter((n) => n.id.startsWith('send-'));
    expect(b!.y - a!.y).toBeGreaterThanOrEqual(nodeHigh(a!));
  });

  it('finds what a MIDI track plays by the setup: the device back on its input, the one its notes reach, or nothing', () => {
    const audio = wire({
      from: 'devices/nts',
      to: CT,
      signal: 'audio',
      in: 'inputs.audio.in',
      channels: { out: [1], in: [1], how: 'each', words: '' } as unknown as Wire['channels'],
    });
    const midi = wire({ from: CT, to: 'devices/nts', signal: 'midi', out: 'midi-out.midi.out' });
    expect(voices(CIRCUIT_TRACKS_DRIVER, knows({ wires: [audio, midi] }))).toMatchObject({
      'MIDI 1': { title: 'NTS', page: 'devices/nts', sub: 'MIDI Out, back on input 1' },
      'MIDI 2': { title: 'NTS', sub: 'MIDI Out, none on input 2' },
    });
    expect(voices(CIRCUIT_TRACKS_DRIVER, knows({ wires: [audio] }))['MIDI 1']!.sub).toBe('on input 1');
    expect(voices(CIRCUIT_TRACKS_DRIVER, knows())['MIDI 1']).toMatchObject({ title: 'Nothing patched' });
  });

  it('draws the controllers a setup plays into it, each on its channel’s part (decision 202)', () => {
    const s = deviceStageOf(
      CIRCUIT_TRACKS_DRIVER,
      knows({
        controllers: [
          { from: 'devices/protocell', channel: 2 },
          { from: 'computer', channel: 10 },
        ],
      }),
    )!;
    expect(s.parts.map((p) => p.inputs!.map((x) => x.title))).toEqual([[], ['PROTOCELL'], [], [], ['This computer’s keys']]);
    expect(
      stageGraphOf(s)
        .wires.filter((w) => w.from === 'input-devices/protocell')
        .map((w) => w.part),
    ).toEqual([s.parts[1]!.id]);
  });

  it('draws protocell’s channels that have an instrument of their own, as it ships and as read', () => {
    const shipped = deviceStageOf(PROTOCELL, knows())!;
    expect(shipped.parts.map((p) => [p.label, p.voices[0]!.title, p.voices[0]!.sub])).toEqual([
      ['Channel 1', 'ensemble_keys', 'as it ships'],
      ['Channel 10', 'ensemble_kit', 'as it ships'],
    ]);
    expect(shipped.sources!.map((s) => s.title)).toEqual(['USB MIDI', 'Pins 7 to 13']);
    expect(shipped.output).toBe('Speaker');
    // channel 2 given slot 13, channel 10 made to play channel 1's
    const values: Record<string, number> = {
      'cells.instrument': Math.round((5 / 127) * 16383),
      'ch2.program': Math.round((13 / 128) * 16383),
      'ch10.program': 16383,
      'ch1.level': 16383,
      'ch2.level': 8191.5,
    };
    const read = deviceStageOf(PROTOCELL, knows({ value: (id) => values[id] }))!;
    expect(read.parts.map((p) => [p.label, p.voices[0]!.title, p.strip!.level])).toEqual([
      ['Channel 1', 'clarinet', 1],
      ['Channel 2', 'slot 13', 0.5],
    ]);
    expect(shipped.parts.map((p) => p.strip!.note)).toEqual(['level not read', 'level not read']);
  });

  it('keeps the split where one part is left, its sources each into it', () => {
    const one = deviceStageOf(PROTOCELL, knows({ value: (id) => (id === 'ch10.program' ? 16383 : undefined) }))!;
    const g = stageGraphOf(one);
    expect(g.wires.filter((w) => w.to === 'arrange')).toHaveLength(2);
    expect(g.wires.some((w) => w.from === 'arrange' && w.to === 'voice-ch1-0')).toBe(true);
  });

  it('draws a pedal straight from its input through its effects to its output, no mixer between, those its patch has by name', () => {
    const d = driverOf('zoom-ms-70cdr')!;
    const nothing = stageGraphOf(deviceStageOf(d, knows())!);
    expect(graphStages(nothing).map((n) => [n.kind, n.title])).toEqual([
      ['source', 'INPUT (L/MONO, R)'],
      ...[1, 2, 3, 4, 5, 6].map((n) => ['main', `Effect ${n}`]),
      ['output', 'OUTPUT (L/MONO, R)'],
    ]);
    const g = stageGraphOf(
      deviceStageOf(
        d,
        knows({
          wires: [wire({ from: 'devices/l6max', to: CT, signal: 'audio', in: 'inputs.audio.in' })],
          effects: { effect1: { title: 'Ba PEQ' }, effect2: { title: 'Delay', sub: 'off' }, effect3: 'none', effect4: 'none', effect5: 'none', effect6: 'none' },
        }),
      )!,
    );
    expect(graphStages(g).map((n) => [n.title, n.sub])).toEqual([
      ['INPUT (L/MONO, R)', 'from L6MAX'],
      ['Ba PEQ', 'the main chain'],
      ['Delay', 'off'],
      ['OUTPUT (L/MONO, R)', 'output'],
    ]);
    const at = (id: string) => g.nodes.findIndex((n) => n.id === id);
    expect(g.wires.map((w) => [at(w.from), at(w.to), w.signal])).toEqual([
      [0, 1, 'audio'],
      [1, 2, 'audio'],
    ]);
    // (in turn, on one node about the height of its input and output)
    expect(g.nodes[1]!.steps!.map((n) => n.title)).toEqual(['Ba PEQ', 'Delay']);
    expect(g.nodes[0]!.y + nodeHigh(g.nodes[0]!) / 2).toBe(g.nodes[1]!.y + nodeHigh(g.nodes[1]!) / 2);
  });

  it('draws the EP-133’s groups told apart by note, its input beside them, one effect they share and its compressor', () => {
    const d = driverOf('ep-133')!;
    const k = knows({ value: (id) => (id === 'fx-x' ? 127 : undefined), voices: { 'ep133:A': { title: '3 pads with a sound', sub: 'project 1' } } });
    const s = deviceStageOf(d, k)!;
    expect(s.split).toEqual({ title: 'Groups', sub: 'by note · into 4' });
    expect(s.parts.map((p) => [p.label, p.from.kind === 'score' ? p.from.note : p.from.title, p.voices[0]?.title, p.strip!.note])).toEqual([
      ['Group A', 'notes 36–47', '3 pads with a sound', 'by its fader'],
      ['Group B', 'notes 48–59', 'Twelve pads', 'by its fader'],
      ['Group C', 'notes 60–71', 'Twelve pads', 'by its fader'],
      ['Group D', 'notes 72–83', 'Twelve pads', 'by its fader'],
      ['Input', 'Input', undefined, 'by knob X in main mode'],
    ]);
    const g = stageGraphOf(s);
    const node = (title: string) => g.nodes.find((n) => n.title === title)!;
    const face = (title: string) =>
      deviceFaceOf(
        d,
        node(title),
        k,
        s.parts.map((p) => p.id),
      );
    expect(face('FX').groups.map((x) => x.params.map((p) => [p.name, p.value]))).toEqual([
      [
        ['fx-x', 127],
        ['fx-y', 64],
      ],
    ]);
    expect(face('Master compressor').says).toMatch(/SHIFT and FX/);
    expect(face('Twelve pads')).toEqual({ groups: [], says: expect.stringMatching(/in sound edit/) });
    expect(face('Groups').says).toMatch(/the group its number is in/);
    expect(g.nodes.at(-1)!.title).toBe('Output');
  });

  it('draws the NTS-1’s voice and its audio in into its effects in turn, each saying the type it is on', () => {
    const d = driverOf('nts-1-mk2')!;
    const types: Record<string, number> = { 'osc.type': 18, 'delay.type': 45 };
    const k = knows({ value: (id) => types[id] });
    const s = deviceStageOf(d, k)!;
    expect(s.parts.map((p) => [p.label, p.voices[0]?.sub, p.strip!.note])).toEqual([
      ['Voice', 'oscillator SAW', 'all of it'],
      ['Audio In', undefined, 'by Input Gain'],
    ]);
    const g = stageGraphOf(s);
    expect(g.nodes.find((n) => n.kind === 'mix')!.title).toBe('Input route');
    // (its two sources of notes and its audio in, none on another)
    const sources = g.nodes.filter((n) => n.kind === 'source').sort((a, b) => a.y - b.y);
    expect(sources.map((n) => n.title)).toEqual(['Its keys', 'MIDI in', 'Audio In']);
    sources.slice(1).forEach((n, i) => expect(n.y).toBeGreaterThan(sources[i]!.y + nodeHigh(sources[i]!)));
    expect(g.nodes.find((n) => n.id === 'chain-main')!.steps!.map((n) => [n.title, n.sub])).toEqual([
      ['Mod FX', 'not read'],
      ['Delay', 'TAPE'],
      ['Reverb', 'not read'],
      ['Master volume', 'level'],
    ]);
    const face = (id: string) =>
      deviceFaceOf(
        d,
        graphStages(g).find((n) => n.id === id)!,
        k,
        ['voice', 'input'],
      );
    expect(face('main-1').groups.flatMap((x) => x.params.map((p) => p.name))).toEqual(['delay.type', 'delay.a', 'delay.b', 'delay.mix']);
    expect(face('mix').says).toMatch(/before Mod as it ships/);
    // (its voice sets what is the voice's: nothing of its effects or its volume)
    const voice = face('voice-voice-0').groups.flatMap((x) => x.params.map((p) => p.name));
    expect(voice).toContain('filter.cutoff');
    expect(voice.filter((n) => /^(mod|delay|reverb|master)/.test(n))).toEqual([]);
    expect(d.through?.map((t) => [t.from, t.to])).toEqual([['audio-in.audio.in', 'audio-out.audio.out']]);
  });

  it('draws the L6max’s channels into its mixer, its AUX and SUB MIX leaving by their jacks, its EFX back into the master', () => {
    const d = driverOf('zoom-livetrak-l6max')!;
    const held: Record<string, number> = { 'level-1': 127, 'mute-2': 127, 'efx-1': 127, 'efx-type': 85, 'usb-1-2': 127 };
    const k = knows({
      value: (id) => held[id],
      wires: [wire({ from: 'devices/nts', to: CT, signal: 'audio', in: 'input-1.audio.in' }), wire({ from: 'devices/pc', to: CT, signal: 'audio', in: 'usb.audio.in' })],
    });
    const s = deviceStageOf(d, k)!;
    expect(s.parts.map((p) => (p.from.kind === 'audio' ? [p.from.title, p.from.sub] : [])).filter((_, i) => i === 0 || i > 5)).toEqual([
      ['INPUT 1', 'from NTS'],
      ['USB 1/2', 'from PC'],
      ['INPUT 8 (L/R)', 'nothing patched'],
    ]);
    expect(s.parts.slice(0, 3).map((p) => p.strip)).toEqual([
      { plain: true, level: 1 },
      { plain: true, note: 'muted' },
      { plain: true, note: 'level not read' },
    ]);
    const g = stageGraphOf(s);
    const sends = g.nodes.filter((n) => n.id.startsWith('send-'));
    expect(sends.map((n) => [n.title, n.sub])).toEqual([
      ['AUX 1', 'out · AUX SEND 1'],
      ['AUX 2', 'out · AUX SEND 2'],
      ['SUB MIX', 'out · SUB OUT'],
      ['EFX', 'Delay'],
    ]);
    expect(g.nodes.find((n) => n.id === 'mix')!.rows![0]!.sends).toEqual(['not read', 'not read', 'not read', 1]);
    // (only its EFX comes back, before its compressor)
    expect(g.wires.filter((w) => w.from.startsWith('send-')).map((w) => [w.from, w.to])).toEqual([['send-3', 'main-0']]);
    expect(g.nodes.at(-1)!.title).toBe('MASTER L/R, MONITOR');
    const names = (id: string) =>
      deviceFaceOf(
        d,
        g.nodes.find((n) => n.id === id)!,
        k,
        s.parts.map((p) => p.id),
      ).groups.flatMap((x) => x.params.map((p) => p.name));
    expect(names('from-ch-7')).toEqual(['eq-hi-7', 'eq-mid-freq-7', 'eq-mid-7', 'eq-lo-7', 'usb-1-2']);
    expect(names('from-ch-5')).toContain('mono-5');
    expect(names('mix').slice(0, 3)).toEqual(['level-1', 'pan-1', 'mute-1']);
    expect(names('send-0')).toEqual(Array.from({ length: 8 }, (_, i) => `aux-1-${i + 1}`));
    expect(names('main-0')).toEqual(['compressor']);
  });

  it('draws the L6’s six channels, telling no value and not where its effect comes back', () => {
    const d = driverOf('zoom-livetrak-l6')!;
    const g = stageGraphOf(deviceStageOf(d, knows())!);
    expect(g.nodes.find((n) => n.kind === 'mix')!.rows!.map((r) => [r.label, r.note])).toEqual(Array.from({ length: 6 }, (_, i) => [`CH ${i + 1}`, 'by its LEVEL']));
    expect(g.wires.filter((w) => w.from.startsWith('send-'))).toEqual([]);
    expect([d.mix, d.effects]).toEqual([undefined, undefined]);
    // every channel to every bus, by its stage alone
    expect(d.through?.filter((t) => t.from.startsWith('input-') && t.to !== 'usb.audio.out')).toHaveLength(6 * 4);
  });
});
