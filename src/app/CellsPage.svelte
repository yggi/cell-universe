<script lang="ts">
  // A cells page's panel (decision 039): what cells reads in it, heard here, rendered to a recording, opened in the Cells view.
  import type { ItemPage } from '../core';
  import { cellsFile } from '../web/cells/client';
  import { cells } from './cells.svelte';
  import { route } from './route.svelte';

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

  const busy = $derived(!!cells.busy && cells.busy !== page.name);
  function open(): void {
    cells.focus = id;
    route.go('cells');
  }
</script>

{#if problem}
  <p class="warn">cells can't read this page: {problem}</p>
{:else}
  <p class="soft">
    A cells {role}{#if id}&nbsp;<code>{id}</code>{/if}, read by cells; written and played in Cell studio (decision 003), heard and rendered here by cells itself.
  </p>
  <div class="row">
    <button class="primary" disabled={!text || busy} onclick={() => cells.hear(page.name, role, text)}>
      {cells.heard === page.name ? 'Stop' : cells.busy === page.name ? 'Rendering…' : 'Hear'}
    </button>
    <button disabled={!text || busy} onclick={() => cells.render(page.name, role, text, page.title, `[[${page.name}]]`)}>Render to a recording</button>
    {#if role === 'fragment'}<button disabled={!id} onclick={open}>Its neighbours in Cells</button>{:else}<button onclick={() => route.go('cells')}>Cells</button>{/if}
  </div>
  {#if cells.error}<p class="warn">{cells.error}</p>{/if}
{/if}

<style>
  .row {
    display: flex;
    gap: var(--gap);
    flex-wrap: wrap;
  }
  .warn {
    color: var(--warn);
  }
</style>
