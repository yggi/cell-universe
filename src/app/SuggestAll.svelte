<script lang="ts">
  // The batch pass over recordings (decision 033): each measured in turn in the worker, its fresh suggestions listed
  // with the measures ticked and the guesses not, then all the ticked added at once with one Undo.
  import type { ItemPage, Suggestion } from '../core';
  import { addTags } from './pages.svelte';
  import { route } from './route.svelte';
  import { session } from './session.svelte';
  import { featuresFor, freshOf, isGuess, suggestTags } from './suggest.svelte';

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
        const fresh = f ? freshOf(page, suggestTags(f)) : [];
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
  <header>
    <h2>Suggest tags</h2>
    <span class="soft">
      {done < pages.length ? `Measuring ${done + 1} of ${pages.length}…` : `${pages.length} measured, ${shown.length} with something to add`} · measures ticked, guesses left for you
    </span>
    <div class="ops">
      <button class="primary" disabled={!count || session.busy} onclick={apply}>Add {count} tag{count === 1 ? '' : 's'}</button>
      <button class="ghost" onclick={onclose}>Close</button>
    </div>
  </header>
  <progress max={pages.length} value={done}></progress>
  <ul>
    {#each shown as r (r.page.name)}
      <li>
        <a href="#/recordings/{r.page.name}" onclick={(e) => (e.preventDefault(), route.go('recordings', r.page.name))}>{r.page.title}</a>
        {#if r.failed}
          <span class="soft">couldn't be measured</span>
        {:else}
          {#each r.fresh as s (s.tag)}
            <label class="chip" class:guess={isGuess(s)} title={s.why}><input type="checkbox" bind:checked={on[key(r.page, s.tag)]} />{s.tag}</label>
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
  header {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.8rem;
    align-items: center;
  }
  h2 {
    font-size: 1rem;
    margin: 0;
  }
  .ops {
    margin-left: auto;
    display: flex;
    gap: 0.4rem;
  }
  progress {
    width: 100%;
    height: 3px;
    margin: 0.4rem 0;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    max-height: 22rem;
    overflow: auto;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    align-items: center;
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
  .chip {
    display: inline-flex;
    gap: 0.25rem;
    align-items: center;
    font-size: 0.75rem;
    padding: 0.05rem 0.4rem;
    border: 1px dashed var(--accent);
    border-radius: 2px;
    cursor: pointer;
  }
  .chip.guess {
    border-color: var(--line-strong);
    color: var(--soft);
  }
  .chip input {
    margin: 0;
  }
  .soft {
    color: var(--soft);
    font-size: 0.85em;
  }
</style>
