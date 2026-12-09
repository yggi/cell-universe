<script lang="ts">
  // An instrument of cells' knobs on its page (decisions 122 and 125): its signature's optional parameters (decision
  // 105), heard as they turn while its keys auto-play; what they auto-play is the play panel's, above.
  import type { ItemPage } from '../core';
  import { instrument } from './instrument.svelte';
  import Slider from '../ui/Slider.svelte';
  import Icon from './Icon.svelte';

  let { page }: { page: ItemPage } = $props();

  $effect(() => void instrument.panel(page));
  const knobs = $derived(instrument.panels[page.name] ?? []);
</script>

{#if knobs.length}
  <section class="instrument" aria-label="Knobs">
    <div class="knobs">
      {#each knobs as k (k.name)}
        {@const v = instrument.value(page, k)}
        <label class="knob" title={k.live ? `${k.name}: heard as it turns` : `${k.name}: heard on the next beat${k.why ? ` (${k.why})` : ''}`}>
          <span class="name">{k.name}</span>
          <Slider min="0" max="1" step="0.01" value={v} aria-label={k.name} oninput={(x) => instrument.turn(page, k, x)} />
          <span class="num">{v.toFixed(2)}</span>
        </label>
      {/each}
      {#if instrument.turned(page)}<button type="button" class="ghost" onclick={() => instrument.reset(page)}><Icon name="undo" />Defaults</button>{/if}
    </div>
  </section>
{/if}

<style>
  .knobs {
    display: flex;
    flex-wrap: wrap;
    gap: var(--cell-ui-space-3) var(--cell-ui-space-5);
    align-items: center;
  }
  .knob {
    display: grid;
    grid-template-columns: 4.5rem minmax(7rem, 12rem) 2.5rem;
    gap: var(--cell-ui-space-3);
    align-items: center;
  }
  .name {
    font-family: var(--mono);
    font-size: 0.85rem;
  }
</style>
