<script lang="ts" module>
  import type { LiveSource } from './LiveFlow.svelte';
  /** A lane: a channel's levels over time (a ring of peaks, 0 to 1, `end` the next to be written) and its level now. */
  export interface Lane {
    readonly label: string;
    readonly ring: Float32Array;
    readonly end: number;
    /** Its peak now, 0 to 1, falling as a meter's does. */
    readonly level: number;
    /** Its live samples, for a scope between its history and its meter, as the sample recorder's flow has. */
    readonly scope?: { readonly source: LiveSource; readonly channel: number } | undefined;
  }
</script>

<script lang="ts">
  // Many channels at once, each a lane (cell-universe decision 093, staged for cell-ui's ui layer, decision 061): its
  // last minute of levels flowing left, the newest at the right, drawn by their decibels mirrored about its middle as
  // the sample recorder's flow draws a waveform, and its meter at the far right in the same colours (`meter.ts`). One
  // readout says the loudest lane's level, and one clip latches for them all, naming the lanes that clipped. A lane with
  // live samples has a scope of its last 40 ms between its history and its meter, as the sample recorder's flow does
  // (decision 108).
  import { onMount } from 'svelte';
  import { dbOf, dbWord, heightOf, reach, ZONES } from './levels';
  import { drawMeter, fit, tonesOf, type Tones } from './meter';

  let {
    lanes,
    perSecond,
    seconds = 60,
    label,
    clipped = $bindable([]),
  }: {
    lanes: readonly Lane[];
    /** Ring entries a second. */
    perSecond: number;
    /** The span drawn, seconds. */
    seconds?: number;
    label: string;
    /** The lanes that clipped since the last clear, by label. */
    clipped?: string[];
  } = $props();

  let box = $state<HTMLDivElement>();
  let pic = $state<HTMLCanvasElement>();
  const loudest = $derived(Math.max(0, ...lanes.map((l) => l.level)));
  $effect(() => {
    const over = lanes.filter((l) => l.level >= 0.999 && !clipped.includes(l.label)).map((l) => l.label);
    if (over.length) clipped = [...clipped, ...over];
  });

  onMount(() => {
    let tone: Tones = tonesOf(box!);
    const look = setInterval(() => box && (tone = tonesOf(box)), 2000);
    let raf = 0;
    let last = 0;
    const held: number[] = [];
    const heldAt: number[] = [];
    let scope = new Float32Array(0);
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      if (t - last < 33) return;
      last = t;
      const f = fit(pic);
      if (!f) return;
      const { g, w, h } = f;
      const n = Math.max(1, lanes.length);
      const lh = h / n;
      const mw = Math.min(28, Math.max(10, w * 0.04));
      const sw = lanes.some((l) => l.scope) ? Math.round(Math.min(160, Math.max(48, w * 0.16))) : 0;
      const hw = w - mw - sw - 4;
      const bins = Math.max(1, Math.round(seconds * perSecond));
      lanes.forEach((l, i) => {
        const y = i * lh;
        const m = y + lh / 2;
        g.fillStyle = tone.line;
        g.fillRect(0, Math.round(y + lh) - 1, w, 1);
        g.fillRect(0, m, hw, 1);
        // the history: each column the loudest of the bins it holds, newest at the right
        g.fillStyle = tone.soft;
        const per = bins / hw;
        for (let px = 0; px < hw; px++) {
          let top = 0;
          const a = Math.floor(px * per);
          const b = Math.max(a + 1, Math.floor((px + 1) * per));
          for (let k = a; k < b; k++) {
            const at = l.end - bins + k;
            if (at < 0 || at < l.end - l.ring.length) continue;
            top = Math.max(top, l.ring[at % l.ring.length]!);
          }
          const r = reach(dbOf(top)) * (lh / 2 - 2);
          if (r > 0.5) g.fillRect(px, m - r, 1, r * 2);
        }
        // the scope: the last 40 ms, bright, flowing into the history at its left
        if (l.scope && sw) {
          const want = Math.max(64, Math.round(0.04 * l.scope.source.sampleRate));
          if (scope.length !== want) scope = new Float32Array(want);
          l.scope.source.read(scope, l.scope.channel);
          g.fillStyle = tone.text;
          const per = want / sw;
          const half = lh / 2 - 2;
          for (let px = 0; px < sw; px++) {
            let lo = 0;
            let hi = 0;
            for (let k = Math.floor(px * per), e = Math.min(want, Math.floor((px + 1) * per) + 1); k < e; k++) {
              const v = scope[k]!;
              if (v < lo) lo = v;
              if (v > hi) hi = v;
            }
            const yHi = m - heightOf(hi) * half;
            const yLo = m - heightOf(lo) * half;
            g.fillRect(hw + px, yHi, 1, Math.max(1, yLo - yHi));
          }
          g.fillStyle = tone.faint;
          g.fillRect(hw, y, 1, lh);
        }
        const db = dbOf(l.level);
        if (!(db <= (held[i] ?? -Infinity)) || t - (heldAt[i] ?? 0) > 1500) ((held[i] = db), (heldAt[i] = t));
        drawMeter(g, w - mw, y + 1, mw, lh - 2, db, held[i]!, tone);
      });
    };
    raf = requestAnimationFrame(frame);
    return () => (cancelAnimationFrame(raf), clearInterval(look));
  });
</script>

<div class="lanes" bind:this={box} role="group" aria-label={label}>
  <canvas bind:this={pic} aria-hidden="true"></canvas>
  <div class="names" aria-hidden="true">
    {#each lanes as l, i (i)}<span class:clip={clipped.includes(l.label)}>{l.label}</span>{/each}
  </div>
  <div class="head">
    <output class:hot={dbOf(loudest) >= ZONES.hot} title="The loudest lane now">{dbWord(dbOf(loudest))}</output>
    <button
      type="button"
      class="clip-btn"
      class:on={clipped.length > 0}
      disabled={!clipped.length}
      onclick={() => (clipped = [])}
      aria-label={clipped.length ? `Clipped: ${clipped.join(', ')}. Press to clear` : 'No clip'}
      title={clipped.length ? `Clipped: ${clipped.join(', ')}` : 'No clip since the last clear'}
    >
      Clip
    </button>
  </div>
</div>

<style>
  .lanes {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 0;
    background: var(--cell-ui-field);
    overflow: hidden;
  }
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .names {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    pointer-events: none;
  }
  .names span {
    flex: 1;
    min-height: 0;
    padding: 0.1rem 0.3rem;
    font: 0.66rem var(--cell-ui-mono);
    color: var(--cell-ui-faint);
    overflow: hidden;
    white-space: nowrap;
  }
  .names span.clip {
    color: var(--cell-ui-danger);
  }
  .head {
    position: absolute;
    top: 0.2rem;
    right: 2.2rem;
    display: flex;
    gap: 0.3rem;
    align-items: center;
    /* over the newest of the history, so said on a ground of its own */
    padding: 0.1rem 0.15rem 0.1rem 0.3rem;
    border-radius: 3px;
    background: color-mix(in srgb, var(--cell-ui-field) 88%, transparent);
  }
  output {
    font: 600 0.7rem var(--cell-ui-mono);
    font-variant-numeric: tabular-nums;
    color: var(--cell-ui-text);
    text-shadow: 0 0 3px var(--cell-ui-field);
  }
  output.hot {
    color: var(--cell-ui-danger);
  }
  .clip-btn {
    min-height: 0;
    height: 1.2rem;
    padding: 0 0.35rem;
    font: 700 0.6rem var(--cell-ui-mono);
    border-color: var(--cell-ui-line);
    background: var(--cell-ui-field);
    color: var(--cell-ui-faint);
  }
  .clip-btn.on {
    background: var(--cell-ui-danger);
    border-color: var(--cell-ui-danger);
    color: var(--cell-ui-field);
  }
  .clip-btn:disabled {
    opacity: 1;
  }
</style>
