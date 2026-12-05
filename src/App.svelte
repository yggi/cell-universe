<script lang="ts">
  import Browser from './app/Browser.svelte';
  import Composer from './app/Composer.svelte';
  import Devices from './app/Devices.svelte';
  import Import from './app/Import.svelte';
  import Overview from './app/Overview.svelte';
  import { route, VIEWS } from './app/route.svelte';
  import { session } from './app/session.svelte';

  session.resume();
  const count = (kind: string) => [...(session.library?.pages.values() ?? [])].filter((p) => p.kind === kind).length;
  const KIND = { samples: 'sample', patches: 'patch', projects: 'project', sets: 'set', cells: 'cells' } as Record<string, string>;
</script>

<div class="shell">
  <nav aria-label="Views">
    <a class="brand" href="#/overview">cell-universe</a>
    <ul>
      {#each VIEWS as v (v.id)}
        <li>
          <a href="#/{v.id}" aria-current={route.view === v.id ? 'page' : undefined}>
            {v.label}
            {#if KIND[v.id] && session.library}<span class="n">{count(KIND[v.id]!)}</span>{/if}
          </a>
        </li>
      {/each}
    </ul>
    <p class="where">{session.store ? session.store.label : 'No library open'}</p>
  </nav>

  <main>
    {#if session.status || session.problems.length}
      <div class="messages" aria-live="polite">
        {#if session.status}<p class="status">{session.status}</p>{/if}
        {#if session.problems.length}
          <ul class="problems">
            {#each session.problems.slice(0, 20) as p, i (i)}<li>{p}</li>{/each}
            {#if session.problems.length > 20}<li>and {session.problems.length - 20} more</li>{/if}
          </ul>
        {/if}
      </div>
    {/if}

    {#if route.view === 'overview'}
      <Overview />
    {:else if !session.library && route.view !== 'devices' && route.view !== 'import'}
      <p>Open a library first: <a href="#/overview">Library</a>.</p>
    {:else if route.view === 'samples'}
      <Browser kinds={['sample']} empty="No samples yet: import WAV files or a pack." />
    {:else if route.view === 'patches'}
      <Browser kinds={['patch']} empty="No patches yet: import a Circuit Tracks pack." />
    {:else if route.view === 'projects'}
      <Browser kinds={['project']} intro="A project is kept as its file; it plays its pack's samples and patches by slot." />
    {:else if route.view === 'sets'}
      <Browser kinds={['set', 'snapshot']} intro="A set keeps pages together, in a device's slots for a pack." />
    {:else if route.view === 'cells'}
      <Browser kinds={['cells', 'prose', 'config']} intro="Cells fragments and pieces, kept here and written in Cell studio; other notes and configurations." />
    {:else if route.view === 'devices'}
      <Devices />
    {:else if route.view === 'compose'}
      <Composer />
    {:else if route.view === 'import'}
      <Import />
    {/if}
  </main>
</div>

<style>
  :global(:root) {
    color-scheme: light dark;
    --gap: 1rem;
    --line: color-mix(in srgb, CanvasText 15%, transparent);
    --soft: color-mix(in srgb, CanvasText 60%, transparent);
    --accent: #4f6bd8;
    --accent-soft: color-mix(in srgb, #4f6bd8 18%, Canvas);
    --ok-soft: color-mix(in srgb, #2f9e5b 22%, Canvas);
    --warn: #b45309;
    --warn-soft: color-mix(in srgb, #b45309 22%, Canvas);
  }
  :global(body) {
    margin: 0;
    font-family: system-ui, sans-serif;
    background: Canvas;
    color: CanvasText;
  }
  :global(button) {
    min-height: 44px;
    padding: 0 1rem;
    border-radius: 6px;
    border: 1px solid var(--line);
    background: color-mix(in srgb, CanvasText 6%, Canvas);
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  :global(button:disabled) {
    opacity: 0.5;
    cursor: default;
  }
  :global(a) {
    color: var(--accent);
  }
  .shell {
    display: grid;
    grid-template-columns: 13rem minmax(0, 1fr);
    min-height: 100vh;
  }
  nav {
    border-right: 1px solid var(--line);
    padding: 1rem 0.5rem;
    position: sticky;
    top: 0;
    height: 100vh;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .brand {
    font-weight: 600;
    text-decoration: none;
    color: inherit;
    padding: 0 0.75rem 0.5rem;
  }
  nav ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  nav li a {
    display: flex;
    justify-content: space-between;
    align-items: center;
    min-height: 44px;
    padding: 0 0.75rem;
    border-radius: 6px;
    text-decoration: none;
    color: inherit;
  }
  nav a[aria-current='page'] {
    background: var(--accent-soft);
  }
  .n {
    color: var(--soft);
    font-size: 0.85em;
    font-variant-numeric: tabular-nums;
  }
  .where {
    margin-top: auto;
    color: var(--soft);
    font-size: 0.85em;
    padding: 0 0.75rem;
  }
  main {
    padding: 1rem 16px 2rem;
    min-width: 0;
    max-width: 90rem;
  }
  .messages {
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 0.25rem 1rem;
    margin-bottom: 1rem;
  }
  .status {
    color: var(--soft);
  }
  .problems {
    color: var(--warn);
    padding-left: 1.2rem;
  }
  @media (max-width: 720px) {
    .shell {
      grid-template-columns: minmax(0, 1fr);
    }
    nav {
      position: sticky;
      height: auto;
      border-right: 0;
      border-bottom: 1px solid var(--line);
      padding: 0.5rem 16px;
      background: Canvas;
      z-index: 1;
    }
    nav ul {
      flex-direction: row;
      overflow-x: auto;
      scrollbar-width: none;
    }
    nav li a {
      white-space: nowrap;
      gap: 0.4rem;
    }
    .where {
      display: none;
    }
  }
</style>
