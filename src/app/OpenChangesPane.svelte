<script lang="ts">
  // Every page's open changes (decision 201), opened from the bar's count: each picked kept on its page or reverted,
  // a closed page's too where its draft holds them (decision 211), saved where the person says with what is heard then said
  // beside it, what waits for its transport played again.
  import { OpenChanges } from '../ui/changes';
  import { heardOnce } from '../core';
  import './draft-pages';
  import { drafts, LAYERED } from './drafts.svelte';
  import { session } from './session.svelte';
  import { notify } from './notify.svelte';
  import { pageHref } from './route.svelte';
  import { pageNamed } from './remotes.svelte';
  import { setups } from './setups.svelte';

  /** Where changes are saved that isn't a page's name. */
  const [PAGES, SETUP, LAYER] = ['#pages', '#setup', '#layer'];

  let { open = $bindable(false) }: { open?: boolean } = $props();
  let picked = $state(new Set<string>());

  const groups = $derived(
    drafts.all.map((x) => ({
      key: x.key,
      title: x.title,
      kind: x.kind,
      open: !!x.draft,
      held: !!x.kept,
      keeps: !!x.draft?.write || !!x.kept,
      listed: !!x.draft && !x.draft.set,
      changes: x.changes,
    })),
  );
  // (what was open as it opened is picked: the list is for keeping)
  let seen = false;
  $effect(() => {
    if (!open) return void (seen = false);
    if (seen) return;
    seen = true;
    picked = new Set(groups.filter((g) => g.open).flatMap((g) => g.changes.map((c) => c.id)));
  });

  function revert(ids: ReadonlySet<string>) {
    const n = drafts.revert(ids);
    if (n) notify(`Reverted ${n} change${n === 1 ? '' : 's'}.`, 'ok');
  }
  function restart() {
    for (const x of drafts.all) if (x.changes.some((c) => c.waits)) x.draft?.restart?.();
  }
  // where the picked go (decision 211): their own pages, a setup or a layer there is, a new one of either
  let to = $state<string>(PAGES);
  let title = $state('');
  let takeOut = $state(true);
  let saving = $state(false);
  const targets = $derived(open ? setups.layerPages() : []);
  const target = $derived(targets.find((t) => t.page.name === to)?.page);
  // (one that went meanwhile)
  $effect(() => {
    if (open && ![PAGES, SETUP, LAYER].includes(to) && !target) to = PAGES;
  });
  const loaded = $derived(setups.loadedPage());
  const titleOf = (n: string) => pageNamed(n)?.title ?? n;
  const s = (n: number) => (n === 1 ? '' : 's');
  /** What saving the picked there does: how many go, and what is heard then. */
  function plan(mine: ReadonlySet<string>, keepable: ReadonlySet<string>) {
    const laid = setups.placed(drafts.layerOf(to === PAGES ? keepable : mine).changes);
    const n = to === PAGES ? keepable.size : laid.length;
    const folded = loaded && setups.folded(loaded);
    const heard = to === SETUP ? { hidden: [], silent: false } : heardOnce(laid, to === PAGES ? undefined : to, folded);
    return { n, stay: mine.size - n, laid, ...heard };
  }
  async function save(mine: ReadonlySet<string>, keepable: ReadonlySet<string>) {
    const p = plan(mine, keepable);
    if (!p.n || saving) return;
    saving = true;
    try {
      const { changes, stage } = drafts.layerOf(mine);
      // (by the pages they are of: what a layer can't keep stays open)
      const went = new Set(
        drafts.all
          .filter((x) => LAYERED.has(x.kind))
          .flatMap((x) => x.changes.map((c) => c.id))
          .filter((id) => mine.has(id)),
      );
      const name = title.trim() || `${p.n} change${s(p.n)}`;
      if (to === PAGES) {
        const n = await drafts.keep(keepable);
        if (n) notify(`Kept ${n} change${s(n)} on ${n === 1 ? 'its page' : 'their pages'}.`, 'ok');
      } else {
        const ok =
          to === SETUP
            ? await setups.keepLayer(title.trim() || `${loaded?.title ?? 'Changes'}, ${name}`, changes, stage)
            : to === LAYER
              ? await setups.newLayer(name, p.laid)
              : target && (await setups.layOn(target, p.laid));
        if (!ok) return;
        // (heard there: an open page's are under it at once, a closed one's let go of; not heard: each page as saved)
        if (p.silent) drafts.revert(went);
        else drafts.forget(went);
      }
      if (p.hidden.length && takeOut) await setups.takeOut(p.hidden);
      title = '';
    } finally {
      saving = false;
    }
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
    <OpenChanges {groups} bind:picked onrevert={revert} onrestart={restart} ongo={go}>
      {#snippet ways(mine, keepable)}
        {@const p = plan(mine, keepable)}
        <div class="row to">
          <label class="grow">
            <span class="soft small">Save to</span>
            <select bind:value={to} aria-label="Save to">
              <option value={PAGES}>Their own pages</option>
              <optgroup label="New">
                {#if session.layered}<option value={LAYER}>A new layer</option>{/if}
                <option value={SETUP}>A new setup on {loaded?.title ?? 'what is plugged in'}, loaded</option>
              </optgroup>
              {#each [true, false] as on (on)}
                {@const list = targets.filter((t) => t.on === on)}
                {#if list.length}
                  <optgroup label={on ? 'On now' : 'Not on now'}>
                    {#each list as t (t.page.name)}<option value={t.page.name}>{t.page.title}</option>{/each}
                  </optgroup>
                {/if}
              {/each}
            </select>
          </label>
          {#if to === SETUP || to === LAYER}
            <input type="text" class="grow" aria-label="Its title" placeholder={to === SETUP ? 'The setup’s title' : 'The layer’s title'} bind:value={title} />
          {/if}
          <button type="button" disabled={!p.n || saving} onclick={() => void save(mine, keepable)}>Save {p.n || ''}</button>
        </div>
        {#if mine.size}
          <p class="soft small heard" role="status">
            {#if p.n && p.silent}{p.n === 1 ? 'It stops' : 'They stop'} being heard: {to === LAYER ? 'a new layer' : (target?.title ?? to)} isn’t on, a setup has to have it among its
              layers.
            {:else if p.n && !p.hidden.length}Heard as now.{/if}
            {#if p.stay}{p.stay} stay{p.stay === 1 ? 's' : ''} open: {to === PAGES
                ? 'a score’s are saved as a layer, a setup or a play of its own.'
                : 'kept on their own pages alone.'}{/if}
          </p>
          {#if p.hidden.length}
            <label class="small heard">
              <input type="checkbox" bind:checked={takeOut} />
              Take {p.hidden.length} out of {[...new Set(p.hidden.map((h) => titleOf(h.by)))].join(', ')}, which set{new Set(p.hidden.map((h) => h.by)).size === 1 ? 's' : ''}
              {p.hidden.length === 1 ? 'it' : 'them'} too and would be heard instead
            </label>
          {/if}
        {/if}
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
  .to {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }
  .to .grow {
    flex: 1 1 12rem;
  }
  .to label {
    display: grid;
    gap: 0.2rem;
  }
  .heard {
    margin: 0.4rem 0 0;
  }
  .close {
    position: absolute;
    top: 0.6rem;
    right: 0.6rem;
  }
</style>
