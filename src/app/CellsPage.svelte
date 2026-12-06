<script lang="ts">
  // A cells page's panel (decision 039): what cells reads in it; hearing it, rendering it and opening it among its
  // neighbours are its actions, in the head (decision 041).
  import type { ItemPage } from '../core';
  import { cellsFile } from '../web/cells/client';
  import { cells } from './cells.svelte';

  let { page }: { page: ItemPage } = $props();
  const role = $derived(page.cells!.role);
  let text = $state('');
  let problem = $state('');
  let id = $state<string | null>(null);

  $effect(() => {
    const p = page;
    text = '';
    problem = '';
    id = null;
    void cells
      .textOf(p)
      .then(async (t) => {
        await cellsFile(`${p.name}.md`, t);
        text = t;
        id = /^id:\s*(\S+)/m.exec(t)?.[1] ?? null;
      })
      .catch((e) => (problem = e instanceof Error ? e.message : String(e)));
  });
</script>

{#if problem}
  <p class="warn">cells can't read this page: {problem}</p>
{:else}
  <p class="soft">
    A cells {role}{#if id}&nbsp;<code>{id}</code>{/if}, read by cells; written and played in Cell studio (decision 003), heard and rendered here by cells itself.
  </p>
  {#if cells.error}<p class="warn">{cells.error}</p>{/if}
{/if}

<style>
  .warn {
    color: var(--warn);
  }
</style>
