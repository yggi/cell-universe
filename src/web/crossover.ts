// Sound split into parts that sum back to what came in (decision 193 step 6), by the browser's own nodes: no worklet, no
// delay. Bands are fourth-order Linkwitz-Riley, two Butterworth filters in a row either side of an edge, each lower band
// put through an all-pass at every edge above its own, so all of them turn the phase alike and sum flat (measured within
// 0.001 dB from 30 Hz to 18 kHz at 2, 3 and 4 bands: tools/crossover/e2e.mjs). A middle and its sides, a left and a right
// are stereo each, so they sum with no decoding.
import type { CrossoverBy } from '../core/audio/crossover';

export interface SplitSound {
  /** Where the sound comes in, taken as stereo. */
  readonly head: AudioNode;
  /** Each part's, in order. */
  readonly outs: readonly AudioNode[];
  /** Its edges moved, Hz, gliding. */
  move(at: readonly number[]): void;
  close(): void;
}

/** A Butterworth filter's resonance: dB for a low- or high-pass in Web Audio, a plain Q for an all-pass. */
const FLAT_DB = 20 * Math.log10(Math.SQRT1_2);
/** How fast an edge gets where it is moved, s. */
const GLIDE = 0.02;

export function splitSound(context: BaseAudioContext, by: CrossoverBy, at: readonly number[], parts: number): SplitSound {
  const made: AudioNode[] = [];
  const keep = <N extends AudioNode>(n: N): N => (made.push(n), n);
  const gain = (value = 1) => {
    const g = keep(context.createGain());
    g.gain.value = value;
    return g;
  };
  const head = gain();
  // (a mono sound on both sides, so its left and its right, or its middle, are what they are heard as)
  head.channelCount = 2;
  head.channelCountMode = 'explicit';
  const done = (outs: AudioNode[], move: SplitSound['move'] = () => {}): SplitSound => ({ head, outs, move, close: () => made.forEach((n) => n.disconnect()) });

  if (by === 'copy') return done(Array.from({ length: parts }, () => head));
  if (by === 'channels' || by === 'sides') {
    const sides = keep(context.createChannelSplitter(2));
    head.connect(sides);
    /** A stereo part from the left and the right: how much of each goes to each side. */
    const part = (ll: number, rl: number, lr: number, rr: number) => {
      const out = keep(context.createChannelMerger(2));
      const from = [
        [ll, 0, 0],
        [rl, 1, 0],
        [lr, 0, 1],
        [rr, 1, 1],
      ] as const;
      for (const [much, source, to] of from) {
        if (!much) continue;
        const g = gain(much);
        sides.connect(g, source);
        g.connect(out, 0, to);
      }
      return out;
    };
    return done(by === 'channels' ? [part(1, 0, 0, 0), part(0, 0, 0, 1)] : [part(0.5, 0.5, 0.5, 0.5), part(0.5, -0.5, -0.5, 0.5)]);
  }

  /** The filters that stand at each edge, moved with it. */
  const edges = at.map((): BiquadFilterNode[] => []);
  const filter = (type: BiquadFilterType, edge: number) => {
    const f = keep(context.createBiquadFilter());
    f.type = type;
    f.frequency.value = at[edge]!;
    f.Q.value = type === 'allpass' ? Math.SQRT1_2 : FLAT_DB;
    edges[edge]!.push(f);
    return f;
  };
  const through = (from: AudioNode, ...nodes: AudioNode[]) => nodes.reduce((a, n) => (a.connect(n), n), from);
  const outs: AudioNode[] = [];
  let rest: AudioNode = head;
  at.forEach((_, i) => {
    outs.push(through(rest, filter('lowpass', i), filter('lowpass', i), ...at.slice(i + 1).map((__, k) => filter('allpass', i + 1 + k))));
    rest = through(rest, filter('highpass', i), filter('highpass', i));
  });
  outs.push(rest);
  return done(outs, (now) => edges.forEach((fs, i) => fs.forEach((f) => now[i] !== undefined && f.frequency.setTargetAtTime(now[i]!, context.currentTime, GLIDE))));
}
