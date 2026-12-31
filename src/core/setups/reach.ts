/**
 * How MIDI gets to a device with no port of its own here, and back (decision 213): over a setup's cables, from a device
 * that has one. Each device on the way must be known to pass it, by its driver or its page, never taken to; one that
 * passes the notes of some of its channels alone (a Circuit Tracks' MIDI tracks) lets those through and nothing else.
 * Pure: a setup's graph comes in, the way goes out.
 */
import { COMPUTER, isHost, type DevicePage } from '../format/library';
import { anchorNamed, passes } from '../devices/jacks';
import { voicesOf } from '../devices/voices';
import type { Node, Wire } from './setup';

export interface Reach {
  /** The devices it passes, in order; one of them has the port here: the first on the way out, the last on the way in. */
  readonly past: readonly string[];
  /** The device whose port here carries it. */
  readonly by: string;
  /** The channels let through, 1 to 16, and only their notes; absent, everything. */
  readonly notesOn?: readonly number[];
  /** The last jack it leaves on the way there, or the first it enters on the way back, in words. */
  readonly at: string;
}

type Channels = (page: DevicePage) => Readonly<Record<string, number>>;

/** What a device lets through from one stream to another: all, the notes of some channels, or nothing known. */
function letThrough(n: Node, from: string | undefined, to: string | undefined, channels: Channels): 'all' | readonly number[] | undefined {
  if (!from || !to || !n.driver) return undefined;
  const { through, remoteControl } = n.driver;
  if ((through || n.jacks.some((j) => j.modes.some((m) => m.through?.length))) && passes(through ?? [], n.jacks, n.modes, from, to)) return 'all';
  const usb = n.jacks.some((j) => j.usb && from.startsWith(`${j.id}.`));
  const sent = usb && n.device ? voicesOf(remoteControl, channels(n.device)).filter((v) => v.sentTo === to) : [];
  return sent.length ? sent.map((v) => v.channel) : undefined;
}

/** Whether it is known which jack a cable is at on a device: its route names it, or no other there would do. */
function plain(n: Node | undefined, w: Wire, side: 'in' | 'out'): boolean {
  if (w.via === 'usb') return true;
  const fits = (n?.anchors ?? []).filter((a) => a.stream.signal === 'midi' && a.stream.direction === side && !a.jack.usb);
  const said = side === 'out' ? w.route?.out : w.route?.in;
  return said ? !!anchorNamed(fits, 'midi', side, said) : fits.length === 1;
}

/**
 * The shortest way MIDI goes from this computer `to` a device over a setup's cables, or `from` it to this computer: one
 * that lets everything through before one that doesn't. `here`: whether a device's MIDI port is plugged in; `failed`:
 * whether a wire was checked and nothing came through.
 */
export function reachOf(
  graph: { readonly nodes: readonly Node[]; readonly wires: readonly Wire[] },
  device: string,
  way: 'to' | 'from',
  here: (device: string) => boolean,
  channels: Channels = () => ({}),
  failed: (wire: Wire) => boolean = () => false,
): Reach | undefined {
  const node = new Map(graph.nodes.map((n) => [n.id, n]));
  const wires = graph.wires.filter(
    (w) =>
      w.signal === 'midi' &&
      !failed(w) &&
      (w.via === 'usb' ? here(isHost(w.from) ? w.to : w.from) : !isHost(w.from) && !isHost(w.to) && plain(node.get(w.from), w, 'out') && plain(node.get(w.to), w, 'in')),
  );
  const [start, end] = way === 'to' ? [COMPUTER, device] : [device, COMPUTER];
  interface Step {
    readonly path: readonly Wire[];
    readonly notesOn?: readonly number[];
  }
  const queue: Step[] = [{ path: [] }];
  let some: Step | undefined;
  let found: Step | undefined;
  const been = new Set<string>();
  while (queue.length && !found) {
    const step = queue.shift()!;
    const last = step.path.at(-1);
    const at = last?.to ?? start;
    if (last && at === end) {
      if (!step.notesOn) found = step;
      else some ??= step;
      continue;
    }
    for (const w of wires) {
      if (w.from !== at || step.path.some((p) => p.from === w.to)) continue;
      let notesOn = step.notesOn;
      if (last) {
        const lets = isHost(at) ? undefined : letThrough(node.get(at)!, last.in, w.out, channels);
        if (!lets) continue;
        if (lets !== 'all') notesOn = notesOn ? notesOn.filter((c) => lets.includes(c)) : lets;
        if (notesOn && !notesOn.length) continue;
      }
      // (each socket reached once, the shortest way first, for everything and for some channels each)
      const key = `${w.key} ${w.out} ${w.in} ${notesOn?.join(' ') ?? ''}`;
      if (been.has(key)) continue;
      been.add(key);
      queue.push({ path: [...step.path, w], ...(notesOn ? { notesOn } : {}) });
    }
  }
  const best = found ?? some;
  // (straight over its own port is no way past anything)
  if (!best || best.path.length < 2) return undefined;
  const past = best.path.slice(1).map((w) => w.from);
  const cable = way === 'to' ? best.path.at(-1)! : best.path[0]!;
  const [id, key] = way === 'to' ? [cable.from, cable.out] : [cable.to, cable.in];
  const jack = node.get(id)?.anchors.find((a) => a.key === key)?.jack.label;
  return { past, by: way === 'to' ? past[0]! : past.at(-1)!, at: `${node.get(id)?.title ?? id}${jack ? `’s ${jack}` : ''}`, ...(best.notesOn ? { notesOn: best.notesOn } : {}) };
}

/** Whether a message gets through a way there: everything, or the notes of the channels it lets through. */
export const getsThrough = (r: Pick<Reach, 'notesOn'>, data: ArrayLike<number>): boolean => {
  const kind = data[0]! & 0xf0;
  return !r.notesOn || ((kind === 0x90 || kind === 0x80) && r.notesOn.includes((data[0]! & 0x0f) + 1));
};
