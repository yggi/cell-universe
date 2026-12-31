// Whether the person lets something be written to a device, asked where their settings say so (decision 073).
import type { Impact } from '../../../core';
import { dialogs } from '../../dialogs.svelte';
import { verdictFor } from '../../impacts.svelte';
import { notify } from '../../notify.svelte';

export async function allowed(impact: Impact, ask: { title: string; body: string; confirm: string; list?: string[] }): Promise<boolean> {
  const verdict = verdictFor('person', impact);
  if (verdict === 'never') notify('Not sent: writing to a device is past what Settings → Acting on devices allows you here.', 'warn');
  return verdict === 'do' || (verdict === 'ask' && (await dialogs.ask({ ...ask, danger: impact === 'destructive' })));
}
