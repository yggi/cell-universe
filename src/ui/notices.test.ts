import { describe, expect, it } from 'vitest';
import { Notices } from './notices.svelte';

describe('notices never pile up (cell-universe#60)', () => {
  it('counts the same said again while it shows, as one toast', () => {
    const n = new Notices();
    n.notify('Saved', 'ok');
    n.notify('Saved', 'ok');
    expect(n.showing.map((x) => [x.text, x.times])).toEqual([['Saved', 2]]);
    expect(n.history.length).toBe(1);
    expect(n.unread).toBe(1);
  });

  it('shows one that stays until dismissed at a time, the older kept in the history', () => {
    const n = new Notices();
    n.notify('a', 'error');
    n.notify('fine', 'ok');
    n.notify('b', 'error');
    expect(n.showing.map((x) => x.text)).toEqual(['fine', 'b']);
    expect(n.history.map((x) => x.text)).toEqual(['b', 'fine', 'a']);
    expect(n.worstUnread).toBe('error');
    n.read();
    expect(n.worstUnread).toBeUndefined();
  });
});
