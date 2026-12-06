<script lang="ts">
  // A glyph (`glyphs.ts`'s notation), in the text's colour at the text's size unless told otherwise; hidden from a
  // screen reader, since the control it stands in names itself. `shape` is the ui layer's name or an app's own notation.
  import { GLYPHS, shapesOf, type GlyphName } from './glyphs';

  let { shape, size = '1.1em' }: { shape: GlyphName | (string & {}); size?: string } = $props();
  const shapes = $derived(shapesOf(shape in GLYPHS ? GLYPHS[shape as GlyphName] : shape));
</script>

<svg class="glyph" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
  {#each shapes as s, i (i)}
    {#if s.c}
      <circle cx={s.c[0]} cy={s.c[1]} r={s.c[2]} fill={s.fill ? 'currentColor' : 'none'} stroke={s.fill ? 'none' : 'currentColor'} />
    {:else}
      <path d={s.d} fill={s.fill ? 'currentColor' : 'none'} stroke={s.fill ? 'none' : 'currentColor'} />
    {/if}
  {/each}
</svg>

<style>
  .glyph {
    flex: none;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
    vertical-align: -0.17em;
  }
</style>
