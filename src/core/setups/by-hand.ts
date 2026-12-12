/**
 * What a setup needs of its devices that only their menus set (decision 153): a checklist to go through by hand. Each line
 * a device's setting nothing here can send or hear (a menu parameter, decision 074) and the value the setup needs of it:
 * a clock switch on along the clock's path (decision 080), a value that selects a jack's mode as the setup uses it
 * (decision 055), a value a load's preset holds. Each says how it stands: held where the device was read so, said where
 * the person said so, differs where either knows otherwise, unchecked where only the factory's value is assumed or
 * nothing is known. What the person says is kept in the device's state like any value (`said`), and its history keeps
 * it with when, for a problem looked into later. Pure: a graph, the states and the loads' plans come in, lines go out.
 */
import type { SetupClock } from '../format/library';
import type { ClockSwitch } from '../devices/clock';
import { valueWords, type DeviceParameter, type ParameterState, type Provenance } from '../devices/state';
import type { LoadPlan } from './loads';
import type { Node, Wire } from './setup';

/** How a line stands: read so, said so, known otherwise, or not known but as the factory leaves it. */
export type HandVerdict = 'held' | 'said' | 'differs' | 'unchecked';

export interface HandCheck {
  /** The device's node (its page's name). */
  readonly device: string;
  readonly title: string;
  readonly parameter: DeviceParameter;
  /** Where it is set on the device, as its driver says. */
  readonly where: string;
  /** The values the setup needs, both included. */
  readonly needs: readonly [number, number];
  /** What it needs, in words: "on", "2 ppqn", "Multi Track". */
  readonly needsWords: string;
  /** Why the setup needs it, each reason once. */
  readonly why: readonly string[];
  /** The value as known, and how; `assumed` where only the factory's is. */
  readonly known?: { readonly value: number; readonly how: Provenance; readonly at?: string };
  readonly verdict: HandVerdict;
}

const jackOf = (anchor: string | undefined): string | undefined => anchor?.split('.')[0];

/** The values in words: a choice's labels, a switch's on, else a range's numbers. */
function wordsOf(p: DeviceParameter, [lo, hi]: readonly [number, number]): string {
  if (p.domain.kind === 'choice') {
    const labels = p.domain.choices.filter((c) => c.from >= lo && c.from <= hi).map((c) => c.label);
    return labels.length ? labels.join(' or ') : `${lo}–${hi}`;
  }
  return lo === hi ? valueWords(p, lo) : `${valueWords(p, lo)}–${valueWords(p, hi)}`;
}

/** The checklist of what a setup needs set by hand on its devices, each device's lines in its driver's order. */
export function handChecks(
  graph: { readonly nodes: readonly Node[]; readonly wires: readonly Wire[] },
  clock: SetupClock | undefined,
  stateOf: (node: string) => ParameterState | undefined = () => undefined,
  plans: readonly LoadPlan[] = [],
): HandCheck[] {
  const needs = new Map<string, { node: Node; parameter: DeviceParameter; at: [number, number]; why: string[] }>();
  const need = (node: Node, id: string | undefined, at: readonly [number, number], why: string) => {
    const parameter = node.driver?.parameters?.find((p) => p.id === id);
    if (!parameter || parameter.address.kind !== 'menu') return;
    const key = `${node.id}\u0000${parameter.id}`;
    const was = needs.get(key);
    if (was) {
      // two reasons narrow what it may be
      was.at = [Math.max(was.at[0], at[0]), Math.min(was.at[1], at[1])];
      if (!was.why.includes(why)) was.why.push(why);
    } else needs.set(key, { node, parameter, at: [at[0], at[1]], why: [why] });
  };
  const onOf = (node: Node, sw: ClockSwitch | undefined, why: string) => sw && need(node, sw.parameter, sw.on, why);

  // the clock's path: the leader sends it, each device it reaches on a jack that takes it follows, and passes it on
  const nodeOf = (id: string) => graph.nodes.find((n) => n.id === id);
  const leader = clock && nodeOf(clock.leader);
  if (leader) {
    const reached = new Set([leader.id]);
    const queue: Node[] = [leader];
    while (queue.length) {
      const from = queue.shift()!;
      const sends = from.driver?.clock?.sends;
      const sending = from.id === leader.id || !!sends?.passes;
      if (!sending) continue;
      for (const w of graph.wires.filter((x) => x.from === from.id && x.signal === 'midi')) {
        if (sends && !sends.jacks.includes(jackOf(w.out) ?? '')) continue;
        const to = nodeOf(w.to);
        const takes = to?.driver?.clock?.takes;
        // back to the leader is a loop, the clock's paths' problem to say, not a switch to set
        if (!to || to.id === leader.id || !takes || !takes.jacks.includes(jackOf(w.in) ?? '')) continue;
        onOf(from, sends?.when, `sends the clock to ${to.title}`);
        onOf(to, takes.when, `follows ${from.title}’s clock`);
        if (!reached.has(to.id)) {
          reached.add(to.id);
          queue.push(to);
        }
      }
    }
  }

  // a jack's mode as the setup uses it, where a menu selects it
  for (const node of graph.nodes)
    for (const p of node.driver?.parameters ?? []) {
      if (p.address.kind !== 'menu') continue;
      for (const s of p.selects ?? []) {
        const jack = node.jacks.find((j) => j.id === s.jack);
        if (!jack) continue;
        const mode = node.modes[s.jack] ?? jack.modes[0]?.id;
        if (mode === s.mode) need(node, p.id, s.at, `${jack.label} is used as ${jack.modes.find((m) => m.id === mode)?.label ?? mode}`);
      }
    }

  // a load's preset holding a menu's value
  for (const plan of plans) {
    const node = nodeOf(plan.device);
    if (!node) continue;
    for (const c of plan.changes) if (c.parameter.address.kind === 'menu') need(node, c.parameter.id, [c.to, c.to], 'its load holds it');
    for (const id of plan.same) {
      const k = stateOf(node.id)?.values[id];
      if (k) need(node, id, [k.value, k.value], 'its load holds it');
    }
  }

  const order = (n: Node, p: DeviceParameter) => (n.driver?.parameters ?? []).indexOf(p);
  return [...needs.values()]
    .sort((a, b) => graph.nodes.indexOf(a.node) - graph.nodes.indexOf(b.node) || order(a.node, a.parameter) - order(b.node, b.parameter))
    .map(({ node, parameter, at, why }): HandCheck => {
      const k = stateOf(node.id)?.values[parameter.id];
      const known = k ? { value: k.value, how: k.how, at: k.at } : parameter.initial !== undefined ? { value: parameter.initial, how: 'assumed' as const } : undefined;
      const fits = !!known && known.value >= at[0] && known.value <= at[1];
      const verdict: HandVerdict = !known || known.how === 'assumed' ? 'unchecked' : !fits ? 'differs' : known.how === 'said' ? 'said' : 'held';
      return {
        device: node.id,
        title: node.title,
        parameter,
        where: parameter.address.kind === 'menu' ? parameter.address.where : '',
        needs: at,
        needsWords: wordsOf(parameter, at),
        why,
        ...(known ? { known } : {}),
        verdict,
      };
    });
}

/** The value to say a line is as the setup needs it: the first it takes. */
export const neededValue = (c: Pick<HandCheck, 'needs'>): number => c.needs[0];
