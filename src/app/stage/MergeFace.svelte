<script lang="ts">
  // Merge's two rules where notes are made one again (decision 193 step 4): a key struck twice at once, and how many sound.
  import type { MergeRules } from '../../core';
  import { Segmented } from '@yggi/cell-ui/ui';

  let { rules, label, onchange }: { rules: MergeRules; label: string; onchange: (rules: MergeRules) => void } = $props();

  const SAME = [
    { value: 'once' as const, label: 'Once', title: 'A key two parts strike together is struck once' },
    { value: 'both' as const, label: 'Both', title: 'A key two parts strike together is struck twice' },
  ];
  const AT_ONCE = [
    { value: 'all' as const, label: 'All', title: 'Every note sounds' },
    { value: 'newest' as const, label: 'Newest', title: 'One note at a time: each ends as the next is struck' },
  ];
</script>

<div class="merge-face" role="group" aria-label={label}>
  <span class="soft">Same key</span>
  <Segmented small label="{label}: a key struck twice at once" options={SAME} value={rules.same} onchange={(same) => onchange({ ...rules, same })} />
  <span class="soft">At once</span>
  <Segmented small label="{label}: how many notes sound" options={AT_ONCE} value={rules.atOnce} onchange={(atOnce) => onchange({ ...rules, atOnce })} />
</div>

<style>
  .merge-face {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 0.25rem 0.5rem;
    align-items: center;
    justify-items: start;
    font-size: 0.85em;
  }
  .soft {
    color: var(--soft);
  }
</style>
