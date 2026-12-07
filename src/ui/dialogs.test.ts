import { describe, expect, it } from 'vitest';
import { Dialogs } from './dialogs.svelte';

describe('a question with a box to tick', () => {
  it('answers with whether the box was ticked, and no as no', async () => {
    const d = new Dialogs();
    const a = d.askOptOut({ title: 'Overwrite?', optOut: 'Don’t ask again' });
    const open = d.open;
    if (open?.kind !== 'ask') throw new Error('no question open');
    expect(open.o.optOut).toBe('Don’t ask again');
    d.close();
    open.done(true, true);
    expect(await a).toEqual({ yes: true, optedOut: true });
    const b = d.askOptOut({ title: 'Again?', optOut: 'Don’t ask again' });
    const again = d.open;
    if (again?.kind !== 'ask') throw new Error('no question open');
    d.close();
    again.done(false);
    expect(await b).toEqual({ yes: false, optedOut: false });
  });
});
