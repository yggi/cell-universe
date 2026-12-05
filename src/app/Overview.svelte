<script lang="ts">
  // The library at a glance: what it holds by kind, what is kept twice, what could not be read.
  import { KINDS } from '../core';
  import { route, viewOf } from './route.svelte';
  import { session } from './session.svelte';

  const library = $derived(session.library);
  const counts = $derived.by(() => {
    const c = new Map<string, number>();
    for (const p of library?.pages.values() ?? []) c.set(p.kind, (c.get(p.kind) ?? 0) + 1);
    return [...KINDS, 'cells', 'prose'].map((k) => [k, c.get(k) ?? 0] as const);
  });
</script>

{#if !library}
  <section class="welcome">
    <h2>Open a library</h2>
    <p>A library is a folder of markdown pages beside their files: samples, patches, projects, sets and cells fragments.</p>
    <p>
      <strong>This browser's storage</strong> needs no permission and suits the tablet. <strong>A folder</strong> on the desktop keeps the pages where you can see them, version them,
      or open them in SilverBullet.
    </p>
    <div class="row">
      <button disabled={session.busy} onclick={() => session.open('browser')}>Use this browser's storage</button>
      {#if 'showDirectoryPicker' in globalThis}<button disabled={session.busy} onclick={() => session.open('folder')}>Pick a folder…</button>{/if}
    </div>
  </section>
{:else}
  <h2>{library.name ?? 'Library'} <span class="soft">in {session.store?.label}</span></h2>
  <div class="grid">
    {#each counts as [kind, n] (kind)}
      <button class="tile" onclick={() => route.go(viewOf(kind))} disabled={viewOf(kind) === 'overview'}>
        <span class="n">{n}</span><span>{kind}{n === 1 ? '' : 's'}</span>
      </button>
    {/each}
  </div>
  {#if library.duplicates.size}
    <h3>Kept twice</h3>
    <p class="soft">The same bytes on more than one page: one item, kept twice.</p>
    <ul>
      {#each [...library.duplicates] as [hash, names] (hash)}
        <li><code>{hash.slice(7, 19)}…</code> {names.join(', ')}</li>
      {/each}
    </ul>
  {/if}
  {#if library.problems.length}
    <h3>Pages that could not be read ({library.problems.length})</h3>
    <ul class="warn">
      {#each library.problems as p, i (i)}<li><code>{p.page}:{p.line}</code> {p.message}</li>{/each}
    </ul>
  {/if}
  <div class="row">
    <button onclick={() => route.go('import')}>Import…</button>
    <button onclick={() => route.go('compose')}>Compose a pack</button>
  </div>
{/if}

<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
    gap: 0.5rem;
  }
  .tile {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    padding: 0.75rem 1rem;
    min-height: 4.5rem;
  }
  .n {
    font-size: 1.6em;
    font-variant-numeric: tabular-nums;
  }
  .soft {
    color: var(--soft);
    font-weight: normal;
  }
  .warn {
    color: var(--warn);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 1rem;
  }
  .welcome {
    max-width: 40rem;
  }
</style>
