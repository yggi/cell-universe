<script lang="ts">
  // What a group of the EP-133's pads holds, under its node in Flow (cell-universe#442): each pad's sound, its level, its
  // pan and how it plays, as the device was last read, to read; read again when asked.
  import type { DevicePage, GraphNode } from '../../../core';
  import { drums } from '../drums.svelte';
  import { groupPads } from './pads.svelte';

  let { page, node }: { page: DevicePage; node: GraphNode } = $props();
  const pads = $derived(node.kind === 'instrument' ? groupPads.of(page, node.part) : []);
  const from = $derived(drums.heldOf(page.name).from);
  const problem = $derived(groupPads.problem[page.name]);
  const reading = $derived(drums.reading === page.name);
</script>

{#if node.kind === 'instrument'}
  {#if pads.length}
    <table aria-label="Its pads">
      <thead><tr><th>Pad</th><th>Sound</th><th class="n">Level</th><th class="n">Pan</th><th>Plays</th></tr></thead>
      <tbody>
        {#each pads as p (p.key)}<tr>
            <td>{p.label}</td>
            <td>{p.name ?? `slot ${p.slot}`}</td>
            <td class="n">{p.level ?? '–'}</td>
            <td class="n">{p.pan ?? '–'}</td>
            <td>{p.mode ?? '–'}</td>
          </tr>{/each}
      </tbody>
    </table>
  {/if}
  {#if problem}<p class="soft small">Its pads weren’t all read: {problem}.</p>{/if}
  <p class="soft small">
    {#if from}As read from {from}.{/if}
    <button type="button" disabled={reading || !drums.canRead(page)} aria-busy={reading} onclick={() => void groupPads.read(page)}>
      {reading ? 'Reading the pads…' : 'Read the pads'}
    </button>
  </p>
{/if}

<style>
  table {
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }
  th {
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--soft);
  }
  th,
  td {
    padding: 0.2rem 1.25rem 0.2rem 0;
    text-align: left;
  }
  .n {
    text-align: right;
  }
</style>
