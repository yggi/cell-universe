import { describe, expect, it } from 'vitest';
import { PROTOCELL_DRIVER, deviceGraph, driverFor, rowOfVoice, voicesOf } from '..';
import { readEntry, type DevicePage } from '../../format/library';
import { aliasesOf } from '../../perform/device-net';
import { panelOf } from '../../perform/device-faces';
import { edgesOf } from '../../graph';
import { manifestGraph } from './graph';
import { PROTOCELL_MANIFEST } from './manifest';

describe('a microcell device’s inside (decisions 199 and 207)', () => {
  it('is read from its manifest, and from its channels’ programs in a firmware that declares none', () => {
    const { stage, ...before } = PROTOCELL_MANIFEST;
    expect(stage?.at_once).toBe(4);
    const [declared, derived] = [manifestGraph(PROTOCELL_MANIFEST)!, manifestGraph(before)!];
    const node = (g: typeof declared, id: string) => g.nodes.find((n) => n.id === id);
    const level = (g: typeof declared) => node(g, 'mixer')!.rows[1]!;
    expect([level(declared).cells, level(derived).says]).toEqual([{ level: 'ch2.level' }, 'by CC 7']);
    for (const id of ['channels', 'pins', 'clock', 'voices', 'output']) expect(node(declared, id), id).toEqual(node(derived, id));
    expect(node(derived, 'processors')).toBeUndefined();
    expect(edgesOf({ ports: [], ...derived }).filter((e) => e.to[0]!.node === 'voices')).toHaveLength(16);
  });
  it('gives its controls what they are inside it: a channel’s programs, a processor’s words', () => {
    const p = (id: string) => PROTOCELL_DRIVER.parameters!.find((x) => x.id === id)!;
    expect(p('ch2.program').programs).toMatchObject({ none: 128, as: 'ch1' });
    expect(p('cells.instrument').programs?.none).toBeUndefined();
    expect(['ch2.pattern', 'ch2.run', 'ch2.transpose'].map((id) => p(id).word)).toEqual(['pattern', 'runs by', 'transposes at']);
    expect(PROTOCELL_DRIVER.transport).toMatchObject({ play: 'clock.play', source: 'clock.source' });
  });
  it('has its pins as a controller, set all at once there', () => {
    const pins = PROTOCELL_DRIVER.graph !== 'setup' ? PROTOCELL_DRIVER.graph!.nodes.find((n) => n.id === 'pins')! : undefined;
    expect(pins).toMatchObject({ role: 'controller', parameters: ['pins.to', 'pins.channel', 'pins.pressure', 'pins.reach'] });
    const face = panelOf(PROTOCELL_DRIVER, deviceGraph(PROTOCELL_DRIVER)!, { node: 'pins' }, { id: 'p', value: () => undefined, wires: [], title: (x) => x });
    expect(face.groups[0]!.params.map((p) => p.name)).toEqual(pins!.parameters);
  });
  it('is played on every channel, each at its place of it, those with none of their own known (decision 219)', () => {
    const g = deviceGraph(PROTOCELL_DRIVER)!;
    const voices = voicesOf(PROTOCELL_DRIVER.remoteControl);
    expect(voices.map((v) => rowOfVoice(g, v)).sort()).toEqual(Array.from({ length: 16 }, (_, i) => `ch${i + 1}`).sort());
    expect(voices.slice(0, 3).map((v) => [v.id, rowOfVoice(g, v), v.part])).toEqual([
      ['melody', 'ch1', 'melody'],
      ['drums', 'ch10', 'drums'],
      ['ch2', 'ch2', 'melody'],
    ]);
    // (its melody moved to another channel is that channel's voice, and the first is one again)
    expect(voicesOf(PROTOCELL_DRIVER.remoteControl, { melody: 3 }).map((v) => v.id)).not.toContain('ch3');
    expect(voicesOf(PROTOCELL_DRIVER.remoteControl, { melody: 3 }).map((v) => v.id)).toContain('ch1');
    const chosen = PROTOCELL_DRIVER.parameters!.find((p) => p.id === 'ch3.program')!;
    const hi = chosen.domain.kind === 'range' ? chosen.domain.hi : 0;
    const alias = aliasesOf(PROTOCELL_DRIVER, { value: (id) => (id === 'ch3.program' ? Math.round((2 / 128) * hi) : undefined) });
    expect(Object.keys(alias)).toHaveLength(13);
    expect(alias).toMatchObject({ ch2: 'ch1' });
    expect('ch3' in alias || 'ch10' in alias).toBe(false);
  });
  it('has a channel under the name its page gives it, wherever it stands, played on its music port', () => {
    const read = readEntry('devices/p', '---\nkind: device\ntitle: P\ndriver: microcell-protocell\nparts:\n  - id: bass\n    name: Bass\n    channel: 3\n---\n');
    const page = (read as { readonly page: DevicePage }).page;
    const d = driverFor(page)!;
    const voices = voicesOf(d.remoteControl);
    expect(voices).toHaveLength(16);
    expect(voices.find((v) => v.channel === 3)).toMatchObject({ id: 'ch3', label: 'Bass', part: 'melody' });
    expect(d.remoteControl!.parts.find((p) => p.id === 'bass')?.port).toBe('music');
    expect(d.parameters!.some((p) => p.id.startsWith('bass.'))).toBe(false);
    for (const id of ['channels', 'voices', 'mixer'])
      expect(
        deviceGraph(d)!
          .nodes.find((n) => n.id === id)!
          .rows.find((r) => r.id === 'ch3')?.label,
        id,
      ).toBe('Bass');
  });
});
