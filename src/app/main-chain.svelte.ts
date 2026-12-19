// A setup's main chain (decision 184, #350 step 6): up to 3 processors of audio, in order, on everything this computer
// plays before its outputs. Each a processor of cells over a live input (`&in s=input(in)`, decision 180) on cells'
// shell: the app's output played into the first, each into the next, the last to the speakers; the output itself taken
// off them while it runs. Each adds its shell's ring to what is heard.
import type { ItemPage } from '../core';
import { takesInput, AUDIO_INPUT } from '../core/cells/audio';
import { instrumentText } from '../core/cells/through';
import { HANDS_RING, playLive, type LivePiece } from '../web/cells/live';
import { output as audioOutput, straight } from './audio';
import { cells } from './cells.svelte';
import { pageNamed } from './remotes.svelte';
import { isItem } from '../core';

/** The most processors a main chain holds. */
export const MAIN_MOST = 3;

class MainChain {
  /** The processors it plays through now, by page, in order. */
  running = $state.raw<readonly string[]>([]);
  problem = $state('');
  /** Seconds it adds to what is heard: each processor's shell's ring. */
  latency = $state(0);

  /** Its processors run, the output played through them; a function that stops them and puts the output back on the speakers. */
  run(main: readonly string[]): () => void {
    this.problem = '';
    const names = main.slice(0, MAIN_MOST);
    if (!names.length) return () => {};
    let stopped = false;
    const pieces: LivePiece[] = [];
    let head: { from: AudioNode; to: AudioNode } | null = null;
    const stop = () => {
      stopped = true;
      head?.from.disconnect(head.to);
      head = null;
      pieces.forEach((p) => p.close());
      straight(true);
      this.running = [];
      this.latency = 0;
    };
    void (async () => {
      try {
        const texts: string[] = [];
        for (const n of names) {
          const page = pageNamed(n);
          if (!page || !isItem(page)) throw new Error(`${n} is not in the library.`);
          const text = instrumentText(await cells.textOf(page as ItemPage));
          if (!text || !takesInput(text)) throw new Error(`${page.title} plays over no live input: a line like &in s=input(${AUDIO_INPUT}).`);
          texts.push(text);
        }
        const { context, node } = audioOutput();
        // (the last into the speakers, each before it into a gain the next plays over)
        let into: AudioNode = context.destination;
        const ins: AudioNode[] = [];
        for (let i = texts.length - 1; i >= 0; i--) {
          if (stopped) return;
          const piece = await playLive({ text: texts[i]!, pages: [], sounds: {}, context, destination: into, ring: HANDS_RING, voices: true, inputs: [AUDIO_INPUT] });
          pieces.push(piece);
          const gain = context.createGain();
          piece.connect(AUDIO_INPUT, gain);
          ins.unshift(gain);
          into = gain;
        }
        if (stopped) return;
        node.connect(ins[0]!);
        head = { from: node, to: ins[0]! };
        straight(false);
        this.running = names;
        this.latency = pieces.reduce((a, p) => a + p.latency, 0);
      } catch (e) {
        if (stopped) return;
        this.problem = e instanceof Error ? e.message : String(e);
        stop();
      }
    })();
    return stop;
  }
}

export const mainChain = new MainChain();
