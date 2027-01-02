import { describe, expect, it } from 'vitest';
import { PanelRuntime } from '@yggi/webmidi/panels';
import {
  toolsOf,
  channelsFor,
  claimed,
  discover,
  driverOf,
  driverRoles,
  faceProblems,
  forgetDriver,
  isLearned,
  isPlayed,
  learnDriver,
  messagesFor,
  modelLink,
  modelOf,
  playsBy,
  portsOf,
  readIdentity,
  voicesOf,
} from '../index';
import { follow, INQUIRY, MIDI_PROGRAM, programMessages, programsOf, UNKNOWN_STATE, type DeviceParameter } from '../sdk';
import {
  CHIPCELL_DRIVER,
  CHIPCELL_MANIFEST,
  CHIPCELL_MANIFEST_TEXT,
  CHROMAFIELD_DRIVER,
  CHROMAFIELD_MANIFEST,
  CHROMAFIELD_MANIFEST_TEXT,
  CMD,
  COMPANION_DRIVER,
  COMPANION_MANIFEST,
  COMPANION_MANIFEST_TEXT,
  FIFTH_DRIVER,
  FIFTH_MANIFEST,
  FIFTH_MANIFEST_TEXT,
  fnv1a,
  MANIFESTS,
  manifestOfDriver,
  manifestOnPages,
  manifestFace,
  readFifth,
  readMicrocellSet,
  microcellSetMessages,
  microcellSetSummary,
  decodeRoute,
  manifestTextAs,
  encodeRoute,
  readChipcell,
  readChromafield,
  readCompanion,
  readFrame,
  readDump,
  readValues,
  microcellManifestOf,
  programControls,
  programPanel,
  readManifestText,
  readRoutes,
  readSoundpal,
  request,
  routeLine,
  SOUNDPAL_DRIVER,
  SOUNDPAL_MANIFEST,
  SOUNDPAL_MANIFEST_TEXT,
  toWire,
} from './index';

const field = (options?: Record<string, unknown>) => modelLink(modelOf(CHROMAFIELD_DRIVER, options)!);
const param = (id: string): DeviceParameter => CHROMAFIELD_DRIVER.parameters!.find((p) => p.id === id)!;

describe('ChromaField (decision 157)', () => {
  it('keeps the manifest its firmware writes, by the hash the firmware gives it', () => {
    // FNV-1a as the firmware computes it, kept beside the text (manifests.json: microcell's CI's own, or computed natively)
    expect(fnv1a(CHROMAFIELD_MANIFEST_TEXT)).toBe(parseInt(MANIFESTS.chromafield.hash, 16));
    expect(CHROMAFIELD_MANIFEST.engines.map((e) => [e.id, e.bank, e.factory.length])).toEqual([
      ['chroma_melody', 1, 8],
      ['chroma_rhythm', 2, 8],
    ]);
    expect(CHROMAFIELD_MANIFEST.controls).toHaveLength(63);
  });

  it('declares a parameter for each control, the snapshot and each engine’s preset, none listed by hand', () => {
    const ids = CHROMAFIELD_DRIVER.parameters!.map((p) => p.id);
    expect(ids.slice(0, 3)).toEqual(['snapshot', 'chroma_melody.preset', 'chroma_rhythm.preset']);
    expect(ids).toHaveLength(3 + 63);
    expect(param('chroma_melody.decay').address).toEqual({ kind: 'nrpn', part: 'chroma_melody', msb: 2, lsb: 0x22, fine: true });
    expect(param('hw.led_pin').address.kind).toBe('menu');
    expect(param('midi.management_channel').aspect).toBe('reach');
    expect(CHROMAFIELD_DRIVER.engines).toEqual(['chroma_melody', 'chroma_rhythm']);
  });

  it('sets a control by a 14-bit NRPN on its part’s channel, and follows it back', () => {
    const decay = CHROMAFIELD_MANIFEST.controls.find((c) => c.id === 'chroma_melody.decay')!;
    const to = toWire(decay, 0.9);
    const channels = channelsFor(CHROMAFIELD_DRIVER);
    expect(channels).toMatchObject({ device: 1, chroma_melody: 2, chroma_rhythm: 3 });
    const sent = messagesFor([{ parameter: param('chroma_melody.decay'), to }], channels);
    expect(sent).toEqual([
      [0xb1, 99, 2],
      [0xb1, 98, 0x22],
      [0xb1, 6, to >> 7],
      [0xb1, 38, to & 0x7f],
    ]);
    const state = sent.reduce((s, m) => follow(s, CHROMAFIELD_DRIVER.parameters!, m, channels, 'sent', 't'), UNKNOWN_STATE);
    expect(state.values['chroma_melody.decay']?.value).toBe(to);
  });

  it('recalls a preset by its engine’s bank and a program change, and a snapshot on bank 0', () => {
    const channels = channelsFor(CHROMAFIELD_DRIVER);
    expect(messagesFor([{ parameter: param('chroma_rhythm.preset'), to: 6 }], channels)).toEqual([
      [0xb2, 0, 2],
      [0xc2, 6],
    ]);
    expect(messagesFor([{ parameter: param('snapshot'), to: 3 }], channels)).toEqual([
      [0xb0, 0, 0],
      [0xc0, 3],
    ]);
  });

  it('reads who it is, its firmware and management channel, and says when its manifest differs', async () => {
    const state = await readChromafield(field({ management: 16 }));
    expect(state.problems).toEqual([]);
    expect(state.firmware).toBe(`microcell-chromafield@${CHROMAFIELD_MANIFEST.version}`);
    expect(state.facts.find((f) => f.label === 'Management channel')?.value).toBe('channel 16');
    const other = await readChromafield(field({ manifest: '{"protocol":1}' }));
    expect(other.problems).toHaveLength(1);
    expect(other.problems[0]).toMatch(/not the one this driver knows/);
  });

  it('reads its manifest back over SysEx, chunk by chunk', async () => {
    expect(await readManifestText(field())).toBe(CHROMAFIELD_MANIFEST_TEXT);
  });

  it('answers the inquiry as microcell’s model 1, and is found by its configuration port', async () => {
    const reply = await field().request(INQUIRY, () => true, 100);
    expect(readIdentity(reply!)).toMatchObject({ manufacturer: [0x7d], family: 1, model: 1 });
    const found = discover(portsOf(modelOf(CHROMAFIELD_DRIVER)!));
    expect(found.map((f) => f.driver.id)).toEqual(['microcell-chromafield']);
    expect(claimed(found[0]!, []).driver.id).toBe('microcell-chromafield');
    expect(driverRoles(CHROMAFIELD_DRIVER).map((r) => r.role)).not.toContain('instrument');
  });

  it('is found where both its cables are named by the product alone, its configuration port the second', () => {
    const port = (id: string) => ({ id, name: 'ChromaField', manufacturer: 'ChromaField' });
    const found = discover({ inputs: [port('i0'), port('i1'), { id: 'x', name: 'Circuit Tracks', manufacturer: 'Focusrite' }], outputs: [port('o0'), port('o1')] });
    const field = found.find((f) => f.driver.id === 'microcell-chromafield');
    expect([field?.input?.id, field?.output?.id]).toEqual(['i1', 'o1']);
    expect(field?.others?.map((o) => [o.role, o.input?.id, o.output?.id])).toEqual([['music', 'i0', 'o0']]);
    const windows = discover({
      inputs: [
        { id: 'a', name: 'ChromaField', manufacturer: '' },
        { id: 'b', name: 'MIDIIN2 (ChromaField)', manufacturer: '' },
      ],
      outputs: [
        { id: 'c', name: 'ChromaField', manufacturer: '' },
        { id: 'd', name: 'MIDIOUT2 (ChromaField)', manufacturer: '' },
      ],
    });
    expect(windows.filter((f) => f.driver.id === 'microcell-chromafield').map((f) => [f.input?.id, f.output?.id])).toEqual([['b', 'd']]);
  });

  it('sends nothing but the inquiry and its hello on Read', async () => {
    const link = field();
    const sent: number[][] = [];
    await readChromafield({ ...link, request: (b, fits, ms) => (sent.push([...b]), link.request(b, fits, ms)) });
    expect(sent).toEqual([[...INQUIRY], [...request(CMD.hello)]]);
  });
});

describe('ChipCell (decision 157)', () => {
  const chip = (options?: Record<string, unknown>) => modelLink(modelOf(CHIPCELL_DRIVER, options)!);
  const chipParam = (id: string): DeviceParameter => CHIPCELL_DRIVER.parameters!.find((p) => p.id === id)!;

  it('keeps the manifest its firmware writes, by the hash the firmware gives it', () => {
    // FNV-1a as the firmware computes it, kept beside the text (manifests.json: microcell's CI's own, or computed natively)
    expect(fnv1a(CHIPCELL_MANIFEST_TEXT)).toBe(parseInt(MANIFESTS.chipcell.hash, 16));
    expect(CHIPCELL_MANIFEST.engines.map((e) => [e.id, e.bank, e.factory.length])).toEqual([
      ['chip_melody', 1, 12],
      ['chip_rhythm', 2, 6],
    ]);
    expect(CHIPCELL_MANIFEST.controls).toHaveLength(59);
  });

  it('builds its parameters from its manifest as ChromaField’s are', () => {
    const ids = CHIPCELL_DRIVER.parameters!.map((p) => p.id);
    expect(ids.slice(0, 3)).toEqual(['snapshot', 'chip_melody.preset', 'chip_rhythm.preset']);
    expect(ids).toHaveLength(3 + 59);
    expect(chipParam('chip_melody.wave').address).toEqual({ kind: 'nrpn', part: 'chip_melody', msb: 2, lsb: 0x11, fine: true });
    expect(chipParam('hw.audio_pin_a').address.kind).toBe('menu');
    expect(CHIPCELL_DRIVER.engines).toEqual(['chip_melody', 'chip_rhythm']);
    expect(channelsFor(CHIPCELL_DRIVER)).toMatchObject({ device: 1, chip_melody: 2, chip_rhythm: 3 });
  });

  it('reads who it is, and answers the inquiry as microcell’s model 2, found by its own configuration port', async () => {
    const state = await readChipcell(chip());
    expect(state.problems).toEqual([]);
    expect(state.firmware).toBe(`microcell-chipcell@${CHIPCELL_MANIFEST.version}`);
    const reply = await chip().request(INQUIRY, () => true, 100);
    expect(readIdentity(reply!)).toMatchObject({ manufacturer: [0x7d], family: 1, model: 2 });
    const found = discover(portsOf(modelOf(CHIPCELL_DRIVER)!));
    expect(found.map((f) => f.driver.id)).toEqual(['microcell-chipcell']);
    expect(await readManifestText(chip())).toBe(CHIPCELL_MANIFEST_TEXT);
  });

  it('knows its controls in a build of another version, whose manifest says that version', async () => {
    // a main build of the same table: its version is in the text, so it hashes differently
    const next = manifestTextAs(CHIPCELL_MANIFEST_TEXT, '0.0.0-next.24');
    expect(fnv1a(next)).not.toBe(fnv1a(CHIPCELL_MANIFEST_TEXT));
    const state = await readChipcell(chip({ manifest: next, version: '0.0.0-next.24' }));
    expect(state.problems).toEqual([]);
    expect(state.firmware).toBe('microcell-chipcell@0.0.0-next.24');
    const other = await readChipcell(chip({ manifest: manifestTextAs(CHROMAFIELD_MANIFEST_TEXT, '0.0.0-next.24'), version: '0.0.0-next.24' }));
    expect(other.problems[0]).toMatch(/not the one this driver knows/);
  });

  it('loads an engine’s preset after its bank, so a unit doesn’t recall the snapshot of that number', () => {
    const select = programsOf(CHIPCELL_DRIVER.parameters!, channelsFor(CHIPCELL_DRIVER)).find((s) => s.id === 'chip_melody.preset')!;
    expect(programMessages(select, 4)).toEqual([
      [0xb1, 0, 1],
      [0xc1, 4],
    ]);
    const generic = programsOf([MIDI_PROGRAM], { midi: 3 })[0]!;
    expect(programMessages(generic, 7)).toEqual([[0xc2, 7]]);
  });
});

describe('SoundPal (decision 159)', () => {
  const pal = (options?: Record<string, unknown>) => modelLink(modelOf(SOUNDPAL_DRIVER, options)!);
  const m = SOUNDPAL_MANIFEST;

  it('keeps the manifest its firmware writes, its inputs and default routes with it', () => {
    // FNV-1a as the firmware computes it, kept beside the text (manifests.json: microcell's CI's own, or computed natively)
    expect(fnv1a(SOUNDPAL_MANIFEST_TEXT)).toBe(parseInt(MANIFESTS.soundpal.hash, 16));
    expect(m.controls).toHaveLength(69);
    expect(m.engines.map((e) => [e.id, e.bank, e.factory.length])).toEqual([
      ['chip_melody', 1, 12],
      ['chip_rhythm', 2, 6],
    ]);
    expect(m.inputs!.map((i) => i.id)).toEqual(['pad.1', 'pad.2', 'pad.3', 'pad.4', 'pad.5', 'joy.x', 'joy.y', 'joy.click', 'enc.turn', 'enc.push']);
    expect(m.routes).toHaveLength(13);
    expect(m.routes!.map(routeLine).slice(0, 2)).toEqual(['pad.1 → note (its own) on channel 1', 'pad.1 → poly pressure on channel 1']);
    expect(m.routes!.map(routeLine).slice(-3)).toEqual(['joy.x → pitch bend on channel 1', 'joy.y → CC 1 on channel 1', 'enc.turn → CC 16 (relative) on channel 1']);
  });

  it('shares ChipCell’s chip controls, by the same NRPNs', () => {
    const chip = CHIPCELL_MANIFEST.controls.filter((c) => c.scope !== 'device');
    for (const c of chip) expect(m.controls.find((x) => x.id === c.id)).toEqual(c);
  });

  it('encodes each default route as its firmware does, and decodes it back as the manifest writes it', () => {
    // the bytes yggi/microcell route::encode gave for these routes @ 4d19826
    expect(encodeRoute(m, m.routes![0]!)).toEqual([0, 7, 0x7f, 0x7f, 1, 0x40, 0, 0x7f, 0x7f, 0, 0, 1]);
    expect(encodeRoute(m, m.routes![11]!)).toEqual([6, 3, 0, 1, 1, 0, 1, 0x7f, 0x7f, 0, 0, 1]);
    expect(encodeRoute(m, m.routes![12]!)).toEqual([8, 4, 0, 0x10, 1, 0x40, 0, 0x7f, 0x7f, 0, 0, 1]);
    for (const r of m.routes!) expect(decodeRoute(m, encodeRoute(m, r)!)).toEqual(r);
  });

  it('names a control route by its control, and refuses one to a control or input it lacks', () => {
    const r = { source: 'joy.y', target: 'control', control: 'chip_melody.cutoff', number: 0x124, lo: 0, hi: 1, curve: 'exp', amount: 0.5 } as const;
    const bytes = encodeRoute(m, r)!;
    expect(bytes.slice(2, 4)).toEqual([0x124 >> 7, 0x124 & 0x7f]);
    expect(decodeRoute(m, bytes)).toEqual({ ...r, amount: 0.5039 });
    expect(encodeRoute(m, { ...r, control: 'nope' })).toBeNull();
    expect(decodeRoute(m, [0x7f, ...bytes.slice(1)])).toBeNull();
    expect(decodeRoute(CHIPCELL_MANIFEST, bytes)).toBeNull();
  });

  it('reads who it is and its live routes, as its firmware ships them', async () => {
    const state = await readSoundpal(pal());
    expect(state.problems).toEqual([]);
    expect(state.firmware).toBe(`microcell-soundpal@${SOUNDPAL_MANIFEST.version}`);
    expect(state.facts.find((f) => f.label === 'Routes')?.value).toBe('13, as its firmware ships them');
    expect(await readRoutes(pal(), m)).toEqual(m.routes);
  });

  it('answers the inquiry as microcell’s model 3, found by its own configuration port, a synthesizer and a control', async () => {
    const reply = await pal().request(INQUIRY, () => true, 100);
    expect(readIdentity(reply!)).toMatchObject({ manufacturer: [0x7d], family: 1, model: 3 });
    const found = discover(portsOf(modelOf(SOUNDPAL_DRIVER)!));
    expect(found.map((f) => f.driver.id)).toEqual(['microcell-soundpal']);
    expect(await readManifestText(pal())).toBe(SOUNDPAL_MANIFEST_TEXT);
    expect(driverRoles(SOUNDPAL_DRIVER).map((r) => r.role)).toContain('control');
    expect(SOUNDPAL_DRIVER.engines).toEqual(['chip_melody', 'chip_rhythm']);
  });

  it('reads no routes from a device without inputs: ChipCell says nak, and its Read asks for none', async () => {
    const chip = modelLink(modelOf(CHIPCELL_DRIVER)!);
    expect(await readRoutes(chip, CHIPCELL_MANIFEST, 100)).toBeNull();
    const sent: number[][] = [];
    await readChipcell({ ...chip, request: (b, fits, ms) => (sent.push([...b]), chip.request(b, fits, ms)) });
    expect(sent).toEqual([[...INQUIRY], [...request(CMD.hello)]]);
  });
});

describe('Companion, reached over DIN (decision 170)', () => {
  const unit = (options?: Record<string, unknown>) => modelLink(modelOf(COMPANION_DRIVER, options)!);
  const m = COMPANION_MANIFEST;

  it('keeps the manifest its firmware writes: its clock, keys, gear, eight tracks and the L6max’s strips, no engines', () => {
    // FNV-1a as the firmware computes it, kept beside the text (manifests.json: microcell's CI's own, or computed natively)
    expect(fnv1a(COMPANION_MANIFEST_TEXT)).toBe(parseInt(MANIFESTS.companion.hash, 16));
    expect(m.controls).toHaveLength(285);
    expect(m.engines).toEqual([]);
    expect(m.snapshots.slots).toBe(0);
    expect(m.controls.filter((c) => c.id.startsWith('t1.')).map((c) => c.nrpn)).toEqual(Array.from({ length: 29 }, (_, i) => 0x100 + i));
  });

  it('declares a parameter for each control, on its device part, and no snapshot or preset to recall', () => {
    const params = COMPANION_DRIVER.parameters!;
    expect(params).toHaveLength(285); // no program change of MIDI 1.0's either
    expect(params.find((p) => p.id === 't3.volume')!.address).toEqual({ kind: 'nrpn', part: 'device', msb: 0x144 >> 7, lsb: 0x144 & 0x7f, fine: true });
    expect(params.some((p) => p.address.kind === 'program')).toBe(false);
    const volume = COMPANION_MANIFEST.controls.find((c) => c.id === 't3.volume')!;
    const channels = channelsFor(COMPANION_DRIVER);
    expect(channels).toEqual({ device: 1 });
    expect(messagesFor([{ parameter: params.find((p) => p.id === 't3.volume')!, to: toWire(volume, 100) }], channels)[0]).toEqual([0xb0, 99, 0x144 >> 7]);
  });

  it('is reached through an interface: no port of its own name, no music port, no updates from here, no notes played', () => {
    expect(COMPANION_DRIVER.ports).toEqual([]);
    expect(COMPANION_DRIVER.siblings ?? []).toEqual([]);
    expect(COMPANION_DRIVER.updates).toBeUndefined();
    expect(COMPANION_DRIVER.remoteControl).toBeUndefined();
    expect(COMPANION_DRIVER.firmware?.layers).not.toContain('updates');
    expect(COMPANION_DRIVER.through?.map((t) => [t.from, t.to])).toEqual([['midi-in.midi.in', 'midi-out.midi.out']]);
    expect(discover(portsOf(modelOf(COMPANION_DRIVER)!))[0]!.driver.id).toBe('midi-device');
  });

  it('reads who it is over that port, its firmware and manifest, asking nothing else', async () => {
    const reply = await unit().request(INQUIRY, () => true, 100);
    expect(readIdentity(reply!)).toMatchObject({ manufacturer: [0x7d], family: 1, model: 5 });
    const sent: number[][] = [];
    const link = unit();
    const state = await readCompanion({ ...link, request: (b, fits, ms) => (sent.push([...b]), link.request(b, fits, ms)) });
    expect(state.problems).toEqual([]);
    expect(state.firmware).toBe('microcell-companion@3.2.0');
    expect(sent).toEqual([[...INQUIRY], [...request(CMD.hello)]]);
    expect(await readManifestText(unit())).toBe(COMPANION_MANIFEST_TEXT);
    expect(microcellManifestOf(COMPANION_DRIVER.id)).toBe(m);
  });
});

describe('fifth, a brain with its face in its manifest (decision 171)', () => {
  const unit = (options?: Record<string, unknown>) => modelLink(modelOf(FIFTH_DRIVER, options)!);
  const m = FIFTH_MANIFEST;

  it('keeps the manifest its firmware writes, its face in layouts', () => {
    // FNV-1a as the firmware computes it, kept beside the text (manifests.json: microcell's CI's own, or computed natively)
    expect(fnv1a(FIFTH_MANIFEST_TEXT)).toBe(parseInt(MANIFESTS.fifth.hash, 16));
    expect(m.device).toBe('fifth');
    // (every control its text lists, however many: the bot copies a new text whenever microcell's firmware changes one)
    expect(m.controls).toHaveLength(JSON.parse(FIFTH_MANIFEST_TEXT).controls.length);
    expect(m.layouts?.face).toBeDefined();
  });

  it('reads who it is over its configuration port: model 6, its firmware, its manifest', async () => {
    const reply = await unit().request(INQUIRY, () => true, 100);
    expect(readIdentity(reply!)).toMatchObject({ manufacturer: [0x7d], family: 1, model: 6 });
    const state = await readFifth(unit());
    expect(state.problems).toEqual([]);
    expect(state.firmware).toBe(`microcell-fifth@${FIFTH_MANIFEST.version}`);
    expect(await readManifestText(unit())).toBe(FIFTH_MANIFEST_TEXT);
    expect(microcellManifestOf(FIFTH_DRIVER.id)).toBe(m);
    expect(FIFTH_DRIVER.updates).toBeUndefined();
  });

  it('learns the controls a unit runs that its driver does not keep, from the manifest it brings (decision 172)', async () => {
    const theirs = manifestTextAs(FIFTH_MANIFEST_TEXT, '0.0.0-next.77').replace('"label":"Tempo"', '"label":"BPM"');
    const own = { manifest: theirs, version: '0.0.0-next.77' };
    const state = await readFifth(unit(own));
    expect(state.problems).toEqual([]);
    expect(state.manifest).toBe(theirs);
    expect(state.facts.find((f) => f.label === 'Manifest')?.value).toContain(`its own: ${m.controls.length} controls, read from it`);
    // kept here under its hash: not asked again
    const kept = await FIFTH_DRIVER.read!(unit(own), { keptManifest: (h) => (h === fnv1a(theirs) ? theirs : undefined) });
    expect(kept.facts.find((f) => f.label === 'Manifest')?.value).toMatch(/kept in this browser/);
    // a kept text that is not the one said is not taken: read from it again
    const wrong = await FIFTH_DRIVER.read!(unit(own), { keptManifest: () => FIFTH_MANIFEST_TEXT });
    expect(wrong.manifest).toBe(theirs);
    // its driver learned from it: the same device on the controls it runs, and that driver knows the unit
    const learned = FIFTH_DRIVER.learn!(theirs)!;
    expect(learned.id).toBe(FIFTH_DRIVER.id);
    expect(manifestOfDriver(learned)?.controls.find((c) => c.id === 'clock.bpm')?.label).toBe('BPM');
    expect(manifestOfDriver(FIFTH_DRIVER)).toBe(m);
    const again = await learned.read!(unit(own));
    expect(again.problems).toEqual([]);
    expect(again.manifest).toBeUndefined();
    // a manifest of another device is not its
    expect(FIFTH_DRIVER.learn!(COMPANION_MANIFEST_TEXT)).toBeUndefined();
    expect(FIFTH_DRIVER.learn!('not json')).toBeUndefined();
  });

  it('fetches the manifest a unit runs from microcell’s Pages by its hash before asking the unit (decision 172)', async () => {
    const theirs = manifestTextAs(FIFTH_MANIFEST_TEXT, '0.0.0-next.79').replace('"label":"Tempo"', '"label":"BPM"');
    const base = 'https://yggi.github.io/microcell/firmware/';
    const hash = fnv1a(theirs).toString(16).padStart(8, '0');
    const files: Record<string, string> = {
      [`${base}index.json`]: JSON.stringify({
        schema: 1,
        family: 'microcell',
        latest: null,
        releases: [],
        next: { version: '0.0.0-next.79', date: '', commit: 'abc', path: 'next/release.json' },
      }),
      [`${base}next/release.json`]: JSON.stringify({
        schema: 1,
        family: 'microcell',
        version: '0.0.0-next.79',
        channel: 'next',
        commit: 'abc',
        date: '',
        targets: [
          {
            device: 'fifth',
            name: 'fifth',
            model: 6,
            board: 'tab5',
            chip: 'esp32p4',
            files: [],
            manifest: { hash, path: 'fifth/tab5/manifest.json', size: theirs.length, sha256: '' },
          },
        ],
      }),
      [`${base}next/fifth/tab5/manifest.json`]: theirs,
    };
    const fetched: string[] = [];
    const fetchText = async (url: string) => {
      fetched.push(url);
      const f = files[url];
      if (f === undefined) throw new Error('404');
      return f;
    };
    expect(await manifestOnPages(fetchText, 'fifth', fnv1a(theirs))).toEqual({ text: theirs, url: `${base}next/fifth/tab5/manifest.json` });
    expect(await manifestOnPages(fetchText, 'fifth', 1)).toBeNull();
    expect(await manifestOnPages(async () => Promise.reject(new Error('offline')), 'fifth', fnv1a(theirs))).toBeNull();
    const link = unit({ manifest: theirs, version: '0.0.0-next.79' });
    const state = await FIFTH_DRIVER.read!(link, { fetchText });
    expect(state.problems).toEqual([]);
    expect(state.manifest).toBe(theirs);
    expect(state.facts.find((f) => f.label === 'Manifest')?.value).toMatch(/fetched from https:\/\/yggi\.github\.io/);
    // offline: asked of the unit instead
    const asked = await FIFTH_DRIVER.read!(unit({ manifest: theirs, version: '0.0.0-next.79' }), { fetchText: () => Promise.reject(new Error('offline')) });
    expect(asked.facts.find((f) => f.label === 'Manifest')?.value).toMatch(/read from it/);
  });

  it('puts a learned driver in the place of its package’s until it is forgotten', () => {
    const learned = FIFTH_DRIVER.learn!(manifestTextAs(FIFTH_MANIFEST_TEXT, '0.0.0-next.78').replace('"label":"Tempo"', '"label":"BPM"'))!;
    learnDriver(learned);
    try {
      expect(driverOf(FIFTH_DRIVER.id)).toBe(learned);
      expect(isLearned(FIFTH_DRIVER.id)).toBe(true);
    } finally {
      forgetDriver(FIFTH_DRIVER.id);
    }
    expect(driverOf(FIFTH_DRIVER.id)).toBe(FIFTH_DRIVER);
  });

  it('draws the face its screen draws: its thirteen pages, its own node types as labels, on the channel given', () => {
    const read = manifestFace(m);
    expect(read.problems).toEqual([]);
    const face = read.face!;
    expect(face.choices.map((c) => c.id)).toEqual(['play', 'song', 'touch', 'sound', 'tone', 'steps', 'euclid', 'cells', 'mixer', 'l6', 'fx', 'keys', 'routes']);
    expect(faceProblems(face)).toEqual([]);
    const labels = JSON.stringify(face.parts);
    expect(labels).toContain('on its screen');
    expect(labels).not.toMatch(/"type":"(steps|tracks|program|perform|drums|euclid|cells|encoder|action)"/);
    const on3 = JSON.stringify(manifestFace(m, 3).face!.parts);
    expect(on3).toContain('"channel":3');
    expect(on3).not.toContain('"channel":1');
  });

  it('is played from its own face, its remote control', () => {
    const control = FIFTH_DRIVER.remoteControl!;
    expect(faceProblems(control.face!({}))).toEqual([]);
    expect(control.panel({}).channel).toBe(1);
  });

  it('reads a set as its card holds it, and its controls as the messages that would set them', () => {
    const text = JSON.stringify({
      format: 'microcell-set',
      version: 1,
      device: 'fifth',
      firmware: '0.0.0-next.3',
      name: 'Sunday',
      saved: '2026-12-15T06:12:00',
      controls: { 'clock.bpm': 96, 'no.such': 1 },
      tracks: [
        {
          steps: [
            {
              i: 0,
              on: true,
              notes: [
                [64, 90],
                [60, 100],
              ],
              gate: 50,
            },
            { i: 99, on: true },
          ],
          lanes: [],
        },
        { steps: [], lanes: [{ i: 2, steps: 8, pulses: 3 }] },
      ],
    });
    const read = readMicrocellSet(text);
    if (!('set' in read)) throw new Error(read.problem);
    const s = read.set;
    expect(s.tracks).toHaveLength(8);
    expect(s.tracks[0]!.steps).toHaveLength(1);
    expect(s.tracks[0]!.steps[0]).toMatchObject({
      i: 0,
      on: true,
      notes: [
        [60, 100],
        [64, 90],
      ],
      gate: 50,
      vel: 100,
      cutoff: null,
    });
    expect(s.tracks[1]!.lanes[0]).toMatchObject({ i: 2, steps: 8, pulses: 3, rotation: 0 });
    expect(microcellSetSummary(s)).toBe('Sunday · saved 2026-12-15 06:12:00 · 96 BPM · tracks 1, 2');
    const bpm = m.controls.find((c) => c.id === 'clock.bpm')!;
    const { messages, unknown } = microcellSetMessages(m, s);
    expect(unknown).toEqual(['no.such']);
    expect(messages.slice(0, 2)).toEqual([
      [0xb0, 99, bpm.nrpn! >> 7],
      [0xb0, 98, bpm.nrpn! & 0x7f],
    ]);
    expect(readMicrocellSet('{"format":"microcell-set","version":2}')).toEqual({ problem: 'a set from a newer firmware (version 2)' });
    expect(readMicrocellSet('[]')).toEqual({ problem: 'not a microcell-set' });
  });
});

describe('played on its music port (decision 164)', () => {
  const ports = (driver: typeof CHROMAFIELD_DRIVER) => discover(portsOf(modelOf(driver)!)).find((f) => f.driver === driver)!;

  it('plays its notes on its music port, a sibling its driver never speaks to otherwise', () => {
    for (const d of [CHROMAFIELD_DRIVER, CHIPCELL_DRIVER, SOUNDPAL_DRIVER]) {
      expect(playsBy(d)).toBe('music');
      const found = ports(d);
      expect(found.output?.name).toMatch(/Config$/);
      expect(found.others?.find((o) => o.role === playsBy(d))?.output?.name).toBe(d.name);
    }
    expect(
      [
        [0x90, 60, 100],
        [0x80, 60, 0],
        [0xe0, 0, 64],
        [0xd0, 9],
        [0xb0, 123, 0],
      ].every((m) => isPlayed(m)),
    ).toBe(true);
    expect(
      [
        [0xb0, 99, 1],
        [0xb0, 6, 64],
        [0xc0, 3],
      ].some((m) => isPlayed(m)),
    ).toBe(false);
  });

  it('has a melody on channel 1 and drums on 10 there, its controls kept on its configuration port', () => {
    const control = CHROMAFIELD_DRIVER.remoteControl!;
    expect(voicesOf(control).map((v) => [v.id, v.role, v.channel])).toEqual([
      ['melody', 'pitched', 1],
      ['drums', 'drums', 10],
    ]);
    expect(control.parts.map((p) => [p.id, p.channel, p.port])).toEqual([
      ['device', 1, undefined],
      ['chroma_melody', 2, undefined],
      ['chroma_rhythm', 3, undefined],
      ['melody', 1, 'music'],
      ['drums', 10, 'music'],
    ]);
    // its parameters still on the configuration port's channels
    expect(channelsFor(CHROMAFIELD_DRIVER)).toMatchObject({ device: 1, chroma_melody: 2, chroma_rhythm: 3 });
    expect(voicesOf(CHIPCELL_DRIVER.remoteControl).map((v) => v.channel)).toEqual([1, 10]);
  });

  it('is played and seen: ChromaField a visual and no synthesizer, ChipCell a synthesizer', () => {
    expect(driverRoles(CHROMAFIELD_DRIVER).map((r) => r.role)).toEqual(['control', 'visual']);
    expect(driverRoles(CHIPCELL_DRIVER).map((r) => r.role)).toContain('synthesizer');
    expect(driverRoles(SOUNDPAL_DRIVER).map((r) => r.role)).toEqual(expect.arrayContaining(['synthesizer', 'visual']));
  });

  it('holds the notes its music port takes, and none sent to its configuration port', () => {
    const model = modelOf(CHIPCELL_DRIVER)!;
    model.receive([0x90, 60, 100], 'config', '1970-01-01T00:00:00.000Z');
    expect(model.pitches()).toEqual([]);
    model.receive([0x90, 60, 100], 'music', '1970-01-01T00:00:00.000Z');
    expect(model.pitches()).toEqual([60]);
    expect(model.sounding()).toEqual(['audio-out']);
    // a control on its music port does nothing here: every channel there is content
    model.receive([0xb0, 99, 0], 'music', '1970-01-01T00:00:00.000Z');
    expect(model.state).toEqual(modelOf(CHIPCELL_DRIVER)!.state);
  });

  it('draws a face from its manifest: a button for each engine, its performance controls as knobs by NRPN, its keys or pads', () => {
    for (const d of [CHROMAFIELD_DRIVER, CHIPCELL_DRIVER, SOUNDPAL_DRIVER]) expect(faceProblems(d.remoteControl!.face!({}))).toEqual([]);
    const face = CHROMAFIELD_DRIVER.remoteControl!.face!({});
    expect(face.choices.map((c) => c.label)).toEqual(['Melody', 'Rhythm']);
    const knobs = new PanelRuntime(face.parts['chroma_melody-knobs']!);
    expect(knobs.panel.controls.map((c) => [c.type, c.label])).toEqual([
      ['xy', 'Morph'],
      ['knob', 'Harmonic Glow'],
    ]);
    // Harmonic Glow by its NRPN on the melody engine's channel of the configuration port, never a CC on the music port
    const glow = CHROMAFIELD_MANIFEST.controls.find((c) => c.label === 'Harmonic Glow')!;
    const sent = knobs.move(knobs.panel.controls[1]!.key, { x: 1 });
    expect(sent[0]).toEqual([0xb1, 99, glow.nrpn! >> 7]);
    expect(sent[1]).toEqual([0xb1, 98, glow.nrpn! & 0x7f]);
    expect(sent.every((m) => !isPlayed(m))).toBe(true);
    const pads = new PanelRuntime(face.parts['chroma_rhythm-play']!);
    const struck = pads.strike(pads.panel.controls[0]!.key, 36);
    expect(struck).toEqual([[0x99, 36, expect.any(Number)]]);
    expect(isPlayed(struck[0]!)).toBe(true);
  });
});

describe('its light read for a preview (decision 164, yggi/microcell#14)', () => {
  it('reads a frame in parts of whole rows, the keys held lit', async () => {
    const model = modelOf(CHROMAFIELD_DRIVER)!;
    const link = modelLink(model);
    const dark = await readFrame(link);
    expect([dark?.width, dark?.height, dark?.rgb.length]).toEqual([16, 16, 768]);
    expect(dark!.rgb.every((b) => b === 0)).toBe(true);
    model.receive([0x90, 64, 100], 'music', '1970-01-01T00:00:00.000Z');
    const lit = (await readFrame(link))!;
    // column 64 % 16 = 0 lit down every row, its top bits carried by the packing
    expect([...lit.rgb.subarray(0, 3)]).toEqual([200, 90 + ((64 * 37) & 0x7f), 255 - ((64 * 53) & 0x7f)]);
    expect([...lit.rgb.subarray(15 * 48, 15 * 48 + 3)]).toEqual([...lit.rgb.subarray(0, 3)]);
    expect(lit.rgb[3]).toBe(0);
    expect((await readFrame(modelLink(modelOf(SOUNDPAL_DRIVER)!)))?.width).toBe(8);
  });

  it('reads none from a device without light', async () => {
    expect(await readFrame(modelLink(modelOf(CHIPCELL_DRIVER)!))).toBeNull();
  });
});

describe('what it holds read back (cell-universe#301)', () => {
  it('reads every control’s value (SysEx 12) as the messages that set its face’s controls, on each part’s channel', async () => {
    const model = modelOf(CHROMAFIELD_DRIVER)!;
    const glow = CHROMAFIELD_MANIFEST.controls.find((c) => c.label === 'Harmonic Glow')!;
    // set to 0x2a55 by its NRPN on the melody engine's channel (2) of its configuration port
    for (const m of [
      [0xb1, 99, glow.nrpn! >> 7],
      [0xb1, 98, glow.nrpn! & 0x7f],
      [0xb1, 6, 0x54],
      [0xb1, 38, 0x55],
    ])
      model.receive(m, 'config', '1970-01-01T00:00:00.000Z');
    const values = await readValues(modelLink(model));
    expect(values?.size).toBe(CHROMAFIELD_MANIFEST.controls.filter((c) => c.nrpn !== undefined && c.type !== 'trigger').length);
    expect(values?.get(glow.nrpn!)).toBe((0x54 << 7) | 0x55);
    const got = await CHROMAFIELD_DRIVER.remoteControl!.recall!(modelLink(model), {});
    expect(got.problems).toEqual([]);
    const at = got.messages.findIndex((m) => m[1] === 99 && m[2] === glow.nrpn! >> 7 && got.messages[got.messages.indexOf(m) + 1]![2] === (glow.nrpn! & 0x7f));
    expect(got.messages.slice(at, at + 4)).toEqual([
      [0xb1, 99, glow.nrpn! >> 7],
      [0xb1, 98, glow.nrpn! & 0x7f],
      [0xb1, 6, 0x54],
      [0xb1, 38, 0x55],
    ]);
    // the face's knob moves to it
    const knobs = new PanelRuntime(CHROMAFIELD_DRIVER.remoteControl!.face!({}).parts['chroma_melody-knobs']!);
    got.messages.forEach((m) => knobs.receive(m));
    expect(knobs.panel.controls.find((c) => c.label === 'Harmonic Glow')!.key).toBeDefined();
  });
});

describe('an engine’s program (cell-universe#301)', () => {
  it('reads a factory preset (SysEx 22) as its engine’s preset controls, and naks a slot past its presets', async () => {
    const model = modelOf(CHROMAFIELD_DRIVER)!;
    const melody = CHROMAFIELD_MANIFEST.engines.find((e) => e.id === 'chroma_melody')!;
    const preset = programControls(CHROMAFIELD_MANIFEST, melody.id);
    const second = await readDump(modelLink(model), melody.bank, 1);
    expect(second?.size).toBe(preset.length);
    expect([...second!.keys()].sort()).toEqual(preset.map((c) => c.nrpn!).sort());
    const first = await readDump(modelLink(model), melody.bank, 0);
    expect([...first!.values()]).not.toEqual([...second!.values()]);
    expect(await readDump(modelLink(model), melody.bank, melody.factory.length)).toBeNull();
  });

  it('shows an engine’s preset controls a tab for each group, on its channel, and offers the program editor', () => {
    const panel = programPanel(CHROMAFIELD_MANIFEST, 'chroma_melody', 2)!;
    const runtime = new PanelRuntime(panel);
    expect(runtime.panel.controls.length).toBe(programControls(CHROMAFIELD_MANIFEST, 'chroma_melody').length);
    expect(runtime.panel.controls.length).toBeLessThanOrEqual(40);
    expect(panel.channel).toBe(2);
    for (const d of [CHROMAFIELD_DRIVER, CHIPCELL_DRIVER]) {
      const tool = toolsOf(d).find((t) => t.id === 'program-editor');
      expect(tool?.group).toBe('edit');
      expect(microcellManifestOf(d.id)?.device).toBeDefined();
    }
    expect(toolsOf(CHROMAFIELD_DRIVER).find((t) => t.id === 'program-editor')?.roles).toEqual(['visual']);
    expect(toolsOf(CHIPCELL_DRIVER).find((t) => t.id === 'program-editor')?.roles).toEqual(['synthesizer']);
  });

  it('knows a read as read, so a preset keeps it', () => {
    const p = CHROMAFIELD_DRIVER.parameters!.find((x) => x.id === programControls(CHROMAFIELD_MANIFEST, 'chroma_melody')[0]!.id)!;
    const a = p.address as { msb: number; lsb: number };
    const ch = channelsFor(CHROMAFIELD_DRIVER, {});
    const s = [
      [0xb1, 99, a.msb],
      [0xb1, 98, a.lsb],
      [0xb1, 6, 3],
      [0xb1, 38, 9],
    ].reduce((st, m) => follow(st, CHROMAFIELD_DRIVER.parameters!, m, ch, 'read', 'now'), UNKNOWN_STATE);
    expect(s.values[p.id]).toEqual({ value: (3 << 7) | 9, how: 'read', at: 'now' });
  });
});
