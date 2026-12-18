import { describe, expect, it } from 'vitest';
import { appendHistory, historyPath, previousHistoryPath, readHistory, type HistoryEntry } from './history';

const a: HistoryEntry = { at: '2026-12-18T09:00:00.000Z', kind: 'change', what: 'Added devices/ct.', by: 'person', paths: ['devices/ct.md'] };
const b: HistoryEntry = { at: '2026-12-18T09:01:00.000Z', kind: 'moment', what: 'Circuit Tracks came online', subject: 'devices/ct' };

describe('the history kept (decision 176)', () => {
  it('keeps a file a month, and finds the one before', () => {
    expect(historyPath(a.at)).toBe('.history/2026-12.jsonl');
    expect(previousHistoryPath(a.at)).toBe('.history/2026-11.jsonl');
    expect(previousHistoryPath('2027-01-02T00:00:00Z')).toBe('.history/2026-12.jsonl');
  });
  it('reads back what it appends, a line each', () => {
    const text = appendHistory(appendHistory('', [a]), [b]);
    expect(text.split('\n').filter(Boolean)).toHaveLength(2);
    expect(readHistory(text)).toEqual([a, b]);
  });
  it('leaves out a line that does not read', () => {
    expect(readHistory(`not json\n{"at":1}\n${JSON.stringify(b)}`)).toEqual([b]);
  });
});
