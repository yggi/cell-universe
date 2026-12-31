<script lang="ts">
  import { typing, Spinner, Hairline, Splitter, type PaletteCommand as Command, DialogHost as Dialogs, Toaster } from '@yggi/cell-ui/ui';
  import { untrack } from 'svelte';
  import Icon from './app/Icon.svelte';
  import { playback } from './app/playback.svelte';
  // The shell (decision 017): a bar across the top, then three panes: the library's tree, the open view, and the side
  // pane, its tabs the bar's icons (decision 076). A pane the screen has no room for is a drawer, opened from the bar.
  import Side from './app/side/Side.svelte';
  import SideTabs from './app/side/SideTabs.svelte';
  import { sidebar } from './app/sidebar.svelte';
  import { devices } from './app/devices.svelte';
  import { clocks } from './app/clock.svelte';
  import { chains } from './app/chains.svelte';
  import { mainChain } from './app/main-chain.svelte';
  import { setups } from './app/setups.svelte';
  import { patchbay } from './app/patch.svelte';
  // each device's state follows the wire from the start, whatever view is open (decision 074)
  import './app/states.svelte';
  import { contextFixed, contextWidth, treeFixed, treeWidth } from './app/layout.svelte';
  import Playback from './app/Playback.svelte';
  import Crumbs from './app/Crumbs.svelte';
  import { alarm, errorText } from './app/alarms';
  import PageView from './app/PageView.svelte';
  import { route } from './app/route.svelte';
  import { changes, undoChange } from './app/changes.svelte';
  import { session } from './app/session.svelte';
  import { remotes } from './app/remotes.svelte';
  import { writeViews } from './app/views.svelte';
  // light or dark, applied as the app starts; switched in Settings and the palette
  import './app/theme.svelte';
  import Tree from './app/Tree.svelte';
  import GoTo from './app/GoTo.svelte';
  import OpenChangesPane from './app/OpenChangesPane.svelte';
  import { drafts } from './app/drafts.svelte';
  import { actionsAnywhere, actionsHere, screenOf, type Subject } from './app/contrib';
  import { selection } from './app/selection.svelte';
  import { here } from './app/here.svelte';
  import PagePick from './app/PagePick.svelte';
  import AddDevice from './app/describe/AddDevice.svelte';
  import EntryForm from './app/describe/EntryForm.svelte';
  import type { EntryOptions } from './app/describe/describe.svelte';
  import SamplesPick from './app/SamplesPick.svelte';
  import type { SamplesOptions } from './app/samples.svelte';
  import { dialogs, type PickOptions } from './app/dialogs.svelte';
  import { notices } from './app/notify.svelte';
  import { attention } from './app/attention/attention.svelte';
  import { history } from './app/journal/history.svelte';
  import { agent } from './app/agent.svelte';
  // last: it reaches the devices, which the app's own imports load first (the states read them as they start)
  import { background } from './app/background.svelte';
  // the loaded setup's ranges watched, a value outside said once (decision 168)
  import './app/setups/ranges.svelte';
  import { recorder } from './app/record.svelte';

  // what a closed tab recorded in the background offered again once the library is open (decision 088)
  void session
    .start()
    .then(writeViews)
    .then(() => background.look());
  devices.connect(true);
  void devices.scanAudio();
  // the agent's bridge linked again when it was as the app was last left (decision 057)
  agent.resume();

  const screen = $derived(screenOf(route.view));
  const page = $derived(here.page ?? null);
  // a remote repository's pages are read when the library names it, and forgotten when it doesn't (decision 040)
  $effect(() => {
    void session.library;
    remotes.sync();
  });
  // drafts this browser still holds are written once the library that keeps them is open (decision 211)
  $effect(() => {
    void session.library;
    drafts.settle();
  });
  let treeDrawer = $state<HTMLDialogElement>();
  let contextDrawer = $state<HTMLDialogElement>();
  let main = $state<HTMLElement>();

  // a new view or page: nothing ticked (decision 036), the tree's drawer closed, the top of the view; resizing the
  // window is none of these, so it reads only the route
  // a device that leads is followed (decision 080), again as MIDI connects or the choice changes
  $effect(() => {
    void devices.midi;
    void clocks.chosen;
    return untrack(() => clocks.followLeader());
  });
  // the patch the app runs on passes what is played on (decision 095), again as MIDI connects, devices come and go, or it changes
  $effect(() => {
    void [devices.midi, devices.found, patchbay.chosen, session.library];
    return untrack(() => patchbay.run());
  });
  // its chains into pages of cells play their instruments (decision 133), again as the patch, the devices or the library change
  $effect(() => {
    void [devices.midi, devices.found, patchbay.chosen, session.library];
    return untrack(() => chains.run(patchbay.chosen));
  });
  // the loaded setup's main chain on everything this computer plays (decision 184), again as the setup or its main chain change
  const mainOf = $derived(JSON.stringify(setups.loadedPage()?.mix?.main ?? []));
  $effect(() => {
    const main = JSON.parse(mainOf) as string[];
    return untrack(() => mainChain.run(main));
  });
  $effect(() => {
    void route.view;
    void route.page;
    untrack(() => {
      selection.clear();
      treeDrawer?.close();
      main?.scrollTo?.({ top: 0 });
    });
  });
  // the tree's drawer closes when the screen grows room for its pane
  $effect(() => {
    if (treeFixed.current) untrack(() => treeDrawer?.close());
  });
  // the side pane's drawer follows the bar's tabs where the screen has no room for the pane, and closes when it grows room
  $effect(() => {
    const open = sidebar.drawer && !contextFixed.current;
    untrack(() => {
      if (open && !contextDrawer?.open) contextDrawer?.showModal();
      else if (!open && contextDrawer?.open) contextDrawer.close();
    });
  });
  $effect(() => {
    if (contextFixed.current) untrack(() => (sidebar.drawer = false));
  });
  // what asks for attention, its moments as conditions begin and end (decision 175)
  $effect(() => attention.watch());
  // and kept in the library's `.history/`, read back as it opens (decision 176)
  $effect(() => history.watch());
  // a problem never moves the view (decision 174): a new one is told as a toast that offers the system tab's list, where
  // each is taken away or ignored; one an alarm raised was told already, as its error
  let toldProblems = new Set<string>();
  $effect(() => {
    const shown = session.shownProblems;
    untrack(() => {
      const fresh = shown.filter((p) => !toldProblems.has(p.key) && !notices.history.some((n) => n.text === p.text));
      toldProblems = new Set(shown.map((p) => p.key));
      if (!fresh.length) return;
      const text = fresh.length === 1 ? fresh[0]!.text : `${fresh.length} problems: ${fresh[0]!.text}, and more.`;
      notices.notify(text, 'warn', { label: 'Show', run: () => sidebar.show('system') });
    });
  });
  // a view that fails raises an alarm: an error notice and a problem the system tab lists (decision 081)
  const report = (what: string) => (e: unknown) => alarm(what, e);
  const MAC = /mac|iphone|ipad/i.test(globalThis.navigator?.platform ?? '');
  let palette = $state(false);
  let changesOpen = $state(false);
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
    ...(changes.latest
      ? [{ id: 'undo', label: `Undo: ${changes.latest.what}`, group: 'Actions', hint: MAC ? '⌘ Z' : 'Ctrl Z', run: () => void undoChange() } satisfies Command]
      : []),
    { id: 'keys', label: 'Keyboard shortcuts', group: 'Actions', hint: '?', run: () => keysSheet?.showModal() },
    { id: 'sampler', label: 'Sample recorder', group: 'Actions', run: openSampler },
  ]);
  function shortcuts(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      palette = !palette;
    } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z' && !typing(e.target)) {
      // the library's last change undone (decision 062); in a field the browser's own undo stays
      e.preventDefault();
      if (changes.latest && !session.busy) void undoChange();
    } else if (!typing(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === '?') {
        e.preventDefault();
        keysSheet?.showModal();
      }
    }
  }
  /** The sample recorder's sheet, from anywhere (decision 090): on the Record view, open. */
  function openSampler(): void {
    route.go('record');
    recorder.sheet = true;
  }
  const outside = (d: HTMLDialogElement | undefined) => (e: MouseEvent) => {
    if (e.target === d) d?.close();
  };
</script>

<svelte:window onkeydown={shortcuts} />

<div
  class="shell"
  class:withtree={treeFixed.current}
  class:withcontext={contextFixed.current && sidebar.open}
  style:--tree-w="{treeWidth.current}px"
  style:--context-w="{contextWidth.current}px"
>
  <header class="bar">
    {#if !treeFixed.current}<button class="ghost icon" aria-label="The library" onclick={() => treeDrawer?.showModal()}><Icon name="menu" /></button>{/if}
    <a class="brand" href="#/overview"><span class="mark"></span><span class="word">cell<b>universe</b></span></a>
    <Crumbs />
    <p class="status" class:busy={session.busy} aria-live="polite">
      {#if session.busy}<Spinner label="Working" /><span>{session.progress}</span>{/if}
    </p>
    <Playback />
    <button class="find" onclick={() => (palette = true)} title="Go to or do (Ctrl K)">
      <span><Icon name="search" size="1em" /><span class="wide">Go to…</span></span><kbd>{MAC ? '⌘K' : 'Ctrl K'}</kbd>
    </button>
    {#if drafts.count}
      <button
        class="open-changes ghost"
        aria-expanded={changesOpen}
        onclick={() => (changesOpen = !changesOpen)}
        title="Every page's changes not kept yet: keep or revert them (decision 201)"
      >
        <span class="dot" aria-hidden="true"></span>{drafts.count} open change{drafts.count === 1 ? '' : 's'}
      </button>
    {/if}
    <SideTabs />
    <!-- the bar's hairline (decision 089): the beat while the clock runs, steady while something plays, turning while
         the app works, and nothing while all rests -->
    {#if clocks.run}<Hairline motion="throbbing" intensity="bright" beat={60_000 / clocks.run.bpm} />
    {:else if playback.now}<Hairline intensity="bright" />
    {:else if session.busy}<Hairline motion="rotating" />{/if}
  </header>

  {#if treeFixed.current}
    <div class="pane tree"><Tree /></div>
    <Splitter width={treeWidth} side="left" column={2} row={2} label="The library's width" />
  {/if}

  <main class="pane view" bind:this={main}>
    <div class="inner" class:full={screen?.full && !page && !route.page}>
      <!-- a view that fails says so and the rest of the app goes on; its error among the problems, to be retried -->
      <svelte:boundary onerror={report('This view')}>
        <!-- the view's screen, as its provider declares it (decision 042) -->
        {#if screen?.early}
          <screen.component {...screen.props} />
        {:else if !session.library}
          <p class="soft">
            {#if session.busy}<Spinner label="Opening" /> Opening the library…{:else}The library did not open.{/if}
          </p>
        {:else if screen?.owns}
          <screen.component {...screen.props} />
        {:else if page}
          {#key page.name}<PageView {page} />{/key}
        {:else if route.page}
          <p class="soft">No page {route.page} in the library.</p>
        {:else if screen}
          {#key screen.view}<screen.component {...screen.props} />{/key}
        {/if}
        {#snippet failed(error, reset)}
          <div class="failed" role="alert">
            <p><strong>This view failed.</strong> {errorText(error)}</p>
            <button onclick={reset}>Try again</button>
          </div>
        {/snippet}
      </svelte:boundary>
    </div>
  </main>

  {#if contextFixed.current && sidebar.open}
    <div class="pane context">
      <svelte:boundary onerror={report('The side pane')}>
        <Side />
        {#snippet failed(error, reset)}
          <div class="failed" role="alert">
            <p><strong>This tab failed.</strong> {errorText(error)}</p>
            <button onclick={reset}>Try again</button>
          </div>
        {/snippet}
      </svelte:boundary>
    </div>
    <Splitter width={contextWidth} side="right" column={3} row={2} label="The context's width" />
  {/if}
</div>

<Toaster {notices} />
<Dialogs {dialogs}>
  {#snippet custom(o, take)}
    {#if o.kind === 'pick'}<PagePick o={o as PickOptions & typeof o} {take} />{:else if o.kind === 'device'}<AddDevice {take} />{:else if o.kind === 'said'}<EntryForm
        o={o as EntryOptions & typeof o}
        {take}
      />{:else if o.kind === 'samples'}<SamplesPick o={o as SamplesOptions & typeof o} {take} />{/if}
  {/snippet}
</Dialogs>
<GoTo {actions} bind:open={palette} />
<OpenChangesPane bind:open={changesOpen} />

<dialog bind:this={keysSheet} class="keys" aria-label="Keyboard shortcuts" onclick={outside(keysSheet)}>
  <div class="dhead"><span class="label">Keyboard</span><button class="ghost icon" aria-label="Close" onclick={() => keysSheet?.close()}><Icon name="close" /></button></div>
  <dl>
    <dt><kbd>Ctrl</kbd> <kbd>K</kbd></dt>
    <dd>Go to a page, a view or a tag; make a note or a crate</dd>
    <dt><kbd>/</kbd></dt>
    <dd>Search the tree</dd>
    <dt><kbd>?</kbd></dt>
    <dd>This sheet</dd>
    <dt><kbd>Ctrl</kbd> <kbd>Z</kbd></dt>
    <dd>Undo the library's last change; the bell lists the others</dd>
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
  <div class="dhead"><span class="label">Library</span><button class="ghost icon" aria-label="Close" onclick={() => treeDrawer?.close()}><Icon name="close" /></button></div>
  {#if !treeFixed.current}<Tree onpicked={() => treeDrawer?.close()} />{/if}
</dialog>
<dialog bind:this={contextDrawer} class="drawer right" aria-label="Side pane" onclick={outside(contextDrawer)} onclose={() => (sidebar.drawer = false)}>
  {#if !contextFixed.current && sidebar.drawer}
    <svelte:boundary onerror={report('The side pane')}>
      <Side drawer />
      {#snippet failed(error, reset)}
        <div class="failed" role="alert">
          <p><strong>This tab failed.</strong> {errorText(error)}</p>
          <button onclick={reset}>Try again</button>
        </div>
      {/snippet}
    </svelte:boundary>
  {/if}
</dialog>

<style>
  .shell {
    display: grid;
    /* fixed to the screen: nothing can scroll the bar away, whatever a pane holds or a phone's browser does */
    position: fixed;
    inset: 0;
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
    position: relative;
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
  /* the mark: the spectrum, the app's signature, in a square */
  .mark {
    width: 10px;
    height: 10px;
    background: var(--spectrum);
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
    color: var(--text);
  }
  .open-changes {
    display: inline-flex;
    gap: 0.4rem;
    align-items: center;
    white-space: nowrap;
  }
  .open-changes .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--look);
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
  .find span {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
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
  /* a page that fills the pane (a device's part, decision 091): the pane does not scroll, its panels do */
  .inner:has(:global(article.fit)) {
    height: 100%;
    box-sizing: border-box;
    padding-bottom: 1rem;
  }
  /* a screen that fills the view (decision 089): all of it in sight, its parts scrolling inside themselves */
  .inner.full {
    height: 100%;
    max-width: none;
    padding: 10px clamp(10px, 1.2vw, 16px);
  }
  @media (max-width: 760px) {
    .inner.full {
      height: auto;
    }
  }
  .failed {
    border: 1px solid var(--warn);
    padding: 0.75rem 1rem;
    margin: 1rem;
    display: flex;
    gap: 1rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .failed p {
    margin: 0;
    flex: 1;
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
  /* a phone's bar: the signet, where the page is, and icons */
  @media (max-width: 640px) {
    .find kbd,
    .find .wide,
    .word,
    .wide {
      display: none;
    }
    .bar {
      gap: 0.3rem;
      padding: 0 0.25rem 0 0.4rem;
    }
    .find {
      flex: none;
      padding: 0 0.6rem;
      background: transparent;
      border-color: transparent;
    }
  }
  @media (pointer: coarse) {
    .icon {
      min-width: 44px;
    }
  }
</style>
