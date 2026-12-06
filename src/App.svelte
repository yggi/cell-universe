<script lang="ts">
  // The shell (decision 017): a bar across the top, then three panes: the library's tree, the open view, and its
  // context. A pane the screen has no room for is a drawer, opened from the bar.
  import Composer from './app/Composer.svelte';
  import CellsView from './app/CellsView.svelte';
  import Context from './app/Context.svelte';
  import Devices from './app/Devices.svelte';
  import { devices } from './app/devices.svelte';
  import Home from './app/Home.svelte';
  import Import from './app/Import.svelte';
  import Record from './app/Record.svelte';
  import MidiLogView from './app/MidiLogView.svelte';
  import KindView from './app/KindView.svelte';
  import { contextFixed, contextWidth, treeFixed, treeWidth } from './app/layout.svelte';
  import Crumbs from './app/Crumbs.svelte';
  import { midiLog } from './app/midilog.svelte';
  import Resizer from './app/Resizer.svelte';
  import PageView from './app/PageView.svelte';
  import { route, VIEWS } from './app/route.svelte';
  import { session } from './app/session.svelte';
  import { pageNamed, remotes } from './app/remotes.svelte';
  import { theme } from './app/theme.svelte';
  import Tree from './app/Tree.svelte';
  import Bell from './app/Bell.svelte';
  import Palette, { type Command } from './app/Palette.svelte';
  import { actionsAnywhere, actionsHere, sectionsHere, type Subject } from './app/contrib';
  import { selection } from './app/selection.svelte';
  import { here } from './app/here.svelte';
  import Dialogs from './app/Dialogs.svelte';
  import TagsView from './app/TagsView.svelte';
  import Toaster from './app/Toaster.svelte';

  session.start();
  devices.connect(true);

  const view = $derived(VIEWS.find((v) => v.id === route.view)!);
  const page = $derived(route.page && route.view !== 'tags' ? (pageNamed(route.page) ?? null) : null);
  // a remote repository's pages are read when the library names it, and forgotten when it doesn't (decision 040)
  $effect(() => {
    void session.library;
    remotes.sync();
  });
  const online = $derived(devices.found.length);
  let treeDrawer = $state<HTMLDialogElement>();
  let contextDrawer = $state<HTMLDialogElement>();
  let main = $state<HTMLElement>();

  // a drawer closes when the view changes, and when the screen grows room for its pane
  $effect(() => {
    void route.view;
    void route.page;
    selection.clear();
    if (treeFixed.current || treeDrawer?.open) treeDrawer?.close();
    main?.scrollTo?.({ top: 0 });
  });
  $effect(() => {
    if (contextFixed.current) contextDrawer?.close();
  });
  /** The context pane stands only when a provider has something to show in it (decision 034). */
  const hasContext = $derived(sectionsHere(here.subject).length > 0);
  const MAC = /mac|iphone|ipad/i.test(globalThis.navigator?.platform ?? '');
  let palette = $state(false);
  let keysSheet = $state<HTMLDialogElement>();
  // the palette offers what the providers offer here, then every library action (decision 034), and the keys' sheet
  const actions: Command[] = $derived([
    ...(here.selected ? actionsHere(here.selected) : []).map((a): Command => ({
      id: `pages:${a.id}`,
      label: `${a.label.replace(/…$/, '')}: ${selection.pages.length} ticked`,
      group: 'Ticked',
      hint: a.hint,
      run: () => void (a.run as (s: Subject) => unknown)(here.selected!),
    })),
    ...actionsAnywhere(here.subject).map((a): Command => ({
      id: `${a.on}:${a.id}`,
      label: a.on === 'page' && here.page ? `${a.label.replace(/…$/, '')}: ${here.page.title}` : a.label,
      group: a.on === 'library' ? 'Actions' : 'Here',
      hint: a.key ?? a.hint,
      run: () => void (a.run as (s: Subject) => unknown)(a.on === 'library' ? { type: 'library' } : here.subject),
    })),
    { id: 'keys', label: 'Keyboard shortcuts', group: 'Actions', hint: '?', run: () => keysSheet?.showModal() },
  ]);
  const typing = (t: EventTarget | null) =>
    t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t instanceof HTMLElement && t.isContentEditable);
  function shortcuts(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      palette = !palette;
    } else if (!typing(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === '?') {
        e.preventDefault();
        keysSheet?.showModal();
      }
    }
  }
  const outside = (d: HTMLDialogElement | undefined) => (e: MouseEvent) => {
    if (e.target === d) d?.close();
  };
</script>

<svelte:window onkeydown={shortcuts} />

<div
  class="shell"
  class:withtree={treeFixed.current}
  class:withcontext={contextFixed.current && hasContext}
  style:--tree-w="{treeWidth.current}px"
  style:--context-w="{contextWidth.current}px"
>
  <header class="bar">
    {#if !treeFixed.current}<button class="ghost icon" aria-label="The library" onclick={() => treeDrawer?.showModal()}>☰</button>{/if}
    <a class="brand" href="#/overview"><span class="mark"></span><span class="word">cell<b>universe</b></span></a>
    <Crumbs />
    <p class="status" class:busy={session.busy} aria-live="polite">
      {#if session.busy}<span class="spin"></span><span>{session.status}</span>{/if}
    </p>
    <button class="find" onclick={() => (palette = true)} title="Go to or do (Ctrl K)"><span>Go to…</span><kbd>{MAC ? '⌘K' : 'Ctrl K'}</kbd></button>
    <a class="midi" href="#/devices" title={devices.midi ? `${online} online` : 'MIDI not connected'}>
      <span class="led" class:on={online > 0} class:idle={!!devices.midi && !online}></span>MIDI{#if online}<span class="num">{online}</span>{/if}
    </a>
    {#if midiLog.recording}<a class="midi rec" href="#/midi" title="The MIDI log is recording a trace"><span class="led"></span>REC</a>{/if}
    <Bell />
    <button class="ghost icon" aria-label="Switch to {theme.mode === 'dark' ? 'light' : 'dark'}" title="Light or dark" onclick={() => theme.toggle()}>
      {theme.mode === 'dark' ? '☀' : '☾'}
    </button>
    {#if !contextFixed.current && hasContext}<button class="ghost icon" aria-label="Context" onclick={() => contextDrawer?.showModal()}>ⓘ</button>{/if}
  </header>

  {#if treeFixed.current}
    <div class="pane tree"><Tree /></div>
    <Resizer width={treeWidth} side="left" column={2} label="The library's width" />
  {/if}

  <main class="pane view" bind:this={main}>
    {#if session.problems.length}
      <div class="problems" role="alert">
        <ul>
          {#each session.problems.slice(0, 20) as p, i (i)}<li>{p}</li>{/each}
          {#if session.problems.length > 20}<li>and {session.problems.length - 20} more</li>{/if}
        </ul>
        <button class="ghost" aria-label="Dismiss" onclick={() => (session.problems = [])}>✕</button>
      </div>
    {/if}
    <div class="inner">
      {#if route.view === 'overview' && !page}
        <Home />
      {:else if route.view === 'import'}
        <Import />
      {:else if route.view === 'record'}
        <Record />
      {:else if route.view === 'midi'}
        <MidiLogView />
      {:else if !session.library}
        <p class="soft">{session.busy ? 'Opening the library…' : 'The library did not open.'}</p>
      {:else if route.view === 'tags'}
        <TagsView />
      {:else if route.view === 'compose'}
        <Composer />
      {:else if route.view === 'cells' && !page}
        <CellsView />
      {:else if page}
        {#key page.name}<PageView {page} />{/key}
      {:else if route.page}
        <p class="soft">No page {route.page} in the library.</p>
      {:else if route.view === 'devices'}
        <Devices />
      {:else if 'kinds' in view}
        {#key view.id}<KindView kinds={view.kinds} />{/key}
      {/if}
    </div>
  </main>

  {#if contextFixed.current && hasContext}
    <div class="pane context"><Context /></div>
    <Resizer width={contextWidth} side="right" column={3} label="The context's width" />
  {/if}
</div>

<Toaster />
<Dialogs />
<Palette {actions} bind:open={palette} />

<dialog bind:this={keysSheet} class="keys" aria-label="Keyboard shortcuts" onclick={outside(keysSheet)}>
  <div class="dhead"><span class="label">Keyboard</span><button class="ghost icon" aria-label="Close" onclick={() => keysSheet?.close()}>✕</button></div>
  <dl>
    <dt><kbd>Ctrl</kbd> <kbd>K</kbd></dt>
    <dd>Go to a page, a view or a tag; make a note or a crate</dd>
    <dt><kbd>/</kbd></dt>
    <dd>Search the tree</dd>
    <dt><kbd>?</kbd></dt>
    <dd>This sheet</dd>
    <dt><kbd>F2</kbd></dt>
    <dd>Rename the open page</dd>
    <dt><kbd>↑</kbd> <kbd>↓</kbd></dt>
    <dd>In the tree: the row above, below</dd>
    <dt><kbd>←</kbd> <kbd>→</kbd></dt>
    <dd>In the tree: close or open a branch, or go to its parent</dd>
    <dt><kbd>Home</kbd> <kbd>End</kbd></dt>
    <dd>In the tree: the first row, the last</dd>
    <dt>a letter</dt>
    <dd>In the tree: the next row it starts</dd>
    <dt><kbd>↵</kbd></dt>
    <dd>Open what is focused</dd>
    <dt><kbd>Alt</kbd> <kbd>←</kbd></dt>
    <dd>Back where you were (the browser's own)</dd>
  </dl>
</dialog>

<dialog bind:this={treeDrawer} class="drawer left" aria-label="The library" onclick={outside(treeDrawer)}>
  <div class="dhead"><span class="label">Library</span><button class="ghost icon" aria-label="Close" onclick={() => treeDrawer?.close()}>✕</button></div>
  {#if !treeFixed.current}<Tree onpicked={() => treeDrawer?.close()} />{/if}
</dialog>
<dialog bind:this={contextDrawer} class="drawer right" aria-label="Context" onclick={outside(contextDrawer)}>
  <div class="dhead"><span class="label">Context</span><button class="ghost icon" aria-label="Close" onclick={() => contextDrawer?.close()}>✕</button></div>
  {#if !contextFixed.current}<Context />{/if}
</dialog>

<style>
  .shell {
    display: grid;
    height: 100dvh;
    grid-template-rows: var(--bar) minmax(0, 1fr);
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: 'bar' 'view';
  }
  .shell.withtree {
    grid-template-columns: var(--tree-w) minmax(0, 1fr);
    grid-template-areas: 'bar bar' 'tree view';
  }
  .shell.withtree.withcontext {
    grid-template-columns: var(--tree-w) minmax(0, 1fr) var(--context-w);
    grid-template-areas: 'bar bar bar' 'tree view context';
  }
  .bar {
    grid-area: bar;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0 0.6rem 0 0.9rem;
    background: var(--panel);
    border-bottom: 1px solid var(--line-strong);
    min-width: 0;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    font: 500 0.8rem var(--mono);
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--soft);
    text-decoration: none;
    flex: none;
  }
  .brand b {
    color: var(--text);
    font-weight: 800;
    margin-left: 0.45em;
  }
  .mark {
    width: 10px;
    height: 10px;
    background: var(--accent);
  }
  .status {
    flex: 1;
    min-width: 0;
    margin: 0;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.5rem;
    font: 0.78rem var(--mono);
    color: var(--soft);
  }
  .status span:last-child {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .status.busy {
    color: var(--accent);
  }
  .spin {
    width: 10px;
    height: 10px;
    border: 2px solid var(--accent);
    border-right-color: transparent;
    border-radius: 50%;
    animation: spin 700ms linear infinite;
    flex: none;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .spin {
      animation: none;
    }
  }
  .find {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 30px;
    padding: 0 0.4rem 0 0.7rem;
    font-size: 0.8rem;
    color: var(--faint);
    background: var(--bg);
    border: 1px solid var(--line-strong);
    flex: 0 1 12rem;
    justify-content: space-between;
    white-space: nowrap;
  }
  .find kbd,
  .keys kbd {
    font: 0.68rem var(--mono);
    border: 1px solid var(--line-strong);
    border-radius: 2px;
    padding: 0 0.3rem;
    color: var(--soft);
  }
  .keys {
    padding: 0;
    width: min(32rem, calc(100vw - 32px));
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--text);
    box-shadow: var(--shadow);
  }
  .keys::backdrop {
    background: rgb(0 0 0 / 45%);
  }
  .keys dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 0.55rem 1rem;
    margin: 0;
    padding: 1rem;
    font-size: 0.85rem;
  }
  .keys dt {
    white-space: nowrap;
    color: var(--soft);
  }
  .keys dd {
    margin: 0;
  }
  .midi {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font: 700 0.72rem var(--mono);
    letter-spacing: 0.1em;
    color: var(--soft);
    text-decoration: none;
    padding: 0.3rem 0.55rem;
    border: 1px solid var(--line-strong);
    border-radius: 2px;
    flex: none;
  }
  .midi.rec {
    color: var(--warn);
    border-color: var(--warn);
  }
  .midi.rec .led {
    background: var(--warn);
    box-shadow: 0 0 6px var(--warn);
  }
  .midi .num {
    color: var(--ok);
  }
  .led {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--faint);
  }
  .led.idle {
    background: var(--soft);
  }
  .led.on {
    background: var(--ok);
    box-shadow: 0 0 6px var(--ok);
  }
  .icon {
    min-width: 36px;
    padding: 0 0.5rem;
    font-size: 1rem;
    flex: none;
  }
  .pane {
    overflow-y: auto;
    min-height: 0;
  }
  .tree {
    grid-area: tree;
    background: var(--panel);
    border-right: 1px solid var(--line);
    overflow: hidden;
  }
  .view {
    grid-area: view;
    background: var(--bg);
  }
  .context {
    grid-area: context;
    background: var(--panel);
    border-left: 1px solid var(--line);
  }
  .inner {
    padding: 1rem clamp(12px, 2vw, 1.75rem) 3rem;
    max-width: 78rem;
  }
  .problems {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
    background: var(--warn-soft);
    border-bottom: 1px solid var(--warn);
    color: var(--warn);
    padding: 0.35rem 0.6rem 0.35rem 1rem;
    font-size: 0.85rem;
  }
  .problems ul {
    flex: 1;
    margin: 0.3rem 0;
    padding-left: 1rem;
    max-height: 9rem;
    overflow-y: auto;
  }
  .problems button {
    color: var(--warn);
  }
  .drawer {
    padding: 0;
    border: 0;
    height: 100dvh;
    max-height: 100dvh;
    background: var(--panel);
    color: var(--text);
    box-shadow: var(--shadow);
    overflow: hidden;
    flex-direction: column;
  }
  .drawer[open] {
    display: flex;
  }
  .drawer.left {
    margin: 0 auto 0 0;
    width: min(20rem, 88vw);
    border-right: 1px solid var(--line-strong);
  }
  .drawer.right {
    margin: 0 0 0 auto;
    width: min(24rem, 92vw);
    border-left: 1px solid var(--line-strong);
    overflow-y: auto;
  }
  .drawer::backdrop {
    background: rgb(0 0 0 / 55%);
  }
  .dhead {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 0.5rem 0 1rem;
    min-height: var(--bar);
    border-bottom: 1px solid var(--line-strong);
    flex: none;
  }
  .drawer.left :global(.tree) {
    flex: 1;
    min-height: 0;
  }
  @media (max-width: 640px) {
    .find kbd,
    .word {
      display: none;
    }
  }
  @media (pointer: coarse) {
    .icon {
      min-width: 44px;
    }
  }
</style>
