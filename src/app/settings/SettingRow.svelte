<script lang="ts">
  // One setting (decision 049): its control by its shape, where it is kept, and a reset where it differs from its
  // default. A number is saved when let go, so a slider's drag writes the page once.
  import type { Setting } from '../../core';
  import { session } from '../session.svelte';
  import { settings, shown } from '../settings.svelte';
  import Slider from '../widgets/Slider.svelte';

  let { setting: s }: { setting: Setting } = $props();
  const value = $derived(settings.get(s.key));
  const changed = $derived(!settings.isDefault(s.key));
  const off = $derived(s.where === 'library' && (!session.library || session.busy));
  const id = $derived(`setting-${s.key}`);
  let drag = $state<number | null>(null);
</script>

<div class="row" data-setting={s.key}>
  <div class="what">
    <label for={id}>{s.label}</label>
    {#if s.hint}<p class="soft">{s.hint}</p>{/if}
  </div>
  <div class="how">
    {#if s.shape.type === 'choice'}
      <select {id} {value} disabled={off} onchange={(e) => void settings.set(s, e.currentTarget.value)}>
        {#each s.shape.choices as c (c.id)}<option value={c.id}>{c.label}</option>{/each}
      </select>
    {:else if s.shape.type === 'switch'}
      <input {id} type="checkbox" checked={value === true} disabled={off} onchange={(e) => void settings.set(s, e.currentTarget.checked)} />
    {:else}
      <Slider
        {id}
        min={String(s.shape.min)}
        max={String(s.shape.max)}
        step={String(s.shape.step)}
        value={drag ?? (value as number)}
        disabled={off}
        oninput={(v: number) => (drag = v)}
        onchange={(e: Event) => {
          const v = Number((e.currentTarget as HTMLInputElement).value);
          drag = null;
          void settings.set(s, v);
        }}
      />
      <span class="num">{shown(s, drag ?? value)}</span>
    {/if}
    <span class="where" title={s.where === 'library' ? 'Kept in the library’s settings.md' : 'Kept in this browser'}>{s.where === 'library' ? 'library' : 'this browser'}</span>
    {#if changed}<button class="ghost small" disabled={off} onclick={() => void settings.set(s, undefined)}>Reset</button>{/if}
  </div>
</div>

<style>
  .row {
    display: grid;
    grid-template-columns: minmax(12rem, 1fr) minmax(14rem, 1.2fr);
    gap: 0.5rem 1rem;
    align-items: center;
    padding: 0.6rem 0;
    border-top: 1px solid var(--line);
  }
  .what label {
    font-weight: 600;
  }
  .soft {
    color: var(--soft);
    font-size: 0.9em;
    margin: 0.15rem 0 0;
  }
  .how {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .num {
    min-width: 5rem;
    font-variant-numeric: tabular-nums;
  }
  .where {
    color: var(--soft);
    font-size: 0.8em;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 0 0.35rem;
  }
  @media (max-width: 640px) {
    .row {
      grid-template-columns: 1fr;
    }
  }
</style>
