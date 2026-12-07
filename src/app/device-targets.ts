// A device's voices as where notes are heard (decision 068): every device online whose driver declares voices, each voice
// on the channel set for its part, notes sent through the device's guarded sender (notes only, decision 020); a voice that
// only passes notes on is offered too, said so, for gear its MIDI out reaches; a voice of drums lands as the person mapped
// its pads (decision 070).
import { drumMapped, driverOf, voicesOf, type DevicePage } from '../core';
import { devices } from './devices.svelte';
import { channelsSet } from './drivers/channels';
import { drums } from './drivers/drums.svelte';
import type { AuditionTarget } from './targets.svelte';

/** A device page's voices as targets, while it is plugged in on MIDI. */
export function voiceTargets(page: DevicePage): AuditionTarget[] {
  if (!devices.foundFor(page)?.output) return [];
  const control = driverOf(page.driver)?.remoteControl;
  return voicesOf(control, channelsSet(page)).map((placed) => {
    // a voice of drums as the person mapped its pads (decision 070)
    const voice = placed.role === 'drums' ? drumMapped(placed, drums.mapOf(page.name, placed)) : placed;
    return {
      id: `${page.name}#${voice.id}`,
      label: voice.label,
      group: page.title,
      device: page.name,
      kind: 'midi' as const,
      role: voice.role,
      about: `${voice.about} Channel ${voice.channel}.`,
      channel: voice.channel,
      voice,
      output: () => (devices.foundFor(page)?.output ? { send: (data: number[], at?: number) => void devices.play(page, data, at) } : undefined),
    };
  });
}

/** Every online device's voices, in the library's order of devices. */
export const deviceTargets = (): AuditionTarget[] => devices.pages().flatMap(voiceTargets);
