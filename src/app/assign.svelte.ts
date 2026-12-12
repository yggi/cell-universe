// Values assigned to a device's parameters as one (decision 153, the agent's `device_assign`): planned against its state
// as a diff (decision 074), asked of the person once with what each changes from and to, judged by the actor's
// allowance as every message is (decision 073), sent, and undone as one: Undo sends back what was known before, a
// recall's program first. What only the device's menu sets is said back, to set by hand; what was not known before has
// no way back, and the question says so. Values said (what the person says a setting is) send nothing.
import { IMPACT_WORDS, assignmentPlan, mostOf, valueWords, type Actor, type DevicePage, type DeviceParameter } from '../core';
import { changes, undoAction } from './changes.svelte';
import { devices } from './devices.svelte';
import { dialogs } from './dialogs.svelte';
import { channelsSet } from './drivers/channels';
import { verdictFor } from './impacts.svelte';
import { notify } from './notify.svelte';
import { parametersOf, states } from './states.svelte';

export interface Assigned {
  /** What was done, in words. */
  readonly said: string;
  readonly sent: readonly string[];
  readonly same: readonly string[];
  /** Menu settings it can't send: for the person to set on the device. */
  readonly byHand: readonly string[];
  /** Set with nothing known before: no way back. */
  readonly unknown: readonly string[];
  readonly undo?: number;
}

const name = (ps: readonly DeviceParameter[], id: string) => ps.find((p) => p.id === id)?.name ?? id;

/** Values a device's parameters are said to have by the person (nothing sent): kept in its state, with when. */
export function sayValues(page: DevicePage, values: Readonly<Record<string, number>>): string {
  const ps = parametersOf(page);
  states.know(page, values, 'said');
  const said = Object.entries(values).flatMap(([id, v]) => {
    const p = ps.find((x) => x.id === id);
    return p ? [`${p.name} ${valueWords(p, v)}`] : [];
  });
  return `${page.title}: said ${said.join(', ') || 'nothing it has'}; nothing was sent.`;
}

/** Values sent to a device's parameters as one, asked once, undone as one; a string where nothing was sent, saying why. */
export async function assignValues(page: DevicePage, values: Readonly<Record<string, number>>, by: Actor = 'person'): Promise<Assigned | string> {
  const ps = parametersOf(page);
  const plan = assignmentPlan(states.of(page), ps, values, channelsSet(page));
  const sendable = plan.changes.filter((c) => c.parameter.address.kind !== 'menu');
  const byHand = plan.unsendable.map((id) => name(ps, id));
  if (!sendable.length)
    return `Nothing to send to ${page.title}${plan.same.length ? `: ${plan.same.length} already as given` : ''}${byHand.length ? `; to set by hand on it: ${byHand.join(', ')}` : ''}.`;
  if (!devices.foundFor(page)) return `${page.title} is not plugged in: nothing sent.`;
  const impact = mostOf(plan.messages.map((m) => devices.impactOf(page, m).impact));
  if (verdictFor(by, impact) === 'never')
    return `Not sent: ${IMPACT_WORDS[impact].label.toLowerCase()} is past what Settings → Acting on devices allows ${by === 'agent' ? 'an agent' : 'you'} here.`;
  const says = [
    ...new Set(
      plan.messages.flatMap((m) =>
        devices
          .impactOf(page, m)
          .classes.filter((c) => c.impact === impact)
          .map((c) => c.says),
      ),
    ),
  ].join(' ');
  const yes = await dialogs.ask({
    title: `Set ${sendable.length} value${sendable.length === 1 ? '' : 's'} on ${page.title}?`,
    body: `${by === 'agent' ? 'The agent asks to set them. ' : ''}It is ${IMPACT_WORDS[impact].label.toLowerCase()}.${says ? ` ${says}` : ''} One Undo sends back what was known before${plan.unknown.length ? `, except where nothing was known` : ''}.`,
    list: sendable.map((c) => `${c.parameter.name}: ${c.from ? `${valueWords(c.parameter, c.from.value)} (${c.from.how}) → ` : 'not known → '}${valueWords(c.parameter, c.to)}`),
    confirm: 'Set',
    danger: impact !== 'parameter' && impact !== 'toggle' && impact !== 'trigger',
  });
  if (!yes) return 'Not sent: the person said no.';
  for (const m of plan.messages) if (!devices.play(page, m, undefined, by, true)) return `Stopped: ${page.title} refused or went away.`;
  const back = plan.back;
  const said = `Set ${sendable.map((c) => `${c.parameter.name} ${valueWords(c.parameter, c.to)}`).join(', ')} on ${page.title}.${byHand.length ? ` To set by hand on it: ${byHand.join(', ')}.` : ''}`;
  const c = Object.keys(back).length
    ? changes.device(
        said,
        () => {
          const undo = assignmentPlan(states.of(page), ps, back, channelsSet(page));
          for (const m of undo.messages) if (!devices.play(page, m, undefined, 'person', true)) throw new Error(`${page.title} is not plugged in.`);
        },
        by === 'agent' ? 'agent' : 'person',
      )
    : null;
  notify(said, 'ok', c ? undoAction(() => c.id) : undefined);
  return {
    said,
    sent: sendable.map((x) => x.parameter.id),
    same: plan.same,
    byHand: plan.unsendable,
    unknown: plan.unknown,
    ...(c ? { undo: c.id } : {}),
  };
}
