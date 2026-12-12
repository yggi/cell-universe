import { describe, expect, it } from 'vitest';
import { channelsFor, claimed, discover, driverRoles, messagesFor, modelLink, modelOf, portsOf, readIdentity } from '../index';
import { follow, INQUIRY, UNKNOWN_STATE, type DeviceParameter } from '../sdk';
import {
  CHIPCELL_DRIVER,
  CHIPCELL_MANIFEST,
  CHIPCELL_MANIFEST_TEXT,
  CHROMAFIELD_DRIVER,
  CHROMAFIELD_MANIFEST,
  CHROMAFIELD_MANIFEST_TEXT,
  CMD,
  fnv1a,
  readChipcell,
  readChromafield,
  readManifestText,
  request,
  toWire,
} from './index';

const field = (options?: Record<string, unknown>) => modelLink(modelOf(CHROMAFIELD_DRIVER, options)!);
const param = (id: string): DeviceParameter => CHROMAFIELD_DRIVER.parameters!.find((p) => p.id === id)!;

describe('ChromaField (decision 157)', () => {
  it('keeps the manifest its firmware writes, by the hash the firmware gives it', () => {
    // FNV-1a as the firmware computed it natively for ChromaField 0.2.0 (yggi/microcell @ 7464287)
    expect(fnv1a(CHROMAFIELD_MANIFEST_TEXT)).toBe(0x0ed2b3bf);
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
    expect(state.firmware).toBe('microcell-chromafield@0.2.0');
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
    // FNV-1a as the firmware computed it natively for ChipCell 0.1.0 (yggi/microcell @ 189a455)
    expect(fnv1a(CHIPCELL_MANIFEST_TEXT)).toBe(0xa41b57c8);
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
    expect(state.firmware).toBe('microcell-chipcell@0.1.0');
    const reply = await chip().request(INQUIRY, () => true, 100);
    expect(readIdentity(reply!)).toMatchObject({ manufacturer: [0x7d], family: 1, model: 2 });
    const found = discover(portsOf(modelOf(CHIPCELL_DRIVER)!));
    expect(found.map((f) => f.driver.id)).toEqual(['microcell-chipcell']);
    expect(await readManifestText(chip())).toBe(CHIPCELL_MANIFEST_TEXT);
  });
});
