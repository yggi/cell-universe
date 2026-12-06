<script lang="ts">
  // A repository's page (decision 040): what it is, how its pages come in, what may be written, and for the folder that
  // mirrors the library its state here: connected or not, its last sync, what it left for the person to settle.
  import Icon from '../Icon.svelte';
  import { adapterOf, CELLS, mayWrite, type RepositoryPage } from '../../core';
  import { columnsFor } from '../contrib';
  import PageTable from '../PageTable.svelte';
  import { remotes } from '../remotes.svelte';
  import { session } from '../session.svelte';
  import Readout from './Readout.svelte';

  let { page }: { page: RepositoryPage } = $props();
  const adapter = $derived(adapterOf(page.adapter));
  const isMirror = $derived(session.mirrorPage?.name === page.name);
  const report = $derived(isMirror ? session.mirror?.report : undefined);
  const writes = $derived(mayWrite(page, '', adapter));
  const remote = $derived(remotes.states.get(page.name));
  const heads = $derived(remotes.of(page.name).filter((p) => p.kind === 'crate' || p.kind === 'bundle'));
  const when = (iso?: string) => (iso ? new Date(iso).toLocaleString() : 'never');
  const MODES = {
    remote: 'read where it is, never copied',
    pull: 'copied home',
    push: 'written there from home',
    sync: 'both ways, a page changed on both sides merged key by key',
  };
</script>

<Readout
  facts={[
    ['Adapter', adapter ? page.adapter : `${page.adapter}, not in this app`],
    ...(page.address ? [['Address', page.address] as const] : []),
    ['Mode', page.mode],
    ['Access', writes ? 'read and write' : 'read only'],
    ...(page.editable.length ? [['Writes under', page.editable.join(', ')] as const] : []),
    ...(page.scope ? [['Scope', page.scope] as const] : []),
  ]}
/>
<p class="soft">Its pages come in {MODES[page.mode]}.</p>

{#if page.adapter === 'folder'}
  {#if isMirror && session.mirror}
    <p><span class="led on"></span> Connected in this browser to <span class="mono">{session.mirror.folder.name}</span>; last synced {when(session.mirror.synced)}.</p>
    <div class="row">
      <button class="primary" disabled={session.busy} onclick={() => session.syncNow()}><Icon name="sync" />{session.mirror.granted ? 'Sync now' : 'Allow and sync'}</button>
    </div>
    {#if report?.conflicts.length}
      <p class="warn">Left as they are on both sides, for you to settle (edit one side, then sync):</p>
      <ul class="warn">
        {#each report.conflicts as c (c.path)}<li><code>{c.path}</code>: {c.why}</li>{/each}
      </ul>
    {/if}
  {:else if session.mirror}
    <p class="soft">This browser mirrors the library to <span class="mono">{session.mirror.folder.name}</span>, not to this folder; one folder mirrors it at a time.</p>
  {:else if session.canMirror}
    <p class="soft">Not connected in this browser: its folder is picked here once, and then synced.</p>
    <div class="row"><button class="primary" disabled={session.busy} onclick={() => session.pickMirror(page)}>Connect the folder…</button></div>
  {:else}
    <p class="soft">This browser can't pick a folder; the library reaches it by a sync on a desktop.</p>
  {/if}
{:else if page.adapter === CELLS.id}
  {#if remote?.problem}
    <p class="warn">{remote.problem}</p>
  {:else if !remote || remote.reading}
    <p class="soft">
      Reading cells{#if remote?.tag}&nbsp;<code>{remote.tag}</code>{/if}…{#if remote?.fetched}&nbsp;<span class="num">{remote.fetched[0]}</span> of
        <span class="num">{remote.fetched[1]}</span> files from GitHub{/if}
    </p>
  {:else}
    <p class="soft">
      <span class="num">{remote.count}</span> pages read by cells at <code>{remote.tag}</code>: its examples, its fragments by folder, its documents' parts. A query reads them as
      <code>from {page.name} where tags = bass</code>.
    </p>
    {#if remote.skipped.length}<p class="warn">
        Not read: {remote.skipped.slice(0, 5).join('; ')}{remote.skipped.length > 5 ? `; and ${remote.skipped.length - 5} more` : ''}
      </p>{/if}
    <PageTable pages={heads} columns={columnsFor(['crate'])} tickable={false} />
  {/if}
{:else if !adapter}
  <p class="soft">This app has no adapter <code>{page.adapter}</code> yet; the page is kept as it is.</p>
{/if}

<style>
  .row {
    display: flex;
    gap: var(--gap);
    margin: 0.5rem 0;
  }
  .warn {
    color: var(--warn);
  }
  .led {
    display: inline-block;
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: var(--ok, #3c6);
    margin-right: 0.25rem;
  }
</style>
