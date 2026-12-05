<script lang="ts">
  // The library at a glance: what it holds by kind, what is kept twice, what could not be read.
  import { migrateLibrary, KINDS, FORMAT } from '../core';
  import { readBytes } from '../web/store';
  import { route, viewOf } from './route.svelte';
  import { session } from './session.svelte';

  const library = $derived(session.library);
  const counts = $derived.by(() => {
    const c = new Map<string, number>();
    for (const p of library?.pages.values() ?? []) c.set(p.kind, (c.get(p.kind) ?? 0) + 1);
    return [...KINDS, 'prose'].map((k) => [k, c.get(k) ?? 0] as const);
  });
  const old = $derived(library?.format && library.format !== FORMAT);

  const upgrade = () =>
    session.task('Upgrading the library…', async () => {
      if (!session.store || !library) return;
      const texts: Record<string, string> = { 'universe.md': new TextDecoder().decode(await readBytes(session.store, 'universe.md')) };
      for (const name of library.pages.keys()) texts[`${name}.md`] = new TextDecoder().decode(await readBytes(session.store, `${name}.md`));
      const files = migrateLibrary(texts);
      await session.write(files);
      session.status = `The library is in ${FORMAT} now: ${files.length} page${files.length === 1 ? '' : 's'} rewritten, a line or two each.`;
    });
</script>

{#if !library}
  <section class="welcome">
    <h2>Open a library</h2>
    <p>A library is a folder of markdown pages beside their files: recordings, scores, instruments, processors, bundles, crates, devices and cells fragments (decision 012).</p>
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
  {#if old}
    <section class="upgrade">
      <p>
        <strong>This library is in {library.format}.</strong> It reads as it is. Upgrading writes {FORMAT}: a sample becomes a recording, a patch an instrument, a config data, a
        project, a set with slots or a snapshot a bundle, a set without slots a crate; `created` becomes `added`, and a page named in a link becomes its wiki link, so SilverBullet
        sees it (decision 012). A page changes by a line or two, a list of links by its lines.
      </p>
      <button disabled={session.busy} onclick={upgrade}>Upgrade the library</button>
    </section>
  {/if}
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
  .upgrade {
    border: 1px solid var(--accent);
    border-radius: 8px;
    padding: 0 1rem 1rem;
    margin-bottom: 1rem;
  }
  .welcome {
    max-width: 40rem;
  }
</style>
