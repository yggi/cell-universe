<script lang="ts">
  // The batch pass over recordings (decision 033): each measured in turn in the worker, its fresh suggestions listed
  // with the measures ticked and the guesses not, then all the ticked added at once with one Undo.
  import type { ItemPage, Suggestion } from '../core';
  import { addTags } from './pages.svelte';
  import { hrefOf } from './route.svelte';
  import { session } from './session.svelte';
  import { suggestFor } from '../core';
  import { featuresFor, freshOf, isGuess } from './suggest.svelte';
  import { Meter } from '@yggi/cell-ui/ui';

  let { pages, onclose }: { pages: readonly ItemPage[]; onclose: () => void } = $props();

  interface Row {
    readonly page: ItemPage;
    readonly fresh: readonly Suggestion[];
    readonly failed?: true;
  }
  let rows = $state.raw<Row[]>([]);
  let done = $state(0);
  /** Ticked suggestions, as `page tag`. */
  let on = $state<Record<string, boolean>>({});
  const key = (p: ItemPage, t: string) => `${p.name} ${t}`;

  $effect(() => {
    const list = pages;
    let stop = false;
    rows = [];
    done = 0;
    on = {};
    void (async () => {
      for (const page of list) {
        const f = await featuresFor(page);
        if (stop) return;
        const fresh = f ? freshOf(page, suggestFor(f, { title: page.title }).tags) : [];
        for (const s of fresh) on[key(page, s.tag)] = !isGuess(s);
        rows = [...rows, f ? { page, fresh } : { page, fresh, failed: true }];
        done++;
      }
    })();
    return () => (stop = true);
  });

  const shown = $derived(rows.filter((r) => r.fresh.length || r.failed));
  const chosen = $derived(rows.map((r) => ({ page: r.page, tags: r.fresh.filter((s) => on[key(r.page, s.tag)]).map((s) => s.tag) })).filter((c) => c.tags.length));
  const count = $derived(chosen.reduce((n, c) => n + c.tags.length, 0));
  async function apply() {
    if (await addTags(chosen)) onclose();
  }
</script>

<section class="suggest" aria-label="Suggest tags">
  <header class="cell-ui-bar">
    <h2>Suggest tags</h2>
    <span class="soft">
      {done < pages.length ? `Measuring ${done + 1} of ${pages.length}…` : `${pages.length} measured, ${shown.length} with something to add`} · measures ticked, guesses left for you
    </span>
    <div class="end">
      <button class="primary" disabled={!count || session.busy} onclick={apply}>Add {count} tag{count === 1 ? '' : 's'}</button>
      <button class="ghost" onclick={onclose}>Close</button>
    </div>
  </header>
  <div class="measured"><Meter thin progress value={pages.length ? done / pages.length : 0} label="Measured" text="{done} of {pages.length}" /></div>
  <ul class="cell-ui-pane" style:--lay-max="22rem">
    {#each shown as r (r.page.name)}
      <li class="cell-ui-row">
        <a href={hrefOf('recordings', r.page.name)}>{r.page.title}</a>
        {#if r.failed}
          <span class="soft">couldn't be measured</span>
        {:else}
          {#each r.fresh as s (s.tag)}
            <label class="cell-ui-chip guess" class:weak={isGuess(s)} title={s.why}><input type="checkbox" bind:checked={on[key(r.page, s.tag)]} />{s.tag}</label>
          {/each}
        {/if}
      </li>
    {/each}
  </ul>
</section>

<style>
  .suggest {
    border: 1px solid var(--accent);
    background: var(--panel);
    padding: 0.6rem var(--gap);
    margin: 0 0 var(--gap);
  }
  h2 {
    font-size: 1rem;
    margin: 0;
  }
  .measured {
    margin: 0.4rem 0;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    --lay-gap: var(--cell-ui-space-2);
    padding: 0.3rem 0;
    border-top: 1px solid var(--line);
  }
  li > a {
    min-width: 12rem;
    flex: 0 1 16rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* every chip a suggestion (dashed); a guess, left unticked, dimmer than a measure */
  label {
    cursor: pointer;
  }
  .weak {
    border-color: var(--line-strong);
    color: var(--soft);
  }
  label input {
    margin: 0;
  }
  .soft {
    color: var(--soft);
    font-size: 0.85em;
  }
</style>
