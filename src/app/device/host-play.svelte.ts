// This computer played from its page (decisions 150 and 160): its keys with the voice they play chosen above them, its
// engines' voices first (cells' instruments, `hostVoices`), the devices' after, or passed on as the setup's patch crosses
// them (decision 106). An instrument of cells is played by hand on its live shell (`hands`), a device's voice sent its
// notes on its channel, a voice of drums as its pads; auto-play performs on the voice chosen, as any instrument's does.
// The browser's synth plays scores alone: it has no note held by hand.
import type { DevicePage } from '../../core';
import type { Playable } from '../contrib/types';
import { hands } from '../hands.svelte';
import { devices } from '../devices.svelte';
import { patchbay } from '../patch.svelte';
import { hostVoices, targets, type AuditionTarget } from '../targets.svelte';

/** The voice its keys play this visit, by its id; none passes them on as the patch says. */
let chosen = $state('');
const PATCH = '';

/** What its keys can play by hand: a cells instrument, or a device's voice it can reach; its own first. */
function voices(): AuditionTarget[] {
  const all = targets().filter((t) => t.role !== 'passed' && !t.shares && (t.cells || (t.kind === 'midi' && t.channel && t.output?.())));
  const own = hostVoices(all);
  return [...own, ...all.filter((t) => !own.includes(t))];
}

/** Its keys' sender for a voice: cells' shell, a device's channel, else the patch's crossing. */
function sender(page: DevicePage, t: AuditionTarget | undefined): (data: readonly number[]) => void {
  if (!t) return (data) => devices.fromSurface(data);
  if (t.cells) return (data) => hands.send(page.name, t, data, undefined);
  return (data) => t.output?.()?.send([(data[0]! & 0xf0) | (t.channel! - 1), data[1]!, data[2]!]);
}

export function hostPlayable(page: DevicePage): Playable {
  const all = voices();
  const target = all.find((t) => t.id === chosen);
  const pads = target?.role === 'drums' ? target.voice?.pads : undefined;
  const says = target
    ? (target.about ?? (target.cells ? `${target.label}, rendered here and heard on its output.` : `${target.group}'s ${target.label}, on channel ${target.channel}.`))
    : patchbay.keysCrossed()
      ? 'Played into the devices the patch crosses them to, with the mouse or a finger.'
      : 'The patch crosses them to nothing: choose a voice, or cross Keys to a device in a setup’s patch.';
  return {
    lines: [{ verdict: target || patchbay.keysCrossed() ? 'clear' : 'look', says }],
    fix: () => undefined,
    choices: {
      label: "What this computer's keys play",
      options: [{ value: PATCH, label: 'what the patch crosses them to' }, ...all.map((t) => ({ value: t.id, label: `${t.label} · ${t.group}` }))],
      value: target?.id ?? PATCH,
      choose: (id) => void (chosen = id),
      list: true,
    },
    keys: {
      low: 48,
      high: 72,
      label: "This computer's keys",
      send: sender(page, target),
      ...(pads?.length ? { pads: pads.map((p) => ({ key: p.key, label: p.label })) } : {}),
    },
    ...(target ? { voice: target } : {}),
  };
}
