<script lang="ts">
  // The shade a recording's pitches cast over its waveform (decision 083): each column the waveform's own shape filled
  // in its pitch's hue, as saturated as the pitch is clear and the column loud, blended by colour over the waveform
  // below so its brightness stays the waveform's and noise or silence stays grey. Measured a few columns at a time
  // after the view rests (core's `HueJob`), so no task holds the page.
  import type { Geometry } from '@yggi/cell-ui/web';
  import { pixelOf, valueAtPixel } from '@yggi/cell-ui/dsp';
  import { untrack } from 'svelte';
  import { HueJob } from '../../core';

  let { g, mono, rate }: { g: Geometry; mono: Float32Array; rate: number } = $props();
  let canvas = $state<HTMLCanvasElement>();
  const COLUMN = 3; // px

  // the view (seconds at its edges) and the box, as a key: measured again when it changes and rests, not each frame
  const key = $derived([valueAtPixel(g.x, 0, g.box.w), valueAtPixel(g.x, g.box.w, g.box.w), g.box.w, g.box.h, g.dpr].map((v) => +v.toFixed(5)).join(':'));
  $effect(() => {
    void key;
    const c = canvas;
    const { box, amp, dpr, lo, hi } = untrack(() => ({ box: { ...g.box }, amp: g.y, dpr: g.dpr || 1, lo: valueAtPixel(g.x, 0, g.box.w), hi: valueAtPixel(g.x, g.box.w, g.box.w) }));
    const a = Math.max(0, Math.round(lo * rate));
    const b = Math.round(hi * rate);
    if (!c || b <= a || box.w < 8) return;
    const cols = Math.max(1, Math.floor(box.w / COLUMN));
    c.width = Math.round(box.w * dpr);
    c.height = Math.round(box.h * dpr);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    const job = new HueJob(mono, rate, a, b, cols);
    let drawn = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const yOf = (v: number) => (1 - pixelOf(amp, v, 1)) * box.h * dpr;
    const paint = () => {
      for (; drawn < cols; drawn++) {
        const k = job.columns[drawn];
        if (!k) break;
        if (k.hi - k.lo < 1e-4) continue; // silence: nothing to colour
        const x0 = (drawn / cols) * box.w * dpr;
        const y0 = yOf(k.hi);
        const y1 = yOf(k.lo);
        ctx.fillStyle = `hsl(${k.hue.toFixed(0)} ${Math.round(k.sat * 90)}% 50%)`;
        ctx.fillRect(x0, Math.min(y0, y1) - dpr, Math.ceil(COLUMN * dpr), Math.abs(y1 - y0) + 2 * dpr);
      }
    };
    const run = () => {
      const t = performance.now();
      let more = true;
      while (more && performance.now() - t < 8) more = job.step(4);
      paint();
      if (more) timer = setTimeout(run, 0);
    };
    // after the view rests a moment
    timer = setTimeout(run, 120);
    return () => clearTimeout(timer);
  });
</script>

<canvas class="hue" bind:this={canvas} style:left="{g.box.x}px" style:top="{g.box.y}px" style:width="{g.box.w}px" style:height="{g.box.h}px" aria-hidden="true"></canvas>

<style>
  .hue {
    position: absolute;
    pointer-events: none;
    mix-blend-mode: color;
    opacity: 0.95;
  }
</style>
