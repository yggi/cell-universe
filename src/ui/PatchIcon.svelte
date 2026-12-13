<script lang="ts" module>
  /** What a patch's picture draws, each number from 0 to 1 (cell-universe's `PatchSketch`, decision 165). */
  export interface PatchIconSketch {
    readonly waves: readonly { readonly shape: 'sine' | 'triangle' | 'saw' | 'square' | 'pulse' | 'digital'; readonly level: number }[];
    readonly noise: number;
    readonly filter: { readonly kind: 'low' | 'band' | 'high'; readonly frequency: number; readonly resonance: number };
    readonly amp: { readonly attack: number; readonly decay: number; readonly sustain: number; readonly release: number };
  }

  /** A wave's glyph in a box 12 wide and 8 high. */
  const GLYPH: Record<PatchIconSketch['waves'][number]['shape'], string> = {
    sine: 'M0 4C2 -1 4 -1 6 4S10 9 12 4',
    triangle: 'M0 4L3 0L9 8L12 4',
    saw: 'M0 8L6 0V8L12 0V8',
    square: 'M0 8V0H6V8H12V0',
    pulse: 'M0 8V0H3V8H12V0',
    digital: 'M0 6L2 1L3 7L5 2L7 6L8 0L10 5L12 3',
  };
</script>

<script lang="ts">
  // A patch as a small picture drawn from its own bytes (cell-universe decision 165), the way `Waveicon` draws a
  // sound: its amp envelope as the line it rises, falls, holds and dies by, the area under it as bright as its filter
  // is open, a peak on it as its resonance, its loudest oscillator's wave as a glyph and a second's faint beside it, a
  // speckle where noise is mixed in, the whole tinted by a hue its caller gives (a category's).
  let {
    sketch,
    hue,
    width = 40,
    height = 24,
    title,
  }: { sketch: PatchIconSketch; hue?: number | undefined; width?: number; height?: number; title?: string | undefined } = $props();

  const W = 40;
  const H = 24;
  const env = $derived.by(() => {
    const { attack, decay, sustain, release } = sketch.amp;
    const parts = [1.5 + attack * 10, 1.5 + decay * 8, 7, 1.5 + release * 12];
    const k = (W - 4) / parts.reduce((a, b) => a + b, 0);
    const [a, d, s, r] = parts.map((p) => p * k) as [number, number, number, number];
    const base = H - 2;
    const top = 11;
    const hold = base - sustain * (base - top);
    const x0 = 2;
    return { d: `M${x0} ${base}L${x0 + a} ${top}L${x0 + a + d} ${hold}L${x0 + a + d + s} ${hold}L${x0 + a + d + s + r} ${base}`, peak: x0 + a };
  });
  const open = $derived(0.12 + sketch.filter.frequency * 0.4);
  const peak = $derived(sketch.filter.resonance > 0.25);
  const [first, second] = $derived(sketch.waves);
</script>

<svg class="cell-ui-patchicon" class:tinted={hue !== undefined} style:--hue={hue} {width} {height} viewBox="0 0 {W} {H}" role="img" aria-label={title ?? 'A patch'}>
  {#if title}<title>{title}</title>{/if}
  <rect class="bg" x="0.5" y="0.5" width={W - 1} height={H - 1} rx="3" />
  <path class="area" d="{env.d}Z" style:opacity={open} />
  <path class="env" d={env.d} />
  {#if peak}<circle class="peak" cx={env.peak} cy="11" r={0.8 + sketch.filter.resonance * 1.4} />{/if}
  {#if first}<path class="glyph" transform="translate(3 2.5) scale(0.75)" d={GLYPH[first.shape]} />{/if}
  {#if second}<path class="glyph second" transform="translate(13 2.5) scale(0.75)" d={GLYPH[second.shape]} />{/if}
  {#if sketch.noise > 0}
    {#each [0, 1, 2, 3, 4] as i (i)}<circle class="noise" cx={W - 12 + i * 2.2} cy={3 + ((i * 7) % 5)} r="0.6" style:opacity={0.3 + sketch.noise * 0.7} />{/each}
  {/if}
</svg>

<style>
  .cell-ui-patchicon {
    flex: none;
    display: block;
    --ink: var(--cell-ui-text);
  }
  .tinted {
    --ink: hsl(var(--hue) 60% 62%);
  }
  .bg {
    fill: var(--cell-ui-field);
    stroke: var(--cell-ui-line);
  }
  .tinted .bg {
    fill: hsl(var(--hue) 35% 22% / 0.6);
    stroke: hsl(var(--hue) 40% 40% / 0.6);
  }
  .area {
    fill: var(--ink);
    stroke: none;
  }
  .env {
    fill: none;
    stroke: var(--ink);
    stroke-width: 1.4;
    stroke-linejoin: round;
  }
  .peak {
    fill: var(--ink);
  }
  .glyph {
    fill: none;
    stroke: var(--cell-ui-text);
    stroke-width: 1.4;
    stroke-linejoin: round;
    opacity: 0.85;
  }
  .second {
    opacity: 0.4;
  }
  .noise {
    fill: var(--cell-ui-text);
  }
</style>
