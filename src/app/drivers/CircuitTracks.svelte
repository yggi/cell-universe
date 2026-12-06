<script lang="ts">
  // The Circuit Tracks' panel: its two synths, each with the patch in its working memory (CIRCUIT-HACKS-RC, read).
  import { categoryName, isItem, type DevicePage } from '../../core';
  import { devices } from '../devices.svelte';
  import { session } from '../session.svelte';

  let { page, compact = false }: { page: DevicePage; compact?: boolean } = $props();
  const holding = $derived(devices.holdingOf(page));
  const items = $derived([...(session.library?.pages.values() ?? [])].filter(isItem));
  const synths = $derived(
    [1, 2].map((n) => {
      const p = holding?.placements.find((x) => x.slot === `synth-${n}`);
      const item = p?.item ? items.find((i) => i.hash === p.item) : undefined;
      const category = typeof item?.meta.category === 'number' ? categoryName(item.meta.category) : undefined;
      return { n, name: p?.name, item, category };
    }),
  );
</script>

<div class="synths" class:compact>
  {#each synths as s (s.n)}
    <div class="synth">
      <p class="label">Synth {s.n}</p>
      {#if s.name}
        <p class="patch">
          {#if s.item}<a href="#/instruments/{s.item.name}">{s.name}</a>{:else}{s.name}{/if}
        </p>
        <p class="sub">{s.category ?? 'patch'}</p>
      {:else}
        <p class="patch empty">——</p>
        <p class="sub">not read</p>
      {/if}
    </div>
  {/each}
</div>

<style>
  .synths {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1px;
    background: var(--line);
    border: 1px solid var(--line);
  }
  .synth {
    background: var(--bg);
    padding: 0.8rem 0.9rem;
    min-width: 0;
  }
  p {
    margin: 0;
  }
  .patch {
    font: 700 1.35rem/1.2 var(--mono);
    letter-spacing: 0.02em;
    margin-top: 0.45rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .compact .patch {
    font-size: 1.05rem;
  }
  .patch a {
    color: var(--text);
    text-decoration: none;
  }
  .patch a:hover {
    color: var(--accent);
  }
  .empty {
    color: var(--faint);
  }
  .sub {
    font-size: 0.78rem;
    color: var(--soft);
    margin-top: 0.2rem;
  }
</style>
