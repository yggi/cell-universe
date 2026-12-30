<script lang="ts">
  // A setup's changes to other pages and the plays it arms (decision 201), on its Overview: each change by its page and
  // where, what it was under it when kept and what the page says now; each play with Play under it and what its stage
  // needs of a setup (a device plugged in, its sound back), read from its pages under the layer, never written.
  import { isItem, valueWords as controlWords, type ItemPage, type SetupChange, type SetupPage } from '../../core';
  import { valueWords } from '../../core/changes';
  import { parametersOf } from '../states.svelte';
  import { Dot } from '@yggi/cell-ui/ui';
  import { layerKeyOf, toggleLayered } from '../item/hearing.svelte';
  import { playback } from '../playback.svelte';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import { devices } from '../devices.svelte';
  import { savedNeedsOf } from '../stage/saved-stage';
  import { overPlay } from '../../core/perform/play-place';
  import type { StageNeed } from '../../core/perform/stage-model';

  let { page }: { page: SetupPage } = $props();
  const folded = $derived((void session.library, setups.folded(page)));
  const changes = $derived(folded.setup.changes ?? []);
  const stage = $derived(folded.armed);
  const loaded = $derived(setups.loaded === page.name);
  const pageOf = (n: string) => session.library?.pages.get(n);
  const titleOf = (n: string) => pageOf(n)?.title ?? n;
  /** What each play it arms needs, read from its pages with the layer's values over them (#466 item 3). */
  let needs = $state.raw<Readonly<Record<string, readonly StageNeed[]>>>({});
  $effect(() => {
    const all = changes;
    const armed = stage.map(pageOf).filter((p): p is ItemPage => !!p && isItem(p) && p.kind === 'score');
    void devices.found;
    let gone = false;
    void Promise.all(armed.map(async (p) => [p.name, await savedNeedsOf(p, (x) => overPlay(x, all, p.name)).catch(() => undefined)] as const)).then((read) => {
      if (!gone) needs = Object.fromEntries(read.filter((x): x is readonly [string, StageNeed[]] => !!x[1]));
    });
    return () => (gone = true);
  });
  const byPage = $derived([...new Set(changes.map((c) => c.page))].map((p) => ({ page: p, changes: changes.filter((c) => c.page === p) as SetupChange[] })));
</script>

{#if changes.length || stage.length}
  <section class="layer" aria-label="What it changes">
    <h3>
      What it changes
      <span class="soft small">
        {changes.length} change{changes.length === 1 ? '' : 's'} over {byPage.length} page{byPage.length === 1 ? '' : 's'}, heard while it is loaded{loaded ? ' (it is)' : ''}; the
        pages stay as saved
      </span>
    </h3>
    <ul class="pages">
      {#each byPage as g (g.page)}
        {@const p = pageOf(g.page)}
        <li>
          <span class="head">
            {#if p}<a href={pageHref(p)}>{p.title}</a>{:else}<span class="warn">{g.page}, not in the library</span>{/if}
            {#if p?.kind === 'device'}<span class="soft small">sent to it with Load, never before</span>{/if}
            {#if stage.includes(g.page) && p && isItem(p)}
              <button type="button" class="ghost small" aria-label="Play {p.title} under {page.title}" onclick={() => void toggleLayered(p as ItemPage, changes, page.title)}>
                {playback.playing(layerKeyOf(g.page)) ? '■ Stop' : '▶ Play'}
              </button>
            {/if}
          </span>
          <ul class="changes">
            {#each g.changes as c (c.path)}
              {@const control = p?.kind === 'device' ? parametersOf(p).find((x) => x.id === c.path) : undefined}
              <li data-layer-change>
                <b>{control?.name ?? c.path.split('.').join(' ')}</b>
                {c.value === undefined ? 'taken away' : control && typeof c.value === 'number' ? controlWords(control, c.value) : valueWords(c.value)}
                {#if c.was !== undefined}<span class="soft small">(was {valueWords(c.was)})</span>{/if}
              </li>
            {/each}
          </ul>
          {#if stage.includes(g.page)}
            {@const its = needs[g.page]}
            {#if its?.length}
              <ul class="needs" aria-label="What {titleOf(g.page)} needs">
                {#each its as n (n.says)}<li data-need><Dot tone={n.met ? 'on' : 'warn'} />{n.says}</li>{/each}
              </ul>
            {:else if its}
              <p class="soft small">It needs nothing of a setup: it plays here.</p>
            {:else}
              <p class="soft small">Reading what it needs…</p>
            {/if}
          {/if}
        </li>
      {/each}
      {#each stage.filter((s) => !byPage.some((g) => g.page === s)) as s (s)}
        <li><span class="head"><span>{titleOf(s)}</span> <span class="soft small">armed, nothing changed</span></span></li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .layer {
    display: grid;
    gap: 0.4rem;
  }
  h3 {
    margin: 0;
    font-size: 0.95rem;
    display: flex;
    gap: 0.6rem;
    align-items: baseline;
    flex-wrap: wrap;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .pages {
    display: grid;
    gap: 0.6rem;
  }
  .head {
    display: flex;
    gap: 0.6rem;
    align-items: center;
  }
  .changes,
  .needs {
    padding-left: 1rem;
    display: grid;
    gap: 0.15rem;
    font-size: 0.85rem;
  }
  .needs li {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
