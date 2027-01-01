// A Circuit Tracks patch played from its page (decision 123): the device plugged in, the patch in one of its synths'
// working memory, notes allowed; what its synths play read on its own as the page opens, without a question (a read);
// each fix the page's own (MIDI connected, the synths read, the patch loaded as its Load into Synth does, notes allowed
// this visit), and once they hold, keys on the synth that holds it, on that synth's channel,
// and that synth as the voice their auto-play performs on (decision 125). Or played by this computer, the patch written as
// an instrument of cells (decision 226): what its page opens on while no Circuit Tracks is plugged in.
import { converterOf, FIX_ALLOW, FIX_CONNECT, FIX_READ, loadOf, loadableReadiness, patchOf, type ItemPage } from '../../../core';
import type { Playable } from '../../contrib/types';
import { devices } from '../../devices.svelte';
import { cellsTarget } from '../../auditions.svelte';
import { hands } from '../../hands.svelte';
import { voiceTargets } from '../../device-targets';
import { verdictFor } from '../../impacts.svelte';
import { channelsFor, memory, onlineCircuits, type Synth } from './memory.svelte';

/** The keys shown: two octaves from C3, where a patch of either synth sounds as made. */
const LOW = 48;
const HIGH = 72;

/** The devices notes were allowed to this visit, where the person's allowance asks first. */
const allowed = $state<Record<string, true>>({});

/** Where a patch page is played this visit, where the person chose: this computer, or the device. */
let where = $state<'here' | 'device' | undefined>();

const nameOf = (body: Uint8Array | null) => {
  const p = body && patchOf(body);
  return p && !('problem' in p) ? p.name : undefined;
};

/** A patch page played, its body as the page's editor stands (a draft, else its file). */
export function patchPlayable(page: ItemPage, body: () => Promise<Uint8Array | null>): Playable {
  const device = onlineCircuits()[0];
  // (a patch page with no file of its own has nothing to write as cells)
  const choices = converterOf(page) && {
    label: 'Played by',
    options: [
      { value: 'here', label: 'This computer' },
      { value: 'device', label: device?.title ?? 'Circuit Tracks' },
    ],
    value: where ?? (device ? 'device' : 'here'),
    choose: (v: string) => {
      where = v === 'here' ? 'here' : 'device';
      hands.close(page.name);
    },
  };
  if (choices?.value === 'here') {
    const voice = cellsTarget(page);
    return {
      lines: [{ verdict: 'clear', says: 'Played by cells on this computer, an approximation: what it leaves out is said below.' }],
      fix: () => {},
      keys: { low: LOW, high: HIGH, label: `${page.title} on this computer`, send: (d) => hands.send(page.name, voice, d, undefined) },
      voice,
      choices,
    };
  }
  const synths = device ? memory.of(device).synths : undefined;
  // what its synths play, read without asking (a read changes nothing): once a visit, after this is drawn
  if (device && synths?.some((s) => !s.body)) queueMicrotask(() => memory.look(device));
  const channels = device ? channelsFor(device) : {};
  const parts = ([0, 1] as const).map((i) => {
    const s = synths?.[i];
    const playing = nameOf(s?.body ?? null);
    return {
      label: `Synth ${i + 1}`,
      channel: channels[`synth${i + 1}`] ?? i + 1,
      known: !!s?.body,
      holds: s?.item === page.name,
      ...(s?.edited ? { edited: true } : {}),
      ...(playing ? { playing } : {}),
    };
  });
  const note = [0x90, 60, 100];
  const notes = device ? verdictFor('person', devices.impactOf(device, note).impact) : 'do';
  const asked = !!device && !!allowed[device.name];
  const { lines, part } = loadableReadiness({
    kind: 'Circuit Tracks',
    midi: !!devices.midi,
    ...(device ? { device: device.title } : {}),
    parts,
    notes,
    asked,
  });
  const at = part !== undefined ? parts[part] : undefined;
  const send = (d: readonly number[], when?: number) => devices.play(device!, [...d], when, 'person', asked);
  // (the synth's voice, its notes let through as its keys' are: auto-play performs on it alone, decision 125)
  const target = device && part !== undefined ? voiceTargets(device).find((t) => t.id === `${device.name}#synth${part + 1}`) : undefined;
  const voice = target && { ...target, output: () => (devices.foundFor(device!)?.output ? { send: (d: number[], when?: number) => void send(d, when) } : undefined) };
  return {
    lines,
    ...(choices ? { choices } : {}),
    async fix(id) {
      if (id === FIX_CONNECT) return devices.connect();
      if (!device) return;
      if (id === FIX_READ) return memory.read(device);
      if (id === FIX_ALLOW) {
        if (await devices.allows(device, [note], 'person', `Play ${page.title} on ${device.title}`)) allowed[device.name] = true;
        return;
      }
      const synth = loadOf(id);
      if (synth !== 0 && synth !== 1) return;
      const b = await body();
      if (!b) throw new Error(`${page.title} isn’t a patch the Circuit Tracks reads.`);
      return memory.load(device, synth as Synth, b, page);
    },
    ...(device && at
      ? {
          keys: {
            low: LOW,
            high: HIGH,
            label: `${page.title} on ${at.label}`,
            send: (d: readonly number[]) => void send([(d[0]! & 0xf0) | (at.channel - 1), d[1]!, d[2]!]),
          },
          ...(voice ? { voice } : {}),
        }
      : {}),
  };
}
