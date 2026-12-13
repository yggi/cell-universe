/**
 * A device's roles (decision 102): what it does with audio, events and light, several at once (the EP-133 is a
 * sampler, a sequencer, a control and an interface). Each role is found where its driver says what it needs: a voice
 * not only its samples, a sample store, a mixer or a mix, an effect or a passage from an audio jack in to one out, a
 * clock it follows, a USB audio interface, a MIDI out, a recorder (decision 142), its light (decision 164); else said by the person, or found by the device probe (decision 101). A role keeps why
 * it is held, so a page can say it and a missing fact shows. They are the library's kinds (decision 012) one level up:
 * an instrument (a synthesizer, a sampler, an acoustic) turns events into sound, an effect audio into audio, a
 * sequencer holds its events and plays them. Pure.
 */
import { DEVICE_ROLES, type DeviceRole } from '../format/library';
import type { Driver } from './driver';
import { RECORDS_INTO_LIBRARY } from './flows';
import { voicesOf } from './voices';

/** The roles, the format's words (`roles` on a device page). */
export const ROLES = DEVICE_ROLES;
export type Role = DeviceRole;

/** Each role in a line: what it does, as the owner said it (2026-12-08). */
export const ROLE_WORDS: Readonly<Record<Role, { readonly label: string; readonly says: string }>> = {
  synthesizer: { label: 'Synthesizer', says: 'an instrument: makes audio from events by its engines' },
  sampler: { label: 'Sampler', says: 'an instrument: makes audio from events by recordings it holds' },
  acoustic: { label: 'Acoustic', says: 'an instrument: makes sound in the air from events, heard by a microphone' },
  sequencer: { label: 'Sequencer', says: 'holds events of its own and plays them on its own, following a clock and its run' },
  effect: { label: 'Effect', says: 'takes audio in and sends it out changed' },
  mixer: { label: 'Mixer', says: 'takes several audio inputs to several outputs, its routing controlled' },
  interface: { label: 'Interface', says: 'turns audio into data for a computer, and back' },
  recorder: { label: 'Recorder', says: 'records audio onboard' },
  control: { label: 'Control', says: 'sends events that play or set other devices' },
  visual: { label: 'Visual', says: 'makes light from events: lamps, or pads lit in colours' },
};

/** The instruments: the roles that make sound from events, played by their notes alike (the probe, the soundcheck). */
export const INSTRUMENTS: readonly Role[] = ['synthesizer', 'sampler', 'acoustic'];
export const isInstrument = (r: Role): boolean => INSTRUMENTS.includes(r);

/** Where a role was found: the driver's facts, the person's word, or the device probe. */
export type RoleSource = 'driver' | 'said' | 'probed';

export interface HeldRole {
  readonly role: Role;
  readonly from: RoleSource;
  /** Why, in words: the fact it was found by. */
  readonly why: string;
}

/** The roles a driver's facts show, each with the fact. */
export function driverRoles(d: Driver): HeldRole[] {
  const out: HeldRole[] = [];
  const add = (role: Role, why: string) => out.some((r) => r.role === role) || out.push({ role, from: 'driver', why });
  const streams = (d.jacks ?? []).flatMap((j) => j.modes.flatMap((m) => m.streams.map((s) => ({ jack: j, s }))));
  const outer = streams.filter((x) => !x.jack.usb);
  const voices = voicesOf(d.remoteControl, {}).filter((v) => v.role !== 'passed');

  // a voice is a synthesizer's unless the device holds samples and hosts no engine: then its voices play its samples
  // a device whose voices only light it (decision 164) is no synthesizer: it has light and no audio out
  const lightOnly = !!d.light && !streams.some((x) => x.s.signal === 'audio' && x.s.direction === 'out');
  if (voices.length && !lightOnly && (d.engines.length || !d.samples)) add('synthesizer', `its ${voices.length === 1 ? 'voice' : `${voices.length} voices`}`);
  if (d.samples) add('sampler', 'its sample slots');
  if (d.clock?.takes) add('sequencer', 'it follows a clock and its run');
  // audio in to audio out through it, one in at most: an effect; several ins to several outs, a mixer
  const passes = (d.through ?? []).filter((t) => t.from.includes('.audio.in') && t.to.includes('.audio.out') && !/^usb\./.test(t.from) && !/^usb\./.test(t.to));
  const ins = new Set(passes.map((t) => t.from));
  const outs = new Set(passes.map((t) => t.to));
  if (d.mixer) add('mixer', 'its mixer, set over MIDI');
  else if (d.mix) add('mixer', `its mix of ${d.mix.tracks.length} tracks to its outputs`);
  else if (ins.size > 1 && outs.size > 1) add('mixer', `${ins.size} audio inputs to ${outs.size} outputs`);
  // an effect an input passes through (decision 142), else one audio input passing to its outputs
  const effect = d.effects?.[0];
  if (effect) add('effect', `its ${effect.label}, an audio input through it to ${effect.to.length === 1 ? 'an output' : 'its outputs'}`);
  else if (ins.size === 1) add('effect', 'an audio input passing to its outputs');
  const usbAudio = streams.some((x) => x.jack.usb && x.s.signal === 'audio');
  if (d.recordTracks || (d.audio?.length && usbAudio)) add('interface', 'its USB audio');
  if (d.unclaimed?.audio) add('interface', 'its own audio interfaces');
  if (outer.some((x) => x.s.signal === 'midi' && x.s.direction === 'out') || streams.some((x) => x.jack.usb && x.s.signal === 'midi' && x.s.direction === 'out'))
    add('control', 'a MIDI out');
  if (d.light) add('visual', d.light.what);
  if (d.recorder)
    add(
      'recorder',
      d.recorder.onto === RECORDS_INTO_LIBRARY
        ? 'it records takes into the library'
        : `it records ${d.recorder.tracks ?? 'its'} tracks onto its ${d.jacks?.find((j) => j.id === d.recorder!.onto)?.label ?? d.recorder.onto}`,
    );
  return out.sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
}

/** A device's roles: its driver's, then the person's word for those its driver doesn't show, then the probe's. */
export function rolesOf(d: Driver | undefined, said: readonly Role[] = [], probed: readonly Role[] = []): HeldRole[] {
  const out = d ? driverRoles(d) : [];
  for (const role of said) if (!out.some((r) => r.role === role)) out.push({ role, from: 'said', why: 'the person said so' });
  for (const role of probed) if (!out.some((r) => r.role === role)) out.push({ role, from: 'probed', why: 'the device probe found it' });
  return out.sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
}

/** A role with its article, as a sentence says it: `an effect`, `a mixer`. */
export const aRole = (r: Role): string => `${/^[aeiou]/.test(r) ? 'an' : 'a'} ${r}`;

export const isRole = (v: unknown): v is Role => typeof v === 'string' && (ROLES as readonly string[]).includes(v);
