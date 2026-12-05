<script lang="ts">
  import Browser from './app/Browser.svelte';
  import Composer from './app/Composer.svelte';
  import Devices from './app/Devices.svelte';
  import { devices } from './app/devices.svelte';
  import Import from './app/Import.svelte';
  import Overview from './app/Overview.svelte';
  import { ABOUT, route, VIEWS } from './app/route.svelte';
  import { session } from './app/session.svelte';

  session.resume();
  devices.connect(true);
  const count = (kinds: readonly string[]) => [...(session.library?.pages.values() ?? [])].filter((p) => kinds.includes(p.kind)).length;
  const groups = [...new Set(VIEWS.map((v) => v.group))];
  const view = $derived(VIEWS.find((v) => v.id === route.view)!);
  const online = $derived(devices.found.length);
</script>

<div class="shell">
  <nav aria-label="Views">
    <a class="brand" href="#/overview">cell-universe</a>
    {#each groups as g (g)}
      {#if g}<p class="group">{g}</p>{/if}
      <ul>
        {#each VIEWS.filter((v) => v.group === g) as v (v.id)}
          <li>
            <a href="#/{v.id}" aria-current={route.view === v.id ? 'page' : undefined}>
              {v.label}
              {#if 'kinds' in v && session.library}<span class="n">{count(v.kinds)}</span>{:else if v.id === 'devices' && online}<span class="n on">{online} online</span>{/if}
            </a>
          </li>
        {/each}
      </ul>
    {/each}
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
    {:else if route.view === 'devices'}
      <Devices />
    {:else if route.view === 'import'}
      <Import />
    {:else if !session.library}
      <p>Open a library first: <a href="#/overview">Library</a>.</p>
    {:else if route.view === 'compose'}
      <Composer />
    {:else if 'kinds' in view}
      {#key view.id}
        <Browser
          kinds={view.kinds}
          intro={view.kinds
            .map((k) => ABOUT[k])
            .filter(Boolean)
            .join(' ')}
          empty="Nothing here yet: import, or tell a page it is one."
        />
      {/key}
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
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .group {
    margin: 0.75rem 0 0;
    padding: 0 0.75rem;
    font-size: 0.75em;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--soft);
  }
  .n.on {
    color: #2f9e5b;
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
    min-height: 40px;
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
      overflow-y: visible;
      border-right: 0;
      border-bottom: 1px solid var(--line);
      padding: 0.5rem 16px;
      background: Canvas;
      z-index: 1;
    }
    nav {
      flex-direction: row;
      overflow-x: auto;
      scrollbar-width: none;
      align-items: center;
    }
    nav ul {
      flex-direction: row;
    }
    .group {
      display: none;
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
