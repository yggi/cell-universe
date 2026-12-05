<script lang="ts">
  import Browser from './app/Browser.svelte';
  import Composer from './app/Composer.svelte';
  import Devices from './app/Devices.svelte';
  import { devices } from './app/devices.svelte';
  import Import from './app/Import.svelte';
  import { sidebar } from './app/layout.svelte';
  import Overview from './app/Overview.svelte';
  import { ABOUT, route, VIEWS } from './app/route.svelte';
  import { session } from './app/session.svelte';

  session.start();
  devices.connect(true);
  const count = (kinds: readonly string[]) => [...(session.library?.pages.values() ?? [])].filter((p) => kinds.includes(p.kind)).length;
  const groups = [...new Set(VIEWS.map((v) => v.group))];
  const view = $derived(VIEWS.find((v) => v.id === route.view)!);
  const online = $derived(devices.found.length);
  let drawer = $state<HTMLDialogElement>();
  // the drawer closes when a view is picked, and when the screen grows wide enough for the sidebar
  $effect(() => {
    void route.view;
    if (sidebar.current || drawer?.open) drawer?.close();
  });
  // a status fades after a while once nothing runs; a problem stays until it is dismissed
  $effect(() => {
    if (!session.status || session.busy) return;
    const shown = session.status;
    const t = setTimeout(() => session.status === shown && !session.busy && (session.status = ''), 8000);
    return () => clearTimeout(t);
  });
</script>

{#snippet views()}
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
  <p class="where">{session.store ? session.store.label : 'No library open'}{session.mirror ? `, mirrored to ${session.mirror.folder.name}` : ''}</p>
{/snippet}

<div class="shell" class:narrow={!sidebar.current}>
  {#if sidebar.current}
    <nav aria-label="Views">
      <a class="brand" href="#/overview">cell-universe</a>
      {@render views()}
    </nav>
  {:else}
    <header class="top">
      <button class="menu" aria-label="Views" onclick={() => drawer?.showModal()}>☰</button>
      <a class="brand" href="#/overview">cell-universe</a>
      <span class="here">{view.label}</span>
      {#if online}<a class="n on" href="#/devices">{online} online</a>{/if}
    </header>
  {/if}

  <main>
    {#if session.status || session.problems.length}
      <div class="messages" aria-live="polite">
        {#if session.status}<p class="status">{session.status}</p>{/if}
        {#if !session.busy}<button class="dismiss" aria-label="Dismiss" onclick={() => ((session.status = ''), (session.problems = []))}>✕</button>{/if}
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

<dialog
  bind:this={drawer}
  class="drawer"
  aria-label="Views"
  onclick={(e) => {
    if (e.target === drawer) drawer?.close();
  }}
>
  <nav aria-label="Views">
    <a class="brand" href="#/overview">cell-universe</a>
    {@render views()}
  </nav>
</dialog>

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
    min-height: 100dvh;
  }
  nav {
    border-right: 1px solid var(--line);
    padding: 1rem 0.5rem;
    position: sticky;
    top: 0;
    height: 100dvh;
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
  .shell.narrow {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }
  .top {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.25rem 16px;
    background: Canvas;
    border-bottom: 1px solid var(--line);
  }
  .top .brand {
    padding: 0;
  }
  .here {
    color: var(--soft);
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .menu {
    padding: 0 0.75rem;
    font-size: 1.2em;
  }
  .drawer {
    margin: 0 auto 0 0;
    padding: 0;
    border: 0;
    width: min(18rem, 85vw);
    height: 100dvh;
    max-height: 100dvh;
    background: Canvas;
    color: CanvasText;
    border-right: 1px solid var(--line);
  }
  .drawer::backdrop {
    background: color-mix(in srgb, CanvasText 25%, transparent);
  }
  .drawer nav {
    position: static;
    height: 100%;
    border-right: 0;
  }
  .messages {
    position: relative;
    padding-right: 3.5rem;
  }
  .dismiss {
    position: absolute;
    top: 0.25rem;
    right: 0.25rem;
    padding: 0 0.75rem;
    border: 0;
    background: transparent;
    color: var(--soft);
  }
  @media (pointer: coarse) {
    nav li a {
      min-height: 44px;
    }
  }
</style>
