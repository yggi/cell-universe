// A setup's chains run (decision 133, #202 rung 5): while the app runs on a patch, each crossing into a page of cells is
// followed to its instrument, and the notes its head plays (a device's, or this computer's keys) on the channels it takes
// are pressed into the instrument on cells' live shell, through its processor where it has one: the processor's fragment
// over `&held`, the keys held (`held_arp`), as the instrument's own keys go through it by hand (decision 131). One shell
// plays at a time, the instrument's whose key was struck last.
import { CELLS_ENGINE, chainsOf, chainWords, isHost, endTitle, isItem, takesChannel, type Chain, type EndKind, type ItemPage, type PatchRoute } from '../core';
import { instrumentOf } from '../core/cells/through';
import { cellsTarget } from './auditions.svelte';
import { cells } from './cells.svelte';
import { devices } from './devices.svelte';
import { hands } from './hands.svelte';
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
  if (voice === 'passed') return 'processor';
  if (voice) return 'instrument';
  return 'other';
}

export const titleOf = (name: string) => endTitle(name, (n) => pageOf(n)?.title);

/** A patch's chains and what stops one, its pages titled. */
export const chainsIn = (patch: readonly PatchRoute[]) => chainsOf(patch, endKind, titleOf);

/** Whether an end of a patch is a page of cells, not a device: a column of its own in the matrix. */
export const isCellsEnd = (name: string): boolean => {
  const k = endKind(name);
  return k === 'processor' || k === 'instrument';
};

class Chains {
  /** The chains running now. */
  running = $state.raw<readonly Chain[]>([]);
  problem = $state('');
  #keys: (data: readonly number[]) => void = () => {};

  /** The fragment a processor's page passes its keys through: its own id, or a piece's first `from`. */
  async #through(name: string): Promise<string | undefined> {
    const p = pageOf(name);
    if (!p || !isItem(p)) return undefined;
    return instrumentOf(await cells.textOf(p));
  }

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
        if (!was.has(c.to)) was.set(c.to, hands.through[c.to]);
        const through = c.through ? await this.#through(c.through) : undefined;
        if (c.through && !through) this.problem = `${titleOf(c.through)} names no fragment of cells to pass its keys through.`;
        if (!stopped) hands.choose(c.to, through);
      }
    })();
    const play = (c: Chain, data: ArrayLike<number>) => {
      const status = data[0] ?? 0;
      const kind = status & 0xf0;
      if ((kind !== 0x80 && kind !== 0x90) || !takesChannel(c, (status & 0x0f) + 1)) return;
      const p = pageOf(c.to);
      if (!p || !isItem(p)) return;
      void ready.then(() => !stopped && hands.send(c.to, cellsTarget(p as ItemPage), [status, data[1] ?? 0, data[2] ?? 0], instrument.knobs[c.to]));
    };
    const stops = chains.flatMap((c) => {
      if (isHost(c.from)) return [];
      const head = devices.pages().find((p) => p.name === c.from);
      return head ? [devices.listen(head, (data) => play(c, data))] : [];
    });
    const keyed = chains.filter((c) => isHost(c.from));
    this.#keys = (data) => keyed.forEach((c) => play(c, data));
    return () => {
      stopped = true;
      stops.forEach((s) => s());
      this.#keys = () => {};
      this.running = [];
      for (const [page, through] of was) {
        hands.close(page);
        if (hands.through[page] !== through) hands.choose(page, through);
      }
    };
  }

  /** A note played on this computer's keys: into each chain the patch crosses its keys to. */
  keys(data: readonly number[]): void {
    this.#keys(data);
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
      const through = c.through ? await this.#through(c.through) : undefined;
      if (hands.through[c.to] !== through) hands.choose(c.to, through);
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
