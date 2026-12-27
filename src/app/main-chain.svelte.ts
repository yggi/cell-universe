// A setup's main chain (decision 184, #350 step 6): up to 3 processors of audio, in order, on everything this computer
// plays before its outputs. Each a processor of cells over a live input (`&in s=input(in)`, decision 180) on cells'
// shell: the app's output played into the first, each into the next, the last to the speakers; the output itself taken
// off them while it runs. Each adds its shell's ring to what is heard.
import { CHAIN_MOST, chainTexts, playChain, type PlayedChain } from './audio-chain';
import { output as audioOutput, straight } from './audio';

/** The most processors a main chain holds. */
export const MAIN_MOST = CHAIN_MOST;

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
    let played: PlayedChain | null = null;
    let head: { from: AudioNode; to: AudioNode } | null = null;
    const stop = () => {
      stopped = true;
      head?.from.disconnect(head.to);
      head = null;
      played?.close();
      straight(true);
      this.running = [];
      this.latency = 0;
    };
    void (async () => {
      try {
        const texts = await chainTexts(names);
        if ('why' in texts) throw new Error(texts.why);
        const { context, node } = audioOutput();
        played = await playChain(context, texts.features, context.destination, () => stopped);
        if (stopped) return played.close();
        node.connect(played.head);
        head = { from: node, to: played.head };
        straight(false);
        this.running = names;
        this.latency = played.latency;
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
