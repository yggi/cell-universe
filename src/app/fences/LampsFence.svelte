<script lang="ts">
  // A ```lamps block (decision 089): the annunciator, every lamp the providers declare in a window of its own, in fixed
  // places, so a lamp is found where it was; the ids in the block's text choose and order them, none means all. Amber
  // pulses until acknowledged; red stays until fixed; the lines below say in words what asks for a look.
  import { Lamp } from '@yggi/cell-ui/ui';
  import { lamps } from '../contrib';
  import { lampFace, type FenceProps } from '../contrib/types';
  import { seenLamps } from '../lamps.svelte';

  let { text, args, fill = false }: FenceProps = $props();
  const ids = $derived(text.split(/[\s,]+/).filter(Boolean));
  const shown = $derived.by(() => {
    const all = lamps(true);
    return ids.length ? ids.flatMap((id) => all.filter((l) => l.id === id)) : all;
  });
  const asking = $derived(shown.filter((l) => l.state === 'look' || l.state === 'warn'));
  const cols = $derived(Math.max(1, Math.min(8, Number(args.cols) || 3)));
</script>

<section class="annunciator" class:fill aria-label="Annunciator">
  <div class="head">
    <h2 class="label">Annunciator</h2>
    {#if seenLamps.waiting(shown)}<button class="ack" onclick={() => seenLamps.acknowledge(shown)}>Acknowledge</button>{/if}
  </div>
  <div class="grid" style:--cols={cols}>
    {#each shown as l (l.id)}
      <Lamp label={l.label} {...lampFace(l.state)} says={l.says} value={l.value} beat={l.beat} seen={seenLamps.seen(l)} href={l.href} onopen={l.open} />
    {/each}
  </div>
  {#if asking.length}
    <ul class="asking">
      {#each asking as l (l.id)}<li><span class="sq {l.state}"></span>{l.says}</li>{/each}
    </ul>
  {/if}
</section>

<style>
  .annunciator {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-height: 0;
    padding: 0.6rem;
    border: 1px solid var(--line-strong);
    background: var(--panel);
  }
  .fill {
    height: 100%;
    overflow: auto;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 24px;
  }
  h2 {
    margin: 0;
  }
  .ack {
    min-height: 24px;
    padding: 0 0.5rem;
    font-size: 0.72rem;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
    gap: 3px;
  }
  .asking {
    list-style: none;
    margin: 0;
    padding: 0.4rem 0 0;
    border-top: 1px solid var(--line);
    font-size: 0.78rem;
  }
  .asking li {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    padding: 0.1rem 0;
  }
  .sq {
    flex: none;
    width: 8px;
    height: 8px;
  }
  .sq.look {
    background: var(--look);
  }
  .sq.warn {
    background: var(--warn);
  }
</style>
