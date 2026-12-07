/**
 * Where a setup's clock goes (decision 080): from its leader over the wires that carry it to each device that follows,
 * a MIDI wire carrying it where its sender sends a clock from that jack (its own as leader, the one it follows where it
 * passes it on) or passes MIDI through from where it came in, a pulse wire where both ends agree on a rate. What stands
 * in the way said in words: a switch off or not known, a rate that differs, a tempo out of range, a second clock, a loop.
 * Pure: a graph, the devices' states and the setup's clock come in, wires and sentences go out.
 */

import { COMPUTER, type SetupClock } from '../format/library';
import { switchOn, pulseRate, valueOf, type ClockSwitch } from '../devices/clock';
import { modeOf } from '../devices/jacks';
import { valueWords, type DeviceParameter, type ParameterState } from '../devices/state';
import type { Node, Wire } from './setup';

/** A device that follows the clock, and the wire it comes in on. */
export interface Follows {
  readonly node: string;
  readonly wire: string;
}

export interface ClockPaths {
  /** The wires that carry the leader's clock, by key. */
  readonly carries: readonly string[];
  /** The nodes that follow it, each with the first wire it reached them on. */
  readonly follows: readonly Follows[];
  /** What stands in the way, in words, each once. */
  readonly problems: readonly string[];
}

const jackOf = (stream: string | undefined): string | undefined => stream?.split('.')[0];

/** Whether a switch is on, and words for when it isn't, naming its parameter's value and how it is known. */
function switched(node: Node, sw: ClockSwitch | undefined, state: ParameterState | undefined, what: string): { on: boolean; why?: string } {
  const params: readonly DeviceParameter[] = node.driver?.parameters ?? [];
  const on = switchOn(sw, params, state);
  if (on) return { on: true };
  const p = params.find((x) => x.id === sw?.parameter);
  const name = p?.name ?? sw?.parameter ?? what;
  if (on === undefined) return { on: false, why: `${node.title} ${what} only with ${name} set, and what it is set to isn't known: check it on the device` };
  const v = valueOf(params, state, sw!.parameter)!;
  const words = p ? valueWords(p, v.value) : String(v.value);
  return { on: false, why: `${node.title}'s ${name} is ${words}${v.how === 'assumed' ? ', as it leaves the factory' : ''}, so it ${what} no clock` };
}

/** Where a setup's clock goes from its leader, and what stands in its way. No clock: nothing carried, no problem. */
export function clockPaths(
  clock: SetupClock | undefined,
  graph: { readonly nodes: readonly Node[]; readonly wires: readonly Wire[] },
  stateOf: (node: string) => ParameterState | undefined = () => undefined,
): ClockPaths {
  if (!clock) return { carries: [], follows: [], problems: [] };
  const problems: string[] = [];
  const say = (s: string) => {
    if (!problems.includes(s)) problems.push(s);
  };
  const nodeOf = (id: string) => graph.nodes.find((n) => n.id === id);
  const leader = nodeOf(clock.leader);
  if (!leader) return { carries: [], follows: [], problems: [`The clock's leader, ${clock.leader.split('/').pop()}, isn't in this setup`] };
  const carries = new Set<string>();
  const follows: Follows[] = [];
  const why = new Map<string, string>();
  const note = (node: string, s: string) => {
    if (!why.has(node)) why.set(node, s);
  };
  const isFollowing = (id: string) => id === leader.id || follows.some((f) => f.node === id);

  /** MIDI passed through by a jack's mode (a MIDI Thru) carries whatever came in, followed or not. */
  const passedThrough = (node: Node, leaving: readonly Wire[], came: string | undefined): Wire[] => {
    if (!came) return [];
    const through = node.jacks.flatMap((j) => modeOf(j, node.modes[j.id]).through ?? []).filter((t) => t.from === came);
    return leaving.filter((w) => w.signal === 'midi' && through.some((t) => t.to === w.out));
  };

  /** The wires leaving a node with the clock: from its clock's jacks, and passed through from where it came in. */
  const sendFrom = (node: Node, following: boolean, came?: string): Wire[] => {
    const out: Wire[] = [];
    const leaving = graph.wires.filter((w) => w.from === node.id);
    // the computer sends a clock only as it leads: following, it sends none on (decision 080)
    if (node.id === COMPUTER) return node.id === leader.id ? leaving.filter((w) => w.signal === 'midi') : [];
    const c = node.driver?.clock;
    if (!following) return passedThrough(node, leaving, came);
    if (!node.driver) {
      note(node.id, `${node.title} has no driver, so how it passes a clock on isn't known`);
      return out;
    }
    const sends = c?.sends;
    if (sends && (node.id === leader.id || sends.passes)) {
      const s = switched(node, sends.when, stateOf(node.id), 'sends');
      if (s.on) out.push(...leaving.filter((w) => w.signal === 'midi' && sends.jacks.includes(jackOf(w.out) ?? '')));
      else if (s.why) {
        const onward = leaving.filter((w) => w.signal === 'midi' && sends.jacks.includes(jackOf(w.out) ?? ''));
        for (const w of onward) note(w.to, s.why);
        if (node.id === leader.id) say(s.why);
      }
    }
    for (const p of c?.pulses ?? [])
      if (node.driver.jacks?.find((j) => j.id === p.jack)?.modes.some((m) => m.streams.some((x) => x.signal === 'clock' && x.direction === 'out')))
        out.push(...leaving.filter((w) => w.signal === 'clock' && jackOf(w.out) === p.jack));
    return [...out, ...passedThrough(node, leaving, came)];
  };

  /** Whether a wire's receiver follows the clock it carries, else why not. */
  const takes = (w: Wire, from: Node): { follows: boolean; why?: string } => {
    const to = nodeOf(w.to);
    if (!to) return { follows: false };
    if (to.id === COMPUTER) return { follows: true };
    const c = to.driver?.clock;
    if (!to.driver) return { follows: false, why: `${to.title} has no driver, so whether it follows a clock isn't known` };
    if (w.signal === 'clock') {
      const mine = c?.pulses?.find((p) => p.jack === jackOf(w.in));
      const theirs = from.driver?.clock?.pulses?.find((p) => p.jack === jackOf(w.out));
      if (!mine) return { follows: false, why: `${to.title}'s driver says nothing of clock pulses on ${jackOf(w.in) ?? 'that jack'}` };
      const a = theirs ? pulseRate(theirs.rate, from.driver?.parameters ?? [], stateOf(from.id)) : undefined;
      const b = pulseRate(mine.rate, to.driver.parameters ?? [], stateOf(to.id));
      if (a === undefined || b === undefined) return { follows: false, why: `The pulses from ${from.title} to ${to.title}: a rate isn't known: check it on the device` };
      if (a !== b) return { follows: false, why: `${from.title} sends ${a} pulses a quarter note and ${to.title} takes ${b}, so it would run at ${a}/${b} of the tempo` };
      return { follows: true };
    }
    if (w.signal !== 'midi') return { follows: false };
    const t = c?.takes;
    if (!t) return { follows: false, why: `${to.title}'s driver says nothing of following a MIDI clock` };
    if (!t.jacks.includes(jackOf(w.in) ?? '')) return { follows: false, why: `${to.title} doesn't follow a clock on ${jackOf(w.in) ?? 'that jack'}` };
    const s = switched(to, t.when, stateOf(to.id), 'follows');
    return s.on ? { follows: true } : { follows: false, ...(s.why ? { why: s.why } : {}) };
  };

  const queue: { node: Node; following: boolean; came?: string }[] = [{ node: leader, following: true }];
  const seen = new Set<string>([`${leader.id}|`]);
  while (queue.length) {
    const { node, following, came } = queue.shift()!;
    for (const w of sendFrom(node, following, came)) {
      const to = nodeOf(w.to);
      if (!to) continue;
      carries.add(w.key);
      if (to.id === leader.id) {
        if (leader.id !== COMPUTER && w.signal === 'midi' && takes(w, node).follows) say(`The clock comes back into ${leader.title}, its leader, from ${node.title}: a loop`);
        continue;
      }
      const t = takes(w, node);
      if (t.follows && !isFollowing(to.id)) follows.push({ node: to.id, wire: w.key });
      else if (!t.follows && t.why) note(to.id, t.why);
      const key = `${to.id}|${t.follows ? '' : (w.in ?? '')}`;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ node: to, following: t.follows, ...(w.in ? { came: w.in } : {}) });
    }
  }

  // a device not following that sends its own clock into one that follows: two leaders
  for (const node of graph.nodes) {
    if (isFollowing(node.id) || node.id === COMPUTER || !node.driver?.clock?.sends) continue;
    const sends = node.driver.clock.sends;
    if (!switched(node, sends.when, stateOf(node.id), 'sends').on) continue;
    for (const w of graph.wires.filter((x) => x.from === node.id && x.signal === 'midi' && sends.jacks.includes(jackOf(x.out) ?? '')))
      if (isFollowing(w.to) && (w.to === COMPUTER || takes(w, node).follows))
        say(`${node.title} sends a clock of its own to ${nodeOf(w.to)?.title ?? w.to}, which follows ${leader.title}'s: two leaders`);
  }

  for (const id of clock.followers) {
    if (isFollowing(id)) continue;
    const n = nodeOf(id);
    const title = n?.title ?? id.split('/').pop()!;
    // one of the computer's own interfaces is a port of its node, not a node (decision 078)
    const port = Object.values(nodeOf(COMPUTER)?.ports ?? {}).find((p) => p.device === id);
    if (port) {
      say(`${port.title} is one of this computer's own interfaces: it takes no clock apart from it`);
      continue;
    }
    say(why.get(id) ?? (n ? `No wire carries the clock from ${leader.title} to ${title}` : `${title} follows the clock but isn't in this setup`));
  }

  if (clock.tempo !== undefined && leader.id === COMPUTER)
    for (const f of follows) {
      const n = nodeOf(f.node)!;
      const r = n.driver?.clock?.takes?.range;
      if (r && (clock.tempo < r[0] || clock.tempo > r[1])) say(`${n.title} follows a clock from ${r[0]} to ${r[1]} BPM, not ${clock.tempo}`);
    }

  return { carries: [...carries], follows, problems };
}

/** A node's part in a setup's clock, as its graph draws it (decision 095). */
export interface ClockRole {
  /** It leads; it follows, the clock reaching it; or it is chosen to follow and nothing reaches it. */
  readonly role: 'leads' | 'follows' | 'waits';
  /** Said on the node: `leads · 120 BPM`, `follows`, `no clock reaches it`. */
  readonly words: string;
}

/** Each node's part in a setup's clock, by id: the leader at a tempo where one is known, those it reaches, those it doesn't. */
export function clockRoles(clock: SetupClock | undefined, paths: ClockPaths, bpm?: number): Readonly<Record<string, ClockRole>> {
  if (!clock) return {};
  const roles: Record<string, ClockRole> = {};
  const tempo = bpm ?? clock.tempo;
  roles[clock.leader] = { role: 'leads', words: `leads${tempo !== undefined ? ` · ${Math.round(tempo * 10) / 10} BPM` : ''}` };
  for (const f of paths.follows) if (f.node !== clock.leader) roles[f.node] = { role: 'follows', words: 'follows' };
  for (const f of clock.followers) if (!roles[f]) roles[f] = { role: 'waits', words: 'no clock reaches it' };
  return roles;
}
