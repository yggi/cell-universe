// What a setup's Flow view reads of the app beyond its page (cell-universe#282): what passes on each device's USB now
// (the MIDI tab's traffic, decision 096), each open input's meters (the background recorder's, decision 110), what each
// part holds (074, 153), what the setup still needs set by hand (153), the soundcheck run last (097), the voices a
// performance plays on (141, 154). It only reads: nothing here sends or keeps anything.
import { handChecks, isHost, listenPath, partsHold, levelDb, SOUNDING_DB, type HandCheck, type Node, type PartHolds, type Passed, type SetupPage, type Wire } from '../../core';
import { background } from '../background.svelte';
import { devices } from '../devices.svelte';
import { channelsSet } from '../drivers/channels';
import { performing, type Performing } from '../perform.svelte';
import { setups } from '../setups.svelte';
import { soundcheck } from '../soundcheck.svelte';
import { states } from '../states.svelte';
import { traffic } from '../traffic.svelte';

/** When a message last passed each way on a device's MIDI ports, by its page. */
export function passedOf(device: string): Passed | undefined {
  void traffic.now;
  const page = devices.pages().find((p) => p.name === device);
  const found = page && devices.foundFor(page);
  if (!found) return undefined;
  const t = traffic.of(found);
  return { rx: t.rx.at, tx: t.tx.at };
}

/** Each open input's channels' peaks (0 to 1), by the device page it is: while the background recorder runs or previews. */
export function meters(): ReadonlyMap<string, readonly number[]> {
  const inputs = background.running?.inputs ?? background.previewing?.inputs ?? [];
  const out = new Map<string, readonly number[]>();
  inputs.forEach((input, k) => {
    const found = devices.audio.find((a) => a.input?.id === input.deviceId);
    const page = found && devices.pageForAudio(found);
    if (page) out.set(page.name, background.levels[k] ?? []);
  });
  return out;
}

/** Whether an input sounds now: a channel of it over `SOUNDING_DB`. */
export const sounds = (peaks: readonly number[] | undefined): boolean => !!peaks?.some((p) => levelDb(p) > SOUNDING_DB);

/** What each part of a device holds now, as its state knows. */
export function holdsOf(node: Node): PartHolds[] {
  return node.device && node.driver ? partsHold(node.driver, states.of(node.device), channelsSet(node.device)) : [];
}

/** The setup's checks by hand still open, by device: to check, or set otherwise than it needs. */
export function handOf(page: SetupPage | undefined, graph: { readonly nodes: readonly Node[]; readonly wires: readonly Wire[] }): ReadonlyMap<string, readonly HandCheck[]> {
  const out = new Map<string, HandCheck[]>();
  if (!page) return out;
  for (const c of handChecks(graph, page.clock, (d) => states.of({ name: d }), setups.plans(page)))
    if (c.verdict === 'unchecked' || c.verdict === 'differs') out.set(c.device, [...(out.get(c.device) ?? []), c]);
  return out;
}

/** The soundcheck run last, on the wire it was heard on first: its key and its finding in a line (`−18 dB · +20 ¢`). */
export function soundchecked(graph: {
  readonly nodes: readonly Node[];
  readonly wires: readonly Wire[];
}): { readonly wire: string; readonly words: string; readonly title: string } | undefined {
  const s = soundcheck.summary;
  const device = soundcheck.ran?.voice.device;
  if (!s || !device || !s.heard) return undefined;
  const from = graph.wires.filter((w) => w.signal === 'audio' && w.from === device).sort((a, b) => (a.via === b.via ? 0 : a.via === 'cable' ? -1 : 1));
  const path = from.map((w) => listenPath(graph.wires, w, graph.nodes)).find((p) => !!p);
  if (!path?.[0]) return undefined;
  const cents = s.cents ? ` · ${s.cents.mean >= 0 ? '+' : '−'}${Math.abs(Math.round(s.cents.mean))} ¢` : '';
  const db = `${s.peakDb < 0 ? '−' : ''}${Math.abs(Math.round(s.peakDb))} dB`;
  return {
    wire: path[0].key,
    words: `${db}${cents}`,
    title: `Soundcheck of ${soundcheck.ran!.voice.label}: ${s.heard} of ${s.notes} notes heard, peaking at ${db}${s.cents ? `, ${Math.round(s.cents.mean)} cents off on average` : ''}`,
  };
}

/** The voices a performance plays on now, by the node they are on: a device's page, or (none) this computer for an instrument of cells or this browser. */
export function performedOn(nodes: readonly Node[]): ReadonlyMap<string, readonly Performing[]> {
  const out = new Map<string, Performing[]>();
  if (!performing.key) return out;
  const computer = nodes.find((n) => isHost(n.id))?.id;
  for (const v of performing.voices) {
    const page = v.to.split('#')[0]!;
    const at = nodes.some((n) => n.id === page) ? page : computer;
    if (at) out.set(at, [...(out.get(at) ?? []), v]);
  }
  return out;
}

/** Follows the traffic while the view is open, so a lit wire fades without a message. */
export const watchTraffic = (): (() => void) => traffic.watch();
