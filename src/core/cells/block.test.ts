import { describe, expect, it } from 'vitest';
import { cellsBlockOf, withCellsBlock } from './block';

const page = '---\nid: line\n---\n\nAbove.\n\n```cells\n&line 0 2 4\n&b 1\n```\n\nBelow.\n';

describe('a cells page’s block', () => {
  it('is the text between its fences, with the lines they stand on', () => {
    expect(cellsBlockOf(page)).toEqual({ text: '&line 0 2 4\n&b 1', open: 6, close: 9 });
    expect(cellsBlockOf('# no block\n')).toBeUndefined();
  });

  it('is replaced with every other line as it was', () => {
    expect(withCellsBlock(page, '&line 0 2\n')).toBe('---\nid: line\n---\n\nAbove.\n\n```cells\n&line 0 2\n```\n\nBelow.\n');
    expect(withCellsBlock(page, cellsBlockOf(page)!.text)).toBe(page);
  });
});
