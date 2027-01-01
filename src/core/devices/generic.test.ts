import { describe, expect, it } from 'vitest';
import {
  chainOf,
  devicePage,
  discover,
  driverWords,
  firmwareKnown,
  foldFirmware,
  GENERIC_MIDI_DRIVER,
  manufacturerOf,
  portLabel,
  speakBy,
  speaksByNumber,
  MIDI_1_0,
  NTS_1_MK2_DRIVER,
  voicesOf,
  type Layer,
  type Firmware,
  type Link,
  CIRCUIT_TRACKS_DRIVER,
  CIRCUIT_TRACKS_SOUND_PARAMETERS,
  EP_133_DRIVER,
  EP133_PARAMETERS,
  LIVETRAK_L6_DRIVER,
  LIVETRAK_L6MAX_DRIVER,
} from './index';
import { readsBy } from './driver';
import { CIRCUIT_TRACKS_CLOCK_PARAMETERS } from './circuit-tracks/clock';
import { EP133_CLOCK_PARAMETERS } from './ep-133/clock';

function fake(answer: (sent: Uint8Array) => Uint8Array | null): Link & { sent: number[][] } {
  const sent: number[][] = [];
  return {
    sent,
    send: (b) => void sent.push([...b]),
    async request(b, fits) {
      sent.push([...b]);
      const r = answer(b);
      return r && fits(r) ? r : null;
    },
    pause: async () => undefined,
  };
}

const layer = (id: string, engine = id): Layer => ({ id, capability: { what: id, tier: 'read', standing: 'done', via: 'a test' }, gives: { engines: [engine] } });

describe('a device is its hardware plus the firmware it runs (decision 077)', () => {
  const hardware = { id: 'box', name: 'Box', maker: 'Maker', recovery: 'none', ports: [] };
  const v1: Firmware = { id: 'stock@1', line: 'stock', version: '1', seen: 'a test', adds: [layer('a'), layer('b'), layer('c')] };
  const v2: Firmware = { id: 'stock@2', line: 'stock', version: '2', seen: 'a test', base: v1, removes: ['c'], adds: [layer('d')] };

  it('folds a chain: v1 brings a, b and c; v2 takes c away and adds d; a unit on v2 has a, b and d', () => {
    const driver = foldFirmware(hardware, v2);
    expect(driver.firmware).toEqual({ id: 'stock@2', line: 'stock', version: '2', chain: ['stock@1', 'stock@2'], layers: ['a', 'b', 'd'] });
    expect(driver.capabilities.map((c) => c.what)).toEqual(['a', 'b', 'd']);
    // engines gathered from every layer it has, each once (`MERGE`)
    expect(driver.engines).toEqual(['a', 'b', 'd']);
    expect(driver.id).toBe('box');
  });

  it('replaces a layer by its id, and refuses a delta naming what its base lacks', () => {
    const v3: Firmware = { id: 'hack@1', line: 'hack', version: '1', seen: 'a test', base: v2, replaces: [layer('a', 'hacked')] };
    expect(foldFirmware(hardware, v3).firmware?.layers).toEqual(['a', 'b', 'd']);
    expect(chainOf(v3).map((f) => f.id)).toEqual(['stock@1', 'stock@2', 'hack@1']);
    expect(() => foldFirmware(hardware, { ...v3, id: 'bad', removes: ['z'] })).toThrow(/removes z/);
    expect(() => foldFirmware(hardware, { ...v3, id: 'bad', adds: [layer('a')] })).toThrow(/adds a/);
  });
});

describe('the generic driver: a MIDI device no driver knows yet (decision 081)', () => {
  it('claims what no other driver does, whatever its place, never Linux’s loopback', () => {
    const found = discover(
      {
        inputs: [
          { id: 'x', name: 'Some Synth MIDI 1' },
          { id: 't', name: 'Midi Through Port-0' },
          { id: 'c', name: 'Circuit Tracks MIDI' },
        ],
        outputs: [
          { id: 'y', name: 'Some Synth MIDI 1' },
          { id: 'd', name: 'Circuit Tracks MIDI' },
          { id: 'e', name: 'Circuit Tracks MIDI 2' },
        ],
      },
      undefined,
    );
    expect(found.map((f) => [f.driver.id, f.name, f.input?.id, f.output?.id])).toEqual([
      ['circuit-tracks', 'Circuit Tracks', 'c', 'd'],
      ['midi-device', 'Some Synth', 'x', 'y'],
    ]);
    // the Circuit Tracks' second port its own, not a stranger
    expect(found[0]!.others?.map((o) => o.output?.id)).toEqual(['e']);
  });

  it('is a page named by its port, said to be known by no driver yet', () => {
    const [found] = discover({ inputs: [{ id: 'x', name: 'Some Synth' }], outputs: [] });
    const file = devicePage({ midi: found! }, '2026-12-07T00:00:00Z');
    expect(file.path).toBe('devices/some-synth.md');
    expect(String(file.data)).toContain('driver: midi-device');
    expect(String(file.data)).toContain('A MIDI device no driver knows yet');
    expect(driverWords(GENERIC_MIDI_DRIVER)).toBe('a MIDI device no driver knows yet');
  });

  it('is midi@1.0: asked who it is on Read, played by notes on one channel set on its page', () => {
    expect(GENERIC_MIDI_DRIVER.firmware?.chain).toEqual(['midi@1.0']);
    expect(GENERIC_MIDI_DRIVER.firmware?.layers).toEqual(['identity', 'notes', 'probed', 'listened']);
    // nothing documents it, so the device probe is a default operation (decision 158)
    expect(GENERIC_MIDI_DRIVER.probing?.byDefault).toBe(true);
    expect(GENERIC_MIDI_DRIVER.probe).toBeUndefined();
    expect(voicesOf(GENERIC_MIDI_DRIVER.remoteControl, { midi: 3 }).map((v) => [v.label, v.channel, v.role])).toEqual([['Channel 3', 3, 'pitched']]);
    expect(voicesOf(GENERIC_MIDI_DRIVER.remoteControl, { midi: 17 }).map((v) => v.channel)).toEqual([1]);
  });

  it('names who answers the inquiry by its maker, and says when nobody does', async () => {
    // a Korg reply: 42, family 0x0157, model 0x0003, version 1.2.0.0 (made up: the NTS-1 mkII's own to be seen, cell-universe#60)
    const reply = Uint8Array.from([0xf0, 0x7e, 0x00, 0x06, 0x02, 0x42, 0x57, 0x01, 0x03, 0x00, 0x01, 0x02, 0x00, 0x00, 0xf7]);
    const link = fake((b) => (b[1] === 0x7e ? reply : null));
    const state = await GENERIC_MIDI_DRIVER.read!(link);
    expect(link.sent).toEqual([[0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7]]);
    expect(state.facts[0]).toEqual({ label: 'Maker', value: 'Korg' });
    expect(state.facts.find((f) => f.label === 'Family · model')?.value).toBe('215 · 3');
    expect(state.facts.some((f) => f.label === 'Product')).toBe(false);
    // the NTS-1 mkII's reply as Korg's MIDI implementation 1.00 documents it: family 73 01, model 01 00
    const nts = Uint8Array.from([0xf0, 0x7e, 0x04, 0x06, 0x02, 0x42, 0x73, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0xf7]);
    const named = await GENERIC_MIDI_DRIVER.read!(fake((b) => (b[1] === 0x7e ? nts : null)));
    expect(named.facts.slice(0, 2)).toEqual([
      { label: 'Maker', value: 'Korg' },
      { label: 'Product', value: 'NTS-1 digital kit mkII' },
    ]);
    const silent = await GENERIC_MIDI_DRIVER.read!(fake(() => null));
    expect(silent.facts).toEqual([{ label: 'Identity', value: 'no reply to the Universal Device Inquiry in a second' }]);
    expect(manufacturerOf([0x00, 0x20, 0x29])).toBe('Focusrite / Novation');
    expect(manufacturerOf([0x7d])).toBe('id 7D');
  });
});

describe('ports of one name (Android, decision 081)', () => {
  it('are one device: one speaks for it, the rest its own, so no list holds two of one name', () => {
    const found = discover({
      inputs: [
        { id: 'a', name: 'NTS-1 digital kit mkII' },
        { id: 'b', name: 'NTS-1 digital kit mkII' },
        { id: 'c', name: 'Mystery' },
        { id: 'd', name: 'Mystery' },
      ],
      outputs: [
        { id: 'x', name: 'NTS-1 digital kit mkII' },
        { id: 'y', name: 'NTS-1 digital kit mkII' },
      ],
    });
    expect(found.map((f) => [f.driver.id, f.name, f.input?.id, f.output?.id, f.others?.map((o) => [o.role, o.input?.id, o.output?.id])])).toEqual([
      // the NTS-1 by its second, where the owner's unit sends its keys' notes on Android; a stranger by its first
      ['nts-1-mk2', 'NTS-1 digital kit mkII', 'b', 'y', [['more', 'a', 'x']]],
      ['midi-device', 'Mystery', 'c', undefined, [['more', 'd', undefined]]],
    ]);
  });

  it('are spoken by the one the person chooses, by its place among its name', () => {
    const ports = {
      inputs: [
        { id: 'a', name: 'NTS-1 digital kit mkII' },
        { id: 'b', name: 'NTS-1 digital kit mkII' },
      ],
      outputs: [
        { id: 'x', name: 'NTS-1 digital kit mkII' },
        { id: 'y', name: 'NTS-1 digital kit mkII' },
      ],
    };
    const [found] = discover(ports);
    expect(speaksByNumber(found!, ports)).toBe(2);
    const first = speakBy(found!, 1, ports);
    expect([first.input?.id, first.output?.id, first.others?.map((o) => o.output?.id)]).toEqual(['a', 'x', ['y']]);
    expect(speaksByNumber(first, ports)).toBe(1);
    // a number it hasn't is no choice
    expect(speakBy(found!, 5, ports)).toBe(found);
    const [alone] = discover({ inputs: [{ id: 'q', name: 'Some Synth' }], outputs: [] });
    expect(speaksByNumber(alone!, { inputs: [{ id: 'q', name: 'Some Synth' }], outputs: [] })).toBe(0);
  });

  it('are labelled by their place where they share a name, as the log and a device page call them', () => {
    const list = [
      { id: '1', name: 'L6max' },
      { id: '2', name: 'L6max' },
      { id: '3', name: 'NTS-1' },
    ];
    expect([portLabel(list, '2'), portLabel(list, '3'), portLabel(list, 'gone')]).toEqual(['L6max #2', 'NTS-1', 'gone']);
  });
});

describe('the NTS-1 digital kit mkII on Korg’s line (decision 081, cell-universe#107)', () => {
  it('is found by the name the owner’s tablet gave it, and has what Korg’s MIDI implementation gives', () => {
    const [found] = discover({ inputs: [{ id: 'n', name: 'NTS-1 digital  kit mkII' }], outputs: [{ id: 'm', name: 'NTS-1 digital  kit mkII' }] });
    expect([found?.driver.id, found?.input?.id, found?.output?.id]).toEqual(['nts-1-mk2', 'n', 'm']);
    expect(NTS_1_MK2_DRIVER.firmware?.chain).toEqual([MIDI_1_0.id, 'korg-nts-1-mk2@unread']);
    expect(NTS_1_MK2_DRIVER.read).not.toBe(GENERIC_MIDI_DRIVER.read);
    expect(NTS_1_MK2_DRIVER.capabilities.map((c) => c.standing)).toEqual(['done', 'done', 'done', 'done', 'done']);
    expect(NTS_1_MK2_DRIVER.engines).toEqual(['logue']);
  });
});

describe('the drivers written before the fold are hardware on stock lines (decision 077, cell-universe#86 step 1)', () => {
  it('each on MIDI 1.0, taking away or replacing what its maker doesn’t document as MIDI 1.0 has it', () => {
    const lines = [CIRCUIT_TRACKS_DRIVER, EP_133_DRIVER, LIVETRAK_L6_DRIVER, LIVETRAK_L6MAX_DRIVER].map((d) => [d.id, d.firmware?.chain, d.firmware?.layers.slice(0, 2)]);
    expect(lines).toEqual([
      ['circuit-tracks', ['midi@1.0', 'novation-circuit-tracks@1.2'], ['notes', 'probed']],
      ['ep-133', ['midi@1.0', 'te-ep-133@unread'], ['identity', 'notes']],
      ['zoom-livetrak-l6', ['midi@1.0', 'zoom-livetrak-l6@unread'], ['identity', 'probed']],
      ['zoom-livetrak-l6max', ['midi@1.0', 'zoom-livetrak-l6max@unread'], ['identity', 'probed']],
    ]);
    // each known by a driver of its own, the device probe a tool on demand (decision 158)
    expect([CIRCUIT_TRACKS_DRIVER, EP_133_DRIVER, LIVETRAK_L6_DRIVER, LIVETRAK_L6MAX_DRIVER].map((d) => d.probing?.byDefault)).toEqual([false, false, false, false]);
    // Novation documents no identity reply, so its Read never sends the inquiry; the L6s are asked on their editor's port alone (decision 227), and played no notes
    expect(CIRCUIT_TRACKS_DRIVER.read).not.toBe(GENERIC_MIDI_DRIVER.read);
    expect([readsBy(LIVETRAK_L6_DRIVER), readsBy(LIVETRAK_L6MAX_DRIVER), LIVETRAK_L6MAX_DRIVER.remoteControl]).toEqual(['editor', 'editor', undefined]);
    // what each layer gives kept: the parameters gathered from its layers in their order
    expect(CIRCUIT_TRACKS_DRIVER.parameters).toEqual([...CIRCUIT_TRACKS_CLOCK_PARAMETERS, ...CIRCUIT_TRACKS_SOUND_PARAMETERS]);
    expect(EP_133_DRIVER.parameters).toEqual([...EP133_PARAMETERS, ...EP133_CLOCK_PARAMETERS]);
  });
});

describe('what a unit runs and how that is known (decision 077, cell-universe#86 step 2)', () => {
  it('read this visit, else said on its page, else its driver’s own release assumed', () => {
    expect(firmwareKnown(EP_133_DRIVER, {})).toEqual({ release: 'te-ep-133@unread', how: 'assumed', folded: 'te-ep-133@unread' });
    // any version of a line read only as `unread`: no note
    expect(firmwareKnown(EP_133_DRIVER, { firmware: 'te-ep-133@2.0' }, 'te-ep-133@2.5.1')).toEqual({ release: 'te-ep-133@2.5.1', how: 'read', folded: 'te-ep-133@unread' });
    expect(firmwareKnown(EP_133_DRIVER, { firmware: 'te-ep-133@2.0' })).toMatchObject({ release: 'te-ep-133@2.0', how: 'said' });
  });

  it('a release or a line its driver doesn’t know is taken as its own, and said so', () => {
    expect(firmwareKnown(CIRCUIT_TRACKS_DRIVER, { firmware: 'novation-circuit-tracks@1.1.5' })?.note).toBe(
      'novation-circuit-tracks 1.1.5 isn’t a release its driver knows: taken as novation-circuit-tracks@1.2',
    );
    expect(firmwareKnown(CIRCUIT_TRACKS_DRIVER, { firmware: 'circuit-hacks@1.0' })?.note).toBe(
      'circuit-hacks is a line its driver doesn’t know: taken as novation-circuit-tracks@1.2 until its driver knows it',
    );
    expect(firmwareKnown({}, { firmware: 'x@1' })).toBeNull();
  });
});
