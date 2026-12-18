<script lang="ts">
  // A ```gauges block (decision 089): the lamps named in its text, each as a gauge, its reading large, side by side in
  // one ruled row; none named, the ones with a reading worth a figure.
  import { Gauge } from '@yggi/cell-ui/ui';
  import { lamps } from '../contrib';
  import { lampFace, type FenceProps } from '../contrib/types';

  let { text, fill = false }: FenceProps = $props();
  const DEFAULT = ['clock', 'wires', 'library', 'storage'];
  const ids = $derived(text.split(/[\s,]+/).filter(Boolean));
  const shown = $derived.by(() => {
    const all = lamps(true);
    return (ids.length ? ids : DEFAULT).flatMap((id) => all.filter((l) => l.id === id));
  });
</script>

<section class="gauges" class:fill aria-label="Gauges" style:--n={shown.length || 1}>
  {#each shown as l (l.id)}
    <Gauge label={l.label} {...lampFace(l.state)} says={l.says} value={l.value} unit={l.unit} detail={l.detail} level={l.level} beat={l.beat} href={l.href} />
  {/each}
</section>

<style>
  .gauges {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
    gap: 1px;
    background: var(--line);
    border: 1px solid var(--line);
  }
  .fill {
    height: 100%;
    overflow: hidden;
  }
</style>
