// A device that is an instrument played from its page (decision 130, after 123): one of its voices chosen (Synth 1, a
// group of pads), the same lines as a patch loaded into it (MIDI open, the device plugged in, notes allowed), each with its
// fix, and once they hold, keys on that voice's channel. Its voices are its remote control's (decision 068), the passed
// MIDI tracks (a Circuit Tracks' MIDI 1 and 2) played as a synth is, said to sound only on what they pass to; drums as their pads.
import { deviceGraph, driverFor, rendersHere, FIX_ALLOW, FIX_CONNECT, INSTRUMENTS, loadableReadiness, rowOfVoice, voicesOf, type DevicePage, type DeviceVoice } from '../../core';
import type { Playable } from '../contrib/types';
import { deviceProbe } from '../device-probe.svelte';
import { devices } from '../devices.svelte';
import { channelsSet } from '../drivers/channels';
import { drums } from '../drivers/drums.svelte';
import { verdictFor } from '../impacts.svelte';
import { sharedVoices, voiceTargets } from '../device-targets';
import { hostPlayable } from './host-play.svelte';

/** The voice chosen on each device's page this visit, by its id. */
const chosen = $state<Record<string, string>>({});
/** The devices notes were allowed to this visit, where the person's allowance asks first. */
const allowed = $state<Record<string, true>>({});

const channelWords = (cs: readonly number[]) => (cs.length === 1 ? `channel ${cs[0]}` : `channels ${cs.slice(0, -1).join(', ')} and ${cs.at(-1)}`);

/** A device's page played, where it is an instrument with a voice; none otherwise. */
export function devicePlayable(page: DevicePage): Playable | undefined {
  // a device that renders its voices here plays them (decision 155): this computer's engines, or a device's voices
  if (rendersHere(driverFor(page))) return hostPlayable(page);
  // an instrument, or a device of light: playing it is how it is seen (decision 164)
  if (!deviceProbe.roles(page).some((r) => INSTRUMENTS.includes(r.role) || r.role === 'visual')) return undefined;
  const control = driverFor(page)?.remoteControl;
  const every = voicesOf(control, channelsSet(page));
  const voice = every.find((v) => v.id === chosen[page.name]) ?? every[0];
  // (a channel that plays another's instrument is played once its place is pressed, and not listed)
  const shared = sharedVoices(page);
  const voices = every.filter((v) => !shared.has(v.id) || v === voice);
  const driver = driverFor(page);
  const inside = driver && deviceGraph(driver);
  const placeOf = (v: DeviceVoice) => (inside ? rowOfVoice(inside, v) : v.part);
  if (!voice) return undefined;
  const takes = devices.takes(page);
  // where it has no port of its own, the cable it is reached through (decision 213)
  const reach = devices.reach(page, 'to');
  const note = [0x90, 60, 100];
  const notes = verdictFor('person', devices.impactOf(page, note).impact);
  const asked = !!allowed[page.name];
  const { lines: stands, part: on } = loadableReadiness({
    kind: page.title,
    midi: !!devices.midi,
    ...(takes ? { device: page.title } : {}),
    ...(page.port === undefined && driverFor(page)?.generic
      ? { away: `${devices.whyNot(page).replace(/^./, (c) => c.toUpperCase())}. Say on its page which port it is on, or cable it in the setup to a device that passes MIDI on.` }
      : {}),
    parts: [{ label: voice.label, channel: voice.channel, known: true, holds: true }],
    notes,
    asked,
  });
  const kept = !!reach?.notesOn && !reach.notesOn.includes(voice.channel);
  const part = kept ? undefined : on;
  const ready = !reach
    ? stands
    : [
        ...stands,
        kept
          ? { verdict: 'warn' as const, says: `${reach.at} passes the notes of ${channelWords(reach.notesOn!)} alone, not of channel ${voice.channel}.` }
          : { verdict: 'clear' as const, says: `Reached through ${reach.at}${reach.notesOn ? `, which passes the notes of ${channelWords(reach.notesOn)} alone` : ''}.` },
      ];
  // a track that passes its notes on: heard only on what its MIDI out reaches, said where the keys are
  const lines = voice.role === 'passed' && part !== undefined ? [...ready, { verdict: 'clear' as const, says: `Notes on ${voice.label} are ${voice.about}.` }] : ready;
  const pads =
    voice.role === 'drums' && voice.pads?.length ? drums.padsOf(page.name, voice).map((p) => ({ key: p.key, label: p.label, ...(p.name ? { name: p.name } : {}) })) : undefined;
  // the voice auto-play performs on (decision 160): this voice of it, its notes let through as its keys' are
  const port = control?.parts.find((p) => p.id === voice.part)?.port;
  const send = (d: readonly number[], at?: number) => void devices.play(page, [...d], at, 'person', asked, port);
  const target = part !== undefined ? voiceTargets(page).find((t) => t.id === `${page.name}#${voice.id}`) : undefined;
  const auto = target && { ...target, output: () => (devices.takes(page) ? { send: (d: number[], at?: number) => send(d, at) } : undefined) };
  return {
    lines,
    ...(auto ? { voice: auto } : {}),
    async fix(id) {
      if (id === FIX_CONNECT) return devices.connect();
      if (id === FIX_ALLOW && (await devices.allows(page, [note], 'person', `Play ${page.title}`))) allowed[page.name] = true;
    },
    choices: { label: 'Voice', options: voices.map((v) => ({ value: v.id, label: v.label })), value: voice.id, choose: (id) => void (chosen[page.name] = id) },
    parts: {
      now: placeOf(voice),
      choose: (id) => {
        const to = id === placeOf(voice) ? undefined : every.find((v) => placeOf(v) === id);
        if (to) chosen[page.name] = to.id;
      },
    },
    ...(part !== undefined
      ? {
          keys: {
            // pads from the kick's C1 up, a pitched voice two octaves from C3
            low: voice.role === 'drums' ? 36 : 48,
            high: voice.role === 'drums' ? 60 : 72,
            label: `${voice.label} of ${page.title}`,
            ...(pads ? { pads } : {}),
            send: (d: readonly number[]) => send([(d[0]! & 0xf0) | (voice.channel - 1), d[1]!, d[2]!]),
          },
        }
      : {}),
  };
}
