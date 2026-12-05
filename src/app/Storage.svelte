<script lang="ts">
  // Where the library lives: its home in this browser, whether the browser keeps it, and the folder that mirrors it
  // (decision 015).
  import { session } from './session.svelte';

  const mb = (n?: number) => (n === undefined ? '?' : n < 1e9 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e9).toFixed(2)} GB`);
  const when = (iso?: string) => (iso ? new Date(iso).toLocaleString() : 'never');
  const report = $derived(session.mirror?.report);
</script>

<section class="storage">
  <h3>Where it lives</h3>
  <p>
    <strong>Home: this browser's storage</strong>, {mb(session.storage?.used)} used of {mb(session.storage?.quota)}.
    {#if session.storage?.persisted}
      The browser keeps it.
    {:else}
      The browser may clear it when space runs short.
      <button disabled={session.busy} onclick={() => session.keep()}>Ask the browser to keep it</button>
    {/if}
  </p>
  {#if session.mirror}
    <p>
      <strong>Mirror: {session.mirror.folder.name}</strong>, last synced {when(session.mirror.synced)}.
      <button disabled={session.busy} onclick={() => session.syncNow()}>{session.mirror.granted ? 'Sync now' : 'Allow and sync'}</button>
      <button class="quiet" disabled={session.busy} onclick={() => session.forgetMirror()}>Forget the mirror</button>
    </p>
    {#if report?.conflicts.length}
      <p class="warn">Left as they are on both sides, for you to settle (edit one side, then sync):</p>
      <ul class="warn">
        {#each report.conflicts as c (c.path)}<li><code>{c.path}</code>: {c.why}</li>{/each}
      </ul>
    {/if}
  {:else if session.canMirror}
    <p>
      A folder on this computer can mirror the library, so its pages are where you can see them, version them or open them in SilverBullet; a folder that is a library already comes
      home at the first sync.
      <button disabled={session.busy} onclick={() => session.pickMirror()}>Mirror to a folder…</button>
    </p>
  {:else}
    <p class="soft">This browser can't pick a folder: the library lives here, and reaches a desktop by a sync there.</p>
  {/if}
</section>

<style>
  .storage {
    margin-top: 1.5rem;
    max-width: 48rem;
  }
  .soft {
    color: var(--soft);
  }
  .warn {
    color: var(--warn);
  }
  button {
    margin-left: 0.25rem;
  }
  .quiet {
    opacity: 0.8;
  }
</style>
