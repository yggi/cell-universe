<script lang="ts">
  // A repository's page (decision 040): what it is, how its pages come in, what may be written, and for the folder that
  // mirrors the library its state here: connected or not, its last sync, what it left for the person to settle.
  import { adapterOf, mayWrite, type RepositoryPage } from '../../core';
  import { session } from '../session.svelte';
  import Readout from './Readout.svelte';

  let { page }: { page: RepositoryPage } = $props();
  const adapter = $derived(adapterOf(page.adapter));
  const isMirror = $derived(session.mirrorPage?.name === page.name);
  const report = $derived(isMirror ? session.mirror?.report : undefined);
  const writes = $derived(mayWrite(page, '', adapter));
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
      <button class="primary" disabled={session.busy} onclick={() => session.syncNow()}>{session.mirror.granted ? '⇄ Sync now' : '⇄ Allow and sync'}</button>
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
