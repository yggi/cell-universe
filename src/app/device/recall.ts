// What a device holds read into its state, where its driver says how, as its remote control reads it (decision 021): asked
// once as a page that shows it opens. Nothing goes back to the device.
import { driverFor, type DevicePage } from '../../core';
import { devices } from '../devices.svelte';
import { channelsSet } from '../drivers/channels';
import { states } from '../states.svelte';

export async function recallState(page: DevicePage): Promise<void> {
  const control = driverFor(page)?.remoteControl;
  if (!control?.recall) return;
  const got = await devices.recall(page, control, channelsSet(page));
  if (typeof got !== 'string') states.read(page, got.messages);
}
