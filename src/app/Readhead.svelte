<script lang="ts">
  // Where what plays is (decision 067): a bar filling as it plays, its time beside it, for the key given or for whatever
  // plays; read each frame from the one playback while it plays, still otherwise.
  import { playback } from './playback.svelte';
  import { Meter } from '@yggi/cell-ui/ui';

  let { key, time = true }: { key?: string; time?: boolean } = $props();

  let at = $state<number | undefined>();
  let fraction = $state<number | undefined>();
  const mine = $derived(!!playback.now && (key === undefined || playback.now.key === key));
  $effect(() => {
    if (!mine) {
      at = fraction = undefined;
      return;
    }
    let raf = 0;
    const frame = () => {
      at = playback.at();
      fraction = playback.fraction();
      raf = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(raf);
  });
  const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
</script>

{#if mine}
  <span class="readhead">
    <span class="bar"><Meter thin progress label="Readhead" value={fraction ?? 0} /></span>
    {#if time && at !== undefined}<span class="num">
        {clock(at)}{#if playback.now?.seconds}&nbsp;/ {clock(playback.now.from + playback.now.seconds)}{/if}
      </span>{/if}
  </span>
{/if}

<style>
  .readhead {
    display: inline-flex;
    gap: var(--cell-ui-space-3);
    align-items: center;
    min-width: 8rem;
  }
  .bar {
    flex: 1;
    min-width: 5rem;
  }
  /* read each frame, so drawn as it is, not eased */
  .bar :global(.fill) {
    transition: none;
  }
  .num {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    font-size: 0.8rem;
    color: var(--soft);
  }
</style>
