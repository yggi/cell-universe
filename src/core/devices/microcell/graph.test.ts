import { describe, expect, it } from 'vitest';
import { PROTOCELL_DRIVER } from '..';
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
});
