<script lang="ts">
  import { hrefOf } from './route.svelte';
  // Where the library lives: its home in this browser, whether the browser keeps it, and the folder that mirrors it
  // (decision 015), or the SilverBullet space it is kept in where the app is served beside one (decision 060).
  import { remotes } from './remotes.svelte';
  import Icon from './Icon.svelte';
  import { session } from './session.svelte';

  const mb = (n?: number) => (n === undefined ? '?' : n < 1e9 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e9).toFixed(2)} GB`);
  const when = (iso?: string) => (iso ? new Date(iso).toLocaleString() : 'never');
  const report = $derived(session.backend?.report ?? session.mirror?.report);
  const share = $derived(session.storage?.used !== undefined && session.storage.quota ? Math.min(100, (100 * session.storage.used) / session.storage.quota) : 0);
  // a section of the context, given its subject (decision 034), which it does not need
  let {}: { subject?: unknown } = $props();
</script>

<div class="storage">
  <div class="block">
    <p class="row"><strong>Home</strong><span class="soft">this browser</span></p>
    <div class="track"><div class="fill" style:width="{Math.max(share, 0.5)}%"></div></div>
    <p class="row num small"><span>{mb(session.storage?.used)}</span><span class="soft">of {mb(session.storage?.quota)}</span></p>
    {#if session.storage?.persisted}
      <p class="ok small">■ Kept by the browser</p>
    {:else}
      <p class="warn small">The browser may clear it when space runs short.</p>
      <button disabled={session.busy} onclick={() => session.keep()}>Ask the browser to keep it</button>
    {/if}
  </div>

  <div class="block">
    {#if session.backend}
      {@const b = session.backend}
      <p class="row"><strong>Kept in SilverBullet</strong><a class="mono" href="{b.space}/" target="_blank" rel="noreferrer">{b.space}</a></p>
      <p class="soft small">
        This browser keeps a working copy, synced as you change it and every few seconds: pages whole, a recording's file fetched when it is wanted ({session.lazy.size} left in the space).
        Last synced {when(b.synced)}{b.syncing ? ' · syncing…' : ''}.
      </p>
      {#if b.problem}<p class="warn small">{b.problem}</p>{/if}
      <div class="actions">
        <button class="primary" disabled={session.busy} onclick={() => session.syncBackend()}><Icon name="sync" />Sync now</button>
        <button class="ghost" onclick={() => window.open(`${b.space}/`, '_blank', 'noreferrer')}>Open SilverBullet</button>
      </div>
      {#if report?.conflicts.length}
        <p class="warn small">Left as they are on both sides, for you to settle (edit one side, it syncs):</p>
        <ul class="warn small">
          {#each report.conflicts as c (c.path)}<li><code>{c.path}</code>: {c.why}</li>{/each}
        </ul>
      {/if}
      {#if report?.later.length}<p class="soft small">Changed there while the sync ran, so left for the next: {report.later.map((c) => c.path).join(', ')}.</p>{/if}
      {#if remotes.states.size}<p class="soft small">Other spaces are repositories of their own, under Repositories.</p>{/if}
    {:else if session.mirror}
      <p class="row"><strong>Mirror</strong><span class="mono">{session.mirror.folder.name}</span></p>
      <p class="soft small">
        Last synced {when(session.mirror.synced)}{#if session.mirrorPage}
          · <a href={hrefOf('repositories', session.mirrorPage.name)}>its repository page</a>{:else}
          · its repository page comes with the next sync{/if}
      </p>
      <div class="actions">
        <button class="primary" disabled={session.busy} onclick={() => session.syncNow()}><Icon name="sync" />{session.mirror.granted ? 'Sync now' : 'Allow and sync'}</button>
        <button class="ghost" disabled={session.busy} onclick={() => session.forgetMirror()}>Forget</button>
      </div>
      {#if report?.conflicts.length}
        <p class="warn small">Left as they are on both sides, for you to settle (edit one side, then sync):</p>
        <ul class="warn small">
          {#each report.conflicts as c (c.path)}<li><code>{c.path}</code>: {c.why}</li>{/each}
        </ul>
      {/if}
      {#if report?.later.length}<p class="soft small">Changed there while the sync ran, so left for the next: {report.later.map((c) => c.path).join(', ')}.</p>{/if}
    {:else if session.canMirror}
      <p class="row"><strong>Mirror</strong><span class="soft">none</span></p>
      <p class="soft small">
        A folder on this computer can mirror the library, so its pages are where you can see them, version them or open them in SilverBullet; a folder that is a library already
        comes home at the first sync.
      </p>
      <button disabled={session.busy} onclick={() => session.pickMirror()}>Mirror to a folder…</button>
    {:else}
      <p class="soft small">This browser can't pick a folder: the library lives here, and reaches a desktop by a sync there.</p>
    {/if}
  </div>
</div>

<style>
  .storage {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
  }
  .block {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    align-items: flex-start;
  }
  p {
    margin: 0;
  }
  .row {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    width: 100%;
    font-size: 0.875rem;
  }
  .mono {
    overflow-wrap: anywhere;
  }
  .track {
    width: 100%;
    height: 6px;
    background: var(--raise);
    border: 1px solid var(--line);
  }
  .fill {
    height: 100%;
    background: var(--accent);
  }
  .small {
    font-size: 0.8rem;
  }
  .ok {
    color: var(--soft);
  }
  .warn {
    color: var(--warn);
  }
  ul {
    margin: 0;
    padding-left: 1rem;
  }
  .actions {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
</style>
