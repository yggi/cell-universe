// A sequence played on the app's clock (decision 063): an agent's steps checked and planned by core, the person asked
// once, first, for whatever is past the actor's free impacts (decisions 022 and 073), then each MIDI message sent at its time by Web MIDI's
// own timestamp, each slot played and each take started and stopped by a timer on the same clock. What a step needs that
// isn't there (a device unplugged, an input refused) stops it before anything is sent.
import {
  controlsOn,
  driverFor,
  IMPACT_WORDS,
  isSlot,
  learnedControls,
  midiPartsOf,
  slotName,
  planSequence,
  type DevicePage,
  type SequenceDevice,
  type SequencePlan,
  type SequenceStep,
} from '../core';
import type { By } from './changes.svelte';
import { devices } from './devices.svelte';
import { dialogs } from './dialogs.svelte';
import { channelsSet } from './drivers/channels';
import { unasked } from './kept';
import { allowanceOf } from './impacts.svelte';
import { notify } from './notify.svelte';
import { recorder } from './record.svelte';
import { session } from './session.svelte';

/** How far ahead of its first step a sequence is scheduled, so the first message isn't late. */
export const LEAD_MS = 150;

/** A promise's value or its error in words, never a rejection: a step that fails is a problem said, not a sequence left hanging. */
const settled = <T>(p: Promise<T>): Promise<{ readonly value: T } | { readonly error: string }> =>
  p.then(
    (value) => ({ value }),
    (e: unknown) => ({ error: e instanceof Error ? e.message : String(e) }),
  );

export interface Played {
  /** What was done, in order, each at its time from the start. */
  readonly done: readonly { readonly at: number; readonly what: string }[];
  /** The takes recorded, by their pages' names. */
  readonly takes: readonly string[];
  readonly problems: readonly string[];
}

/** A device's page by its name or its title, in any case. */
export const deviceNamed = (name: string): DevicePage | undefined => {
  const n = name.replace(/\.md$/, '');
  const p = session.library?.pages.get(n);
  if (p?.kind === 'device') return p;
  const l = n.trim().toLowerCase();
  return devices.pages().find((d) => d.name.toLowerCase() === l || d.title.toLowerCase() === l);
};

/**
 * What core knows of a device for a plan, on the channels set here: its driver's parts and controls, and the controls the
 * person learned on its page (decision 027), which a device with no driver here has alone; or why it can't play now.
 */
export function infoOf(name: string): SequenceDevice | string {
  const page = deviceNamed(name);
  if (!page) return `No device ${name} (the devices tool lists them)`;
  const driver = driverFor(page);
  const learned = learnedControls(page.meta, channelsSet(page));
  if (!driver && !learned.length) return `${page.title}'s driver ${page.driver} isn't in this app, and no control was learned on its page`;
  const channels = driver ? channelsSet(page) : {};
  const store = driver?.samples;
  const input = devices.audioFor(page)?.input?.id;
  return {
    title: page.title,
    parts: driver ? midiPartsOf(driver).map((p) => ({ id: p.id, label: p.label, channel: channels[p.id] ?? p.channel })) : [],
    controls: [...(driver ? controlsOn(driver, channels) : []), ...learned],
    classes: devices.classesOf(page),
    ...(store?.audition
      ? {
          plays: (slot: string) => {
            const s = /^\d+$/.test(slot) ? slotName(store, Number(slot)) : slot;
            return isSlot(store, s) ? s : undefined;
          },
        }
      : {}),
    ...(input ? { input } : {}),
  };
}

/** A sequence checked against the devices here: planned, or what is wrong with it. */
export function planHere(steps: readonly SequenceStep[], by: By): SequencePlan | { readonly problem: string } {
  if (!session.library) return { problem: 'The library isn’t open in the app yet' };
  const plan = planSequence(steps, infoOf, allowanceOf(by));
  if ('problem' in plan) return plan;
  for (const e of plan.events) {
    if (e.kind === 'record') continue;
    const page = deviceNamed(e.device)!;
    if (e.kind === 'midi' && !devices.foundFor(page)?.output) return { problem: `${page.title} isn’t plugged in, or MIDI isn’t allowed in this tab yet` };
  }
  return plan;
}

/**
 * A plan played, from the time `startAt` gives on `performance.now()`'s clock where given (a bar of the clock's grid): asked first where an impact is past the actor's free ones (once, for the whole; decision 073), then run to its end. `working` is told each
 * step as it happens. Throws when the person says no or something it needs isn't there; what was done is said.
 */
export async function playPlan(plan: SequencePlan, by: By, working: (text: string) => void = () => {}, startAt?: () => number): Promise<Played> {
  // what the person said never to be asked again stands for the person alone; an agent's questions follow its allowance
  const quiet = by === 'person' ? unasked() : [];
  // one input for every take, said before anything is asked
  const records = plan.events.filter((e) => e.kind === 'record');
  const input = records.find((e) => e.input)?.input;
  if (records.some((e) => (e.input ?? '') !== (input ?? ''))) throw new Error('One sequence records from one input.');
  if (records.length && recorder.mode !== 'preview') throw new Error('The person is recording in Record (armed or taking a take): a sequence’s take waits until they stop.');
  const asks = plan.asks.filter((a) => !quiet.includes(a.id));
  if (asks.length) {
    working('Waiting for the person to answer in the app…');
    const yes = await dialogs.ask({
      title: by === 'agent' ? 'The agent asks to play a sequence' : 'Play the sequence?',
      body: `${asks.map((a) => `${deviceNamed(a.device)?.title ?? a.device}, ${IMPACT_WORDS[a.impact].label.toLowerCase()}: ${a.says}`).join(' ')} It runs ${(plan.length / 1000).toFixed(1)} s, and asks this once for all of it.`,
      list: plan.events.filter((e) => e.asked).map((e) => `${(e.at / 1000).toFixed(2)} s · ${e.what}`),
      confirm: 'Play it',
      danger: true,
    });
    if (!yes) throw new Error('The person said no: nothing was sent.');
  }
  // the input the takes need, opened before the clock starts
  const restore = records.length ? await recorder.openOn(input ? (devices.audioFor(deviceNamed(input)!)?.input?.id ?? '') : '') : undefined;

  const done: { at: number; what: string }[] = [];
  const takes: string[] = [];
  const problems: string[] = [];
  // (on the clock's grid, its next bar's start once the person has answered, decision 106; else a moment from now)
  const t0 = Math.max(startAt?.() ?? 0, performance.now() + LEAD_MS);
  const timers: ReturnType<typeof setTimeout>[] = [];
  const later = (at: number, run: () => void) => timers.push(setTimeout(run, Math.max(0, t0 + at - performance.now())));
  const waits: Promise<void>[] = [];
  notify(`${by === 'agent' ? 'The agent is playing' : 'Playing'} a sequence of ${(plan.length / 1000).toFixed(1)} s.`, 'info');
  for (const e of plan.events) {
    if (e.kind === 'midi') {
      const page = deviceNamed(e.device)!;
      if (devices.play(page, e.data, t0 + e.at, by, true)) done.push({ at: e.at, what: e.what });
      else problems.push(`${(e.at / 1000).toFixed(2)} s: ${e.what} wasn’t sent: ${page.title} went away, or its allowance changed`);
      later(e.at, () => working(`${(e.at / 1000).toFixed(1)} s: ${e.what}`));
    } else if (e.kind === 'slot') {
      const page = deviceNamed(e.device)!;
      waits.push(
        new Promise((resolve) =>
          later(e.at, () =>
            settled(devices.audition(page, e.slot, by)).then((r) => {
              const problem = 'error' in r ? r.error : r.value;
              if (problem) problems.push(`${(e.at / 1000).toFixed(2)} s: ${e.what}: ${problem}`);
              else done.push({ at: e.at, what: e.what });
              resolve();
            }),
          ),
        ),
      );
    } else {
      waits.push(
        new Promise((resolve) =>
          later(e.at, () => {
            const failed = (why: string) => {
              problems.push(`${(e.at / 1000).toFixed(2)} s: ${e.what} wasn’t kept: ${why}`);
              resolve();
            };
            let stop: () => Promise<string | undefined>;
            try {
              stop = recorder.takeFor(e.length, by);
            } catch (err) {
              return failed(err instanceof Error ? err.message : String(err));
            }
            working(`${(e.at / 1000).toFixed(1)} s: recording ${e.what}`);
            later(e.at + e.length, () =>
              settled(stop()).then((r) => {
                if ('error' in r) return failed(r.error);
                if (!r.value) return failed(recorder.error || 'the take was empty');
                takes.push(r.value);
                done.push({ at: e.at, what: `${e.what}, kept as ${r.value}` });
                resolve();
              }),
            );
          }),
        ),
      );
    }
  }
  try {
    await new Promise((r) => later(plan.length + 20, () => r(undefined)));
    await Promise.all(waits);
  } finally {
    timers.forEach(clearTimeout);
    await restore?.();
  }
  done.sort((a, b) => a.at - b.at);
  return { done, takes, problems };
}
