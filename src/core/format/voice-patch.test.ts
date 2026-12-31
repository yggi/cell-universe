import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readPage, writePage } from './page';
import { layerOfPatch, onPart, partAddress, patchOfLayer, PATCH_FOR } from './voice-patch';

// One patch of each kind as fifth writes it, the file microcell's test_set holds too
const shared = readFileSync(new URL('../../../fixtures/microcell/patches.txt', import.meta.url), 'utf8').split('---\n');
const FIFTH = 'devices/fifth';

describe("a microcell brain's voice patch as a layer (decision 216)", () => {
  it('holds one patch of each kind', () => {
    expect(shared.map((t) => JSON.parse(t).for).sort()).toEqual([...PATCH_FOR].sort());
  });

  it.each(shared.map((t) => [JSON.parse(t).for as string, t]))('a %s patch is a layer and back, byte for byte', (_, text) => {
    const fm = layerOfPatch(text, FIFTH);
    expect(fm).toBeDefined();
    const page = readPage(writePage({ frontmatter: fm!, body: '' }));
    if ('problems' in page) throw new Error(JSON.stringify(page.problems));
    expect(patchOfLayer(page.frontmatter, FIFTH)).toBe(text);
  });

  it('names the part as track., its tags what it is for, and a cells patch its instrument', () => {
    const fm = layerOfPatch(
      shared.find((t) => t.includes('"for":"cells"'))!,
      FIFTH,
    )!;
    expect(fm.tags).toEqual(['preset', 'voice-patch', 'cells']);
    expect(fm.instrument).toBe('electric_piano');
    expect(fm.title).toBe('Glass keys');
    expect(Object.keys(fm.set as object)).toEqual([partAddress(FIFTH, 'program'), partAddress(FIFTH, 'k1'), partAddress(FIFTH, 'k2'), partAddress(FIFTH, 'k8')]);
  });

  it('is laid on the part it is loaded on, at its own addresses', () => {
    const fm = layerOfPatch(shared[0] ?? '', FIFTH)!;
    const laid = onPart(fm, FIFTH, 't3');
    expect(laid[1]).toEqual({ page: FIFTH, at: 't3.program', value: 38 });
    expect(laid.every((s) => s.at.startsWith('t3.'))).toBe(true);
  });

  it('reads no other file as a patch, and no other layer', () => {
    expect(layerOfPatch('{"format":"microcell-set","version":1}', FIFTH)).toBeUndefined();
    expect(layerOfPatch('{"format":"microcell-patch","version":2,"for":"cells","set":{}}', FIFTH)).toBeUndefined();
    expect(layerOfPatch('{"format":"microcell-patch","version":1,"for":"theremin","set":{}}', FIFTH)).toBeUndefined();
    expect(patchOfLayer({ kind: 'layer', tags: ['device-preset'], set: {} }, FIFTH)).toBeUndefined();
  });
});
