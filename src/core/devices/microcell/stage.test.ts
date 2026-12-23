import { describe, expect, it } from 'vitest';
import { PROTOCELL_DRIVER, stageProblems } from '..';
import { PROTOCELL_MANIFEST } from './manifest';
import { manifestStage } from './stage';

describe('a microcell device’s stage (decision 199)', () => {
  it('reads protocell’s inside from its manifest, and from its channels’ programs in a firmware that declares none', () => {
    const { stage, ...before } = PROTOCELL_MANIFEST;
    expect(stage?.at_once).toBe(4);
    const [declared, derived] = [manifestStage(PROTOCELL_MANIFEST)!, manifestStage(before)!];
    const levels = (d: typeof declared) => d.parts.flatMap((p) => p.strips.map((x) => x.level ?? x.said));
    expect([levels(declared)[1], levels(derived)[1]]).toEqual(['ch2.level', 'by CC 7']);
    const bare = ({ seen: _, parts, ...d }: typeof declared) => ({ ...d, parts: parts.map(({ strips: __, processor: ___, ...p }) => p) });
    expect(bare(declared)).toEqual(bare(derived));
    expect(declared.parts[1]!.processor).toEqual({
      parameter: 'ch2.processor',
      none: 0,
      controls: [
        { parameter: 'ch2.pattern', label: 'pattern' },
        { parameter: 'ch2.run', label: 'runs by' },
        { parameter: 'ch2.transpose', label: 'transposes at' },
      ],
    });
    expect(stageProblems(PROTOCELL_DRIVER)).toEqual([]);
  });
});
