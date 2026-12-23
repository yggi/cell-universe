// A setup's chains run (decision 133, #202 rung 5): while the app runs on a patch, each crossing into a page of cells is
// followed to its instrument, and the notes its head plays (a device's, or this computer's keys) on the channels it takes
// are pressed into the instrument on cells' live shell, through its processor where it has one: the processor's own piece,
// the keys held its `&held` or `&in` (#272), as the instrument's own keys go through it by hand (decision 131). One shell
// plays at a time, the instrument's whose key was struck last.
import {
  CELLS_ENGINE,
  chainsOf,
  chainWords,
  eventEngineOf,
  isHost,
  endTitle,
  isItem,
  parametersOf,
  takesChannel,
  type Chain,
  type DevicePage,
  type EndKind,
  type ItemPage,
  type LiveProcessor,
  type PatchRoute,
} from '../core';
import { cellsTarget, processorText } from './auditions.svelte';
import { instrumentText } from '../core/cells/through';
import { keysOut, type KeysOut } from './keys-out';
import { devices } from './devices.svelte';
import { hands } from './hands.svelte';
import { HOST_PAGE } from './host-page';
import { instrument } from './instrument.svelte';
import { session } from './session.svelte';

const pageOf = (name: string) => session.library?.pages.get(name);

/** What an end of a patch is: a device, a page of cells the notes go into, or something else. */
export function endKind(name: string): EndKind {
  if (isHost(name)) return 'device';
  const p = pageOf(name);
  if (!p) return 'missing';
  if (p.kind === 'device') return 'device';
  // a page of cells is a voice of this computer's cells engine (decision 149): a processor passes notes on, an instrument plays them
  const voice = isItem(p) ? CELLS_ENGINE.voice?.(p) : undefined;
  if (voice === 'passed' || runsHere(name)) return 'processor';
  if (voice) return 'instrument';
  return 'other';
}

export const titleOf = (name: string) => endTitle(name, (n) => pageOf(n)?.title);

/** A processor page that runs here, note for note (decision 183): an event engine's with no cells piece, an autochord. */
function liveEngine(name: string) {
  const p = pageOf(name);
  const engine = p && isItem(p) && p.kind === 'processor' && p.stream === 'events' ? eventEngineOf(p.engine) : undefined;
  return engine?.live && !engine.piece && p ? { engine, live: engine.live, meta: p.meta } : undefined;
}
export const runsHere = (name: string): boolean => !!liveEngine(name);

/** A run of a processor page that runs here, from its parameters as the page sets them. */
const liveRun = (name: string): LiveProcessor | undefined => {
  const e = liveEngine(name);
  return e && e.live(parametersOf(e.engine, e.meta));
};

/** A patch's chains and what stops one, its pages titled. */
export const chainsIn = (patch: readonly PatchRoute[]) => chainsOf(patch, endKind, titleOf, runsHere);

/** The processor of cells a chain's notes go through into its instrument, where one does: its last, as the instrument's keys do. */
const cellsThrough = (c: Chain): string | undefined => [...(c.through ?? [])].reverse().find((t) => !runsHere(t));

/**
 * A note through a chain's processors that run here, in their order (decision 183): each takes what the one before gave,
 * the chord an autochord gives into the next; MIDI bytes in, MIDI bytes out on the note's own channel.
 */
function throughHere(runs: readonly LiveProcessor[], data: ArrayLike<number>): number[][] {
  const status = data[0] ?? 0;
  const kind = status & 0xf0;
  if (!runs.length || (kind !== 0x80 && kind !== 0x90)) return [Array.from(data)];
  const on = kind === 0x90 && (data[2] ?? 0) > 0;
  let notes = [{ note: data[1] ?? 0, velocity: data[2] ?? 0, on }];
  for (const r of runs) notes = notes.flatMap((n) => r.take(n));
  return notes.map((n) => [(n.on ? 0x90 : 0x80) | (status & 0x0f), n.note, n.on ? n.velocity : 0]);
}

/** Whether an end of a patch is a page of cells, not a device: a column of its own in the matrix. */
export const isCellsEnd = (name: string): boolean => {
  const k = endKind(name);
  return k === 'processor' || k === 'instrument';
};

export class Chains {
  /** The chains running now. */
  running = $state.raw<readonly Chain[]>([]);
  problem = $state('');

  /**
   * The chains of a patch run (the shell's effect, as the patch or the devices change): each head listened to, its notes
   * on the channels it takes pressed into its instrument. A function that stops them.
   */
  run(patch: readonly PatchRoute[]): () => void {
    const { chains } = chainsIn(patch);
    this.running = chains;
    if (!chains.length) return () => {};
    let stopped = false;
    const was = new Map<string, string | undefined>();
    const ready = (async () => {
      for (const c of chains) {
        if (endKind(c.to) === 'device') continue;
        if (!was.has(c.to)) was.set(c.to, hands.through[c.to]);
        // (the processor's page itself: its own piece, the keys held its `&held` or `&in`, #272)
        if (!stopped) hands.choose(c.to, cellsThrough(c));
      }
    })();
    // each chain's processors that run here, a run of each its own (decision 183)
    const runs = new Map(chains.map((c) => [c, (c.through ?? []).flatMap((t) => liveRun(t) ?? [])]));
    // a processor of cells last into a device: its piece played out there, the keys after those run here its input (decision 188)
    const outs = new Map<Chain, KeysOut>();
    for (const c of chains) {
      const last = cellsThrough(c);
      const p = pageOf(c.to);
      if (!last || p?.kind !== 'device') continue;
      const page = pageOf(last);
      if (!page || !isItem(page)) continue;
      void processorText(page)
        .then((md) => {
          const text = instrumentText(md);
          const out = !stopped && text !== undefined ? keysOut(text, (d, at) => void devices.play(p as DevicePage, d, at, 'person', false, 'played')) : null;
          if (out) outs.set(c, out);
          else if (!stopped) this.problem = `${titleOf(last)} plays over neither a score's harmony nor the keys held: nothing goes on into ${titleOf(c.to)}.`;
        })
        .catch((e: unknown) => (this.problem = e instanceof Error ? e.message : String(e)));
    }
    const play = (c: Chain, data: ArrayLike<number>) => {
      const status = data[0] ?? 0;
      const kind = status & 0xf0;
      if ((kind !== 0x80 && kind !== 0x90) || !takesChannel(c, (status & 0x0f) + 1)) return;
      const p = pageOf(c.to);
      const out = throughHere(runs.get(c) ?? [], data);
      // into a device: through its processor of cells, played out there, or where every processor runs here played on it
      // as the person's, as a crossing's notes are
      if (p?.kind === 'device') {
        if (cellsThrough(c)) return void out.forEach((d) => outs.get(c)?.take(d));
        return void out.forEach((d) => devices.play(p as DevicePage, d, undefined, 'person', false, 'played'));
      }
      if (!p || !isItem(p)) return;
      for (const d of out) void ready.then(() => !stopped && hands.send(c.to, cellsTarget(p as ItemPage), d, instrument.knobs[c.to]));
    };
    // (this computer's surface a head as any device is, decision 182; a device's on the port its notes come on, decision 164)
    const stops = chains.flatMap((c) => {
      const head = isHost(c.from) ? HOST_PAGE : devices.pages().find((p) => p.name === c.from);
      return head ? [devices.listen(head, (data) => play(c, data), 'played')] : [];
    });
    return () => {
      stopped = true;
      stops.forEach((s) => s());
      outs.forEach((o) => o.stop());
      this.running = [];
      for (const [page, through] of was) {
        hands.close(page);
        if (hands.through[page] !== through) hands.choose(page, through);
      }
    };
  }

  /** The chain a note is being played into now, by its words. */
  testing = $state<string | null>(null);
  /** What each chain's note did, by its words: heard how long after it was struck, or why not. */
  tested = $state<Record<string, { readonly ok: boolean; readonly says: string }>>({});

  /** A note played into a chain's head as its head would play it (the Interplay tier's check): middle C struck, held, let go. */
  async test(c: Chain, ms = 600): Promise<void> {
    const p = pageOf(c.to);
    const key = chainWords(c, titleOf);
    if (!p || !isItem(p) || this.testing) return;
    this.testing = key;
    try {
      if (hands.through[c.to] !== cellsThrough(c)) hands.choose(c.to, cellsThrough(c));
      hands.problem = '';
      hands.waited = null;
      await hands.strike(c.to, cellsTarget(p), 60, 100, instrument.knobs[c.to]);
      await new Promise((r) => setTimeout(r, ms));
      await hands.unstrike(c.to, 60);
      const waited = hands.waited as number | null;
      this.tested = {
        ...this.tested,
        [key]: hands.problem
          ? { ok: false, says: hands.problem }
          : waited === null
            ? { ok: false, says: 'Middle C went in, and cells played nothing back.' }
            : { ok: true, says: `Middle C played into it, heard ${Math.round(waited * 1000)} ms after it was struck.` },
      };
    } finally {
      this.testing = null;
    }
  }
}

export const chains = new Chains();

/** The chains of a play's live parts, run while it plays (decision 184): apart from the setup's, so neither stops the other. */
export const along = new Chains();
