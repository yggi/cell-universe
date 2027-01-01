// The drivers' models (decision 112): each run against its own driver's reads and sends, its ports found as its driver
// finds them, its state what the app's state says after the same messages. Models of documents, not of hardware.
import { describe, expect, it } from 'vitest';
import { patchOf } from '../engines/circuit';
import { currentPatches, FOLLOWED, loadCurrentPatch, readNotice, renamedPatch, initialPatch, CIRCUIT_TRACKS_DRIVER } from './circuit-tracks/index';
import { DRIVERS, discover, discoverAudio, driverByIdentity, EP_133_DRIVER } from './index';
import { L6MAX_MIX, LIVETRAK_L6MAX_DRIVER, recallMessage } from './livetrak/index';
import { audioPortsOf, modelLink, modelOf, portsOf, spokenPort, type DeviceModel } from './model';
import { follow, UNKNOWN_STATE } from './state';
import { channelsFor } from './driver';

const AT = '2026-12-08T00:00:00.000Z';
const ct = (options?: Record<string, unknown>) => modelOf(CIRCUIT_TRACKS_DRIVER, options)!;
const l6 = (options?: Record<string, unknown>) => modelOf(LIVETRAK_L6MAX_DRIVER, options)!;
const nameOf = (bytes: Uint8Array) => {
  const p = patchOf(bytes.slice(9, 349));
  return 'problem' in p ? p.problem : p.name.trim();
};

describe('every model', () => {
  const models = DRIVERS.flatMap((d) => (d.model ? [[d.id, modelOf(d)!] as const] : []));

  it('is the Circuit Tracks’, the EP-133’s, the L6max’s and L6’s, ChromaField’s, ChipCell’s, SoundPal’s, Companion’s, fifth’s, protocell’s, the NTS-1’s, the MS-70CDR’s and the soundcard’s so far', () => {
    expect(models.map(([id]) => id)).toEqual([
      'circuit-tracks',
      'ep-133',
      'zoom-livetrak-l6max',
      'zoom-livetrak-l6',
      'microcell-chromafield',
      'microcell-chipcell',
      'microcell-soundpal',
      'microcell-companion',
      'microcell-fifth',
      'microcell-protocell',
      'nts-1-mk2',
      'zoom-ms-70cdr',
      'soundcard',
    ]);
  });

  // a driver whose ports' names are known finds its model by them; one known by its identity alone is the generic driver's until read
  const midi = models.filter(([id, m]) => m.ports.length && DRIVERS.find((d) => d.id === id)!.ports.length);
  it.each(midi)('%s is found by its driver from its ports alone, its siblings its own', (id, model) => {
    const found = discover(portsOf(model));
    expect(found.map((f) => f.driver.id)).toEqual([id]);
    expect(found[0]!.output?.name).toBe(spokenPort(model)!.name);
    expect((found[0]!.others ?? []).map((o) => o.output?.name).sort()).toEqual(
      model.ports
        .filter((p) => !p.spoken)
        .map((p) => p.name)
        .sort(),
    );
  });

  it.each(models.filter(([id]) => !DRIVERS.find((d) => d.id === id)!.ports.length && DRIVERS.find((d) => d.id === id)!.identity))(
    '%s is found as a MIDI device, and is its driver’s by the identity the generic driver reads (decision 126)',
    async (id, model) => {
      const found = discover(portsOf(model));
      expect(found.map((f) => f.driver.id)).toEqual(['midi-device']);
      const state = await found[0]!.driver.read!(modelLink(model));
      expect(state.identity && driverByIdentity(state.identity)?.id).toBe(id);
    },
  );

  it.each(models.filter(([, m]) => m.audio.length))('%s is found as an audio interface by its driver from its label alone', (id, model) => {
    const found = discoverAudio(audioPortsOf(model), DRIVERS);
    expect(found.map((f) => [f.driver.id, !!f.input, !!f.output])).toEqual([[id, true, true]]);
  });

  it.each(models)('%s names a source for every behaviour, and what it leaves out', (_, model) => {
    expect(model.behaviours.length).toBeGreaterThan(0);
    for (const b of model.behaviours) expect(b.seen).not.toBe('');
    expect(model.unmodelled.length).toBeGreaterThan(0);
  });

  const followed = models.filter(([id]) => DRIVERS.find((d) => d.id === id)!.parameters?.some((p) => p.address.kind === 'cc'));
  it.each(followed)('%s holds the state the app follows from the same messages', (_, model: DeviceModel) => {
    const driver = DRIVERS.find((d) => d.id === model.driver)!;
    const sent = (driver.parameters ?? []).filter((p) => p.address.kind === 'cc').slice(0, 12);
    const link = modelLink(model, () => AT);
    let app = UNKNOWN_STATE;
    for (const [i, p] of sent.entries()) {
      const a = p.address as { part: string; number: number };
      const bytes = [0xb0 | (model.channels[a.part]! - 1), a.number, (i * 11) % 128];
      link.send(Uint8Array.from(bytes));
      app = follow(app, driver.parameters!, bytes, channelsFor(driver), 'sent', AT);
    }
    expect(sent.length).toBeGreaterThan(0);
    expect(model.state.values).toEqual(app.values);
  });
});

describe('the Circuit Tracks’ model', () => {
  it('answers its driver’s reads with each synth’s patch, and takes a load the driver checks', async () => {
    const model = ct({ patchNames: ['Wobble Bass', 'Glass Pad'] });
    const link = modelLink(model);
    const { replies, problems } = await currentPatches(link);
    expect(problems).toEqual([]);
    expect(replies.map((r) => nameOf(r!))).toEqual(['Wobble Bass', 'Glass Pad']);
    expect(await loadCurrentPatch(link, 1, renamedPatch(initialPatch(), 'Sent'))).toEqual({ ok: true });
    expect(nameOf((await currentPatches(link)).replies[1]!)).toBe('Sent');
  });

  it('moves a synth’s patch as its CCs turn, on that synth’s channel alone', async () => {
    const [key, field] = [...FOLLOWED].find(([k]) => k.startsWith('cc:'))!;
    const cc = Number(key.slice(3));
    const model = ct();
    const link = modelLink(model);
    const value = field.lo === field.default ? field.hi : field.lo;
    link.send(Uint8Array.from([0xb1, cc, value]));
    const [one, two] = (await currentPatches(link)).replies;
    expect(one![9 + field.at]).toBe(field.default);
    expect(two![9 + field.at]).toBe(value);
  });

  it('says a track chosen on its face, as its driver reads it', () => {
    const [said] = ct().operate({ kind: 'track', track: 'drum2' }, AT);
    expect(readNotice(said!.bytes)).toEqual({ kind: 'track', track: 'drum2' });
  });

  it('sounds on its outputs while a synth’s note or a drum’s key is held, not another key', () => {
    const model = ct();
    const link = modelLink(model);
    link.send(Uint8Array.from([0x91, 60, 100]));
    expect(model.sounding()).toEqual(['outputs', 'headphones']);
    expect(model.pitches()).toEqual([60]);
    link.send(Uint8Array.from([0x91, 60, 0]));
    expect(model.sounding()).toEqual([]);
    link.send(Uint8Array.from([0x99, 61, 100]));
    expect(model.sounding()).toEqual([]);
    link.send(Uint8Array.from([0x99, 62, 100]));
    expect(model.sounding()).toEqual(['outputs', 'headphones']);
  });

  it('says its voices: each synth the Circuit engine with the patch it holds now, its keys held; the drums no engine (decision 155)', async () => {
    const model = ct({ patchNames: ['Wobble Bass', 'Glass Pad'] });
    const link = modelLink(model);
    const name = (patch?: Uint8Array) => (patch ? nameOf(Uint8Array.from([...new Array(9).fill(0), ...patch])) : undefined);
    expect(model.voices().map((v) => [v.part, v.channel, v.engine, name(v.patch), v.keys])).toEqual([
      ['synth1', 1, 'circuit', 'Wobble Bass', []],
      ['synth2', 2, 'circuit', 'Glass Pad', []],
      ['drums', 10, undefined, undefined, []],
    ]);
    link.send(Uint8Array.from([0x91, 64, 100]));
    link.send(Uint8Array.from([0x91, 60, 100]));
    link.send(Uint8Array.from([0x99, 61, 100]));
    link.send(Uint8Array.from([0x99, 62, 100]));
    expect(model.voices().map((v) => v.keys)).toEqual([[], [64, 60], [62]]);
    expect(model.voices()[1]!.jacks).toEqual(['outputs', 'headphones']);
    // a load and a knob reach the patch a voice says, and what it says is a copy
    await loadCurrentPatch(link, 1, renamedPatch(initialPatch(), 'Sent'));
    expect(name(model.voices()[1]!.patch)).toBe('Sent');
    model.voices()[1]!.patch![0] = 0;
    expect(name(model.voices()[1]!.patch)).toBe('Sent');
  });

  it('says no voice where nothing sounds, and no engine where its driver names none', () => {
    expect(l6().voices()).toEqual([]);
    const ep = modelOf(EP_133_DRIVER)!.voices();
    expect(ep.length).toBeGreaterThan(0);
    expect(ep.every((v) => v.engine === undefined && v.patch === undefined)).toBe(true);
  });
});

describe('the EP-133’s model', () => {
  const ep = () => modelOf(EP_133_DRIVER, { sounds: [{ node: 1, name: 'kick', pcm: [0, 0, 1, 0] }] })!;

  it('answers its driver’s probe, the identity inquiry, as a unit was recorded answering', async () => {
    expect(await EP_133_DRIVER.probe!(modelLink(ep()))).toBe(true);
  });

  it('sounds on its output and over USB while one of its 48 keys is held on its basic channel', () => {
    const model = ep();
    model.receive([0x90, 36, 100], 'main', AT);
    expect(model.sounding()).toEqual(['output', 'usb']);
    model.receive([0x80, 36, 0], 'main', AT);
    model.receive([0x91, 36, 100], 'main', AT);
    model.receive([0x90, 84, 100], 'main', AT);
    expect(model.sounding()).toEqual([]);
  });
});

describe('the L6max’s model', () => {
  it('sends a control moved by hand on its control port and channel, and holds it', () => {
    const model = l6();
    expect(model.operate({ kind: 'set', parameter: 'level-1', value: 100 }, AT)).toEqual([{ port: 'control', bytes: [0xb0, 81, 100] }]);
    expect(model.state.values['level-1']).toEqual({ value: 100, how: 'said', at: AT });
    model.operate({ kind: 'channel', part: 'mixer', channel: 3 }, AT);
    expect(model.operate({ kind: 'set', parameter: 'mute-4', value: 127 }, AT)).toEqual([{ port: 'control', bytes: [0xb2, 102, 127] }]);
  });

  it('takes a preset as the app sends it, and forgets it all on a scene’s recall', () => {
    const model = l6();
    const link = modelLink(model, () => AT);
    for (const m of L6MAX_MIX.setMessages({ 'level-1': 100, 'eq-hi-2': 90 }, 1)) link.send(Uint8Array.from(m));
    expect(Object.fromEntries(Object.entries(model.state.values).map(([k, v]) => [k, v.value]))).toEqual({ 'level-1': 100, 'eq-hi-2': 90 });
    link.send(Uint8Array.from(recallMessage(1, 1)));
    expect(Object.keys(model.state.values)).toEqual(['scene']);
  });

  it('takes nothing on another channel, nor on the ports its driver never speaks to', () => {
    const model = l6();
    model.receive([0xb2, 81, 10], 'control', AT);
    model.receive([0xb0, 81, 10], 'io', AT);
    expect(model.state.values).toEqual({});
  });
});
