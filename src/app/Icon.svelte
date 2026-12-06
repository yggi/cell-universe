<script lang="ts">
  // One of the app's icons (icons.ts), in the text's colour at the text's size unless told otherwise; hidden from a
  // screen reader, since the control it stands in names itself.
  import { shapesOf, type IconName } from './icons';

  let { name, size = '1.1em' }: { name: IconName; size?: string } = $props();
  const shapes = $derived(shapesOf(name));
</script>

<svg class="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
  {#each shapes as s, i (i)}
    {#if s.c}
      <circle cx={s.c[0]} cy={s.c[1]} r={s.c[2]} fill={s.fill ? 'currentColor' : 'none'} stroke={s.fill ? 'none' : 'currentColor'} />
    {:else}
      <path d={s.d} fill={s.fill ? 'currentColor' : 'none'} stroke={s.fill ? 'none' : 'currentColor'} />
    {/if}
  {/each}
</svg>

<style>
  .icon {
    flex: none;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
    vertical-align: -0.17em;
  }
</style>
