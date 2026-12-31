// A device's voices as where notes are heard (decision 068): every device online whose driver declares voices, each voice
// on the channel set for its part, notes sent through the device's guarded sender (notes only, decision 020); a voice that
// only passes notes on is offered too, said so, for gear its MIDI out reaches; a voice of drums lands as the person mapped
// its pads (decision 070).
import { drumMapped, driverFor, learnedControls, mostOf, voicesOf, type DevicePage, type Impact } from '../core';
import { verdictFor } from './impacts.svelte';
import { deviceKnobs, learnedKnobs } from '../core/perform/device-knobs';
import { devices } from './devices.svelte';
import { channelsSet } from './drivers/channels';
import { drums } from './drivers/drums.svelte';
import type { AuditionTarget } from './targets.svelte';

// what the person said yes to, this visit, by device and impact: a knob swept, or a performance started again, asks once
const yes = new Set<string>();

/**
 * A voice's knobs' messages sent to its device (decisions 073 and 119): judged by their greatest impact, asked once a
 * visit where the person's allowance says to ask, then each sent; whether they all went.
 */
async function sendAsked(page: DevicePage, messages: readonly number[][], context: string): Promise<boolean> {
  if (!messages.length) return true;
  if (!(await askOnce(page, messages, context))) return false;
  return messages.map((m) => devices.play(page, m, undefined, 'person', true)).every(Boolean);
}

/** Messages judged by their greatest impact and asked for once a visit where the person's allowance says to; whether they may go. */
async function askOnce(page: DevicePage, messages: readonly number[][], context: string): Promise<boolean> {
  if (!messages.length) return true;
  const impact: Impact = mostOf(messages.map((m) => devices.impactOf(page, m).impact));
  const said = `${page.name} ${impact}`;
  if (yes.has(said)) return true;
  if (!(await devices.allows(page, messages, 'person', context))) return false;
  if (verdictFor('person', impact) === 'ask') yes.add(said);
  return true;
}

/** A device page's voices as targets, while MIDI reaches it: plugged in, or through a cable (decision 213), those whose notes get through it. */
export function voiceTargets(page: DevicePage): AuditionTarget[] {
  if (!devices.takes(page)) return [];
  const driver = driverFor(page);
  const control = driver?.remoteControl;
  const lets = devices.reach(page, 'to')?.notesOn;
  const voices = voicesOf(control, channelsSet(page)).filter((v) => !lets || lets.includes(v.channel));
  return voices.map((placed) => {
    // a voice of drums as the person mapped its pads (decision 070)
    const voice = placed.role === 'drums' ? drumMapped(placed, drums.mapOf(page.name, placed)) : placed;
    const documented = deviceKnobs(driver?.parameters ?? [], voice.part, voice.label);
    // the port its part is played on, where its driver names a sibling's (decision 164): a score's controllers go there too
    const port = control?.parts.find((p) => p.id === voice.part)?.port;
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
      output: () => (devices.takes(page) ? { send: (data: number[], at?: number) => void devices.play(page, data, at, 'person', false, port) } : undefined),
      // its knobs (decisions 117 and 119): what its driver documents of its part's sound, its patch first, then the
      // controls the person learned on its channel, sent as the person's
      // (none where notes alone get through)
      knobs: lets ? [] : [...documented, ...learnedKnobs(learnedControls(page.meta, channelsSet(page)), voice.part, voice.channel, documented)],
      control: (messages: readonly number[][], context: string) => sendAsked(page, messages, context),
      // a score's own controllers and programs (decision 132): asked for as it starts, then sent as the person's
      allow: (messages: readonly number[][], context: string) => askOnce(page, messages, context),
      controlOutput: () => (devices.takes(page) ? { send: (data: number[], at?: number) => void devices.play(page, data, at, 'person', true, port) } : undefined),
    };
  });
}

/** Every online device's voices, in the library's order of devices. */
export const deviceTargets = (): AuditionTarget[] => devices.pages().flatMap(voiceTargets);
