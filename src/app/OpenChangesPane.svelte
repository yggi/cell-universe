<script lang="ts">
  // Every page's open changes (decision 201), opened from the bar's count: each picked kept on its page or reverted,
  // a closed page's gone to, what waits for its transport played again.
  import { OpenChanges } from '../ui/changes';
  import { drafts } from './drafts.svelte';
  import { notify } from './notify.svelte';
  import { pageHref } from './route.svelte';
  import { pageNamed } from './remotes.svelte';
  import { setups } from './setups.svelte';

  let { open = $bindable(false) }: { open?: boolean } = $props();
  let picked = $state(new Set<string>());

  const groups = $derived(
    drafts.all.map((x) => ({ key: x.key, title: x.title, kind: x.kind, open: !!x.draft, keeps: !!x.draft?.write, listed: !!x.draft && !x.draft.set, changes: x.changes })),
  );
  // (what was open as it opened is picked: the list is for keeping)
  let seen = false;
  $effect(() => {
    if (!open) return void (seen = false);
    if (seen) return;
    seen = true;
    picked = new Set(groups.filter((g) => g.open).flatMap((g) => g.changes.map((c) => c.id)));
  });

  async function keep(ids: ReadonlySet<string>) {
    const n = await drafts.keep(ids);
    if (n) notify(`Kept ${n} change${n === 1 ? '' : 's'} on ${n === 1 ? 'its page' : 'their pages'}.`, 'ok');
  }
  function revert(ids: ReadonlySet<string>) {
    const n = drafts.revert(ids);
    if (n) notify(`Reverted ${n} change${n === 1 ? '' : 's'}.`, 'ok');
  }
  function restart() {
    for (const x of drafts.all) if (x.changes.some((c) => c.waits)) x.draft?.restart?.();
  }
  // (kept as a layer, decision 201: a play's stage and a mix alone; a setup on the one loaded now, then loaded)
  let layerTitle = $state('');
  async function keepLayer(ids: ReadonlySet<string>) {
    const { changes, stage } = drafts.layerOf(ids);
    if (!changes.length) return;
    const title = layerTitle.trim() || `${setups.loadedPage()?.title ?? 'Changes'}, ${changes.length} change${changes.length === 1 ? '' : 's'}`;
    const name = await setups.keepLayer(title, changes, stage);
    if (!name) return;
    drafts.forget(
      new Set(
        drafts.all
          .flatMap((x) => x.changes)
          .filter((c) => ids.has(c.id) && changes.some((k) => k.page === c.page))
          .map((c) => c.id),
      ),
    );
    layerTitle = '';
    notify(`Kept ${changes.length} change${changes.length === 1 ? '' : 's'} as the layer ${title}, loaded; the pages stay as saved.`, 'ok');
  }
  function go(key: string) {
    const name = drafts.all.find((x) => x.key === key)?.page;
    const p = name ? pageNamed(name) : undefined;
    if (p) location.hash = pageHref(p);
  }
</script>

<svelte:window onkeydown={(e) => open && e.key === 'Escape' && (open = false)} />

{#if open}
  <aside class="pane" aria-label="Open changes pane">
    <button type="button" class="ghost small close" aria-label="Close the open changes" onclick={() => (open = false)}>✕</button>
    <OpenChanges {groups} bind:picked onkeep={keep} onrevert={revert} onrestart={restart} ongo={go}>
      {#snippet ways(mine)}
        {@const layered = drafts.layerOf(mine).changes.length}
        <div class="row layer">
          <input type="text" class="grow" aria-label="The layer’s title" placeholder={`A layer on ${setups.loadedPage()?.title ?? 'what is plugged in'}`} bind:value={layerTitle} />
          <button type="button" disabled={!layered} title="A setup of these changes over the one loaded now, the pages left as saved" onclick={() => void keepLayer(mine)}>
            Keep {layered || ''} as a layer
          </button>
        </div>
      {/snippet}
    </OpenChanges>
  </aside>
{/if}

<style>
  .pane {
    position: fixed;
    top: 3rem;
    right: 0.5rem;
    width: min(36rem, calc(100vw - 1rem));
    max-height: calc(100vh - 4rem);
    overflow: auto;
    z-index: 30;
    padding: 0.9rem 1rem;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius, 6px);
    box-shadow: var(--shadow, 0 8px 24px rgb(0 0 0 / 0.4));
  }
  .layer {
    display: flex;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }
  .layer .grow {
    flex: 1;
  }
  .close {
    position: absolute;
    top: 0.6rem;
    right: 0.6rem;
  }
</style>
