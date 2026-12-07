import { describe, expect, it } from 'vitest';
import { fenceArgs, fencedParts } from './fences';

describe('a body cut at its fences (decision 087)', () => {
  it('cuts at the fences named, with their arguments and their place among their name', () => {
    const body = '# Home\n\n```setup area=mimic\ncurrent\n```\nBetween\n```query\nrecordings\n```\n```js\nnot ours\n```\n```setup\nsetups/studio\n```\n';
    expect(fencedParts(body, ['setup', 'query'])).toEqual([
      { prose: '# Home' },
      { fence: 'setup', args: { area: 'mimic' }, text: 'current', k: 0 },
      { prose: 'Between' },
      { fence: 'query', args: {}, text: 'recordings', k: 0 },
      { prose: '```js\nnot ours\n```' },
      { fence: 'setup', args: {}, text: 'setups/studio', k: 1 },
    ]);
  });

  it('reads its arguments as pairs, a bare word as true', () => {
    expect(fenceArgs(' area=gauges  wide ')).toEqual({ area: 'gauges', wide: 'true' });
  });
});
