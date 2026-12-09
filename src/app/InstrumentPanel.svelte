<script lang="ts">
  // An instrument of cells' panel on its page (decision 122): what its Hear plays it over, chosen in a list whose default
  // suits it, and its knobs, its signature's optional parameters (decision 105), heard as they turn while it plays.
  import type { ItemPage } from '../core';
  import { instrument } from './instrument.svelte';
  import Slider from '../ui/Slider.svelte';
  import Icon from './Icon.svelte';

  let { page }: { page: ItemPage } = $props();

  $effect(() => void instrument.panel(page));
  const knobs = $derived(instrument.panels[page.name] ?? []);
  const list = $derived(instrument.list(page));
  const chosen = $derived(instrument.chosen(page));
</script>

<section class="instrument" aria-label="Play">
  <label class="over">
    <span class="label">Heard over</span>
    {#if list.length}
      <select aria-label="Heard over" value={chosen?.name} onchange={(e) => instrument.pick(page, e.currentTarget.value)}>
        {#each list as a (a.name)}<option value={a.name}>{a.title}</option>{/each}
      </select>
    {:else}
      <span class="soft">
        nothing yet: add the seed (in the palette, Ctrl K), or tag a score {#if instrument.drums(page)}<code>drums</code>{:else}<code>audition</code>{/if}.
      </span>
    {/if}
  </label>
  {#if knobs.length}
    <div class="knobs" role="group" aria-label="Knobs">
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
  {/if}
  {#if instrument.problem}<p class="warn">{instrument.problem}</p>{/if}
</section>

<style>
  .instrument {
    display: flex;
    flex-direction: column;
    gap: var(--cell-ui-space-4);
  }
  .over,
  .knobs {
    display: flex;
    flex-wrap: wrap;
    gap: var(--cell-ui-space-3) var(--cell-ui-space-5);
    align-items: center;
  }
  .label {
    margin: 0;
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
  .soft {
    color: var(--soft);
  }
  .warn {
    color: var(--warn);
    margin: 0;
  }
</style>
