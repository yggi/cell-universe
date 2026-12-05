<script lang="ts">
  // The library by its tags (decision 023): every tag with how many pages carry it; one tag's pages, the tag renamed or
  // taken off them all. `#/tags` and `#/tags/<tag>`.
  import { normalTag, tagCounts, type LibraryPage } from '../core';
  import { dialogs } from './dialogs.svelte';
  import KindTag from './KindTag.svelte';
  import { renameTag, tagAll } from './pages.svelte';
  import { route, viewOf } from './route.svelte';
  import { session } from './session.svelte';
  import Waveicon from './Waveicon.svelte';

  const all = $derived([...(session.library?.pages.values() ?? [])]);
  const counts = $derived(tagCounts(all));
  const tag = $derived(route.page);
  const tagged = $derived(tag ? all.filter((p) => p.tags.includes(tag)).sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true })) : []);
  const untagged = $derived(all.filter((p) => !p.tags.length && p.kind !== 'device').length);
  const most = $derived(counts[0]?.[1] ?? 1);
  let filter = $state('');
  const shown = $derived(counts.filter(([t]) => t.includes(filter.trim().toLowerCase())));
  let sortBy = $state<'count' | 'name'>('count');
  const sorted = $derived(sortBy === 'name' ? [...shown].sort((a, b) => a[0].localeCompare(b[0])) : shown);

  const rename = async (from: string) => {
    const typed = await dialogs.text({
      title: `Rename ${from}`,
      body: 'On every page that carries it; a page that has both keeps one.',
      label: 'Tag',
      value: from,
      check: (t) => (normalTag(t) ? null : 'A tag needs a letter or a digit.'),
      shows: (t) => normalTag(t),
      confirm: 'Rename',
    });
    const to = normalTag(typed ?? '');
    if (to && to !== from && (await renameTag(from, to))) route.go('tags', to);
  };
  const strip = async (t: string, pages: readonly LibraryPage[]) => {
    const yes = await dialogs.ask({
      title: `Take ${t} off ${pages.length} page${pages.length === 1 ? '' : 's'}?`,
      body: 'The pages stay; only the tag goes.',
      list: pages.map((p) => p.title),
      confirm: 'Take off',
      danger: true,
    });
    if (yes && (await tagAll(pages, t, false))) route.go('tags');
  };
</script>

{#if tag}
  <header class="viewhead">
    <p class="label"><a href="#/tags">Tags</a> <span class="num">{tagged.length}</span> page{tagged.length === 1 ? '' : 's'}</p>
    <h1>#{tag}</h1>
  </header>
  <div class="bar">
    <button onclick={() => rename(tag)} disabled={session.busy || !tagged.length}>Rename…</button>
    <button onclick={() => strip(tag, tagged)} disabled={session.busy || !tagged.length}>Take off all…</button>
  </div>
  {#if !tagged.length}
    <p class="soft">No page carries {tag}.</p>
  {:else}
    <ul class="pages">
      {#each tagged as p (p.name)}
        <li>
          <a href="#/{viewOf(p.kind)}/{p.name}">
            <KindTag page={p} /><Waveicon page={p} /><span class="t">{p.title}</span><span class="path">{p.name}</span>
          </a>
          <span class="others">
            {#each p.tags.filter((t) => t !== tag) as t (t)}<a class="chip" href="#/tags/{encodeURIComponent(t)}">{t}</a>{/each}
          </span>
        </li>
      {/each}
    </ul>
  {/if}
{:else}
  <header class="viewhead">
    <p class="label"><span class="num">{counts.length}</span> tag{counts.length === 1 ? '' : 's'} · <span class="num">{untagged}</span> pages untagged</p>
    <h1>Tags</h1>
    <p class="about">Words you give pages, to find them across kinds and folders. Add them in a page's context; a tag here opens its pages.</p>
  </header>
  <div class="bar">
    <input type="search" placeholder="Filter {counts.length}" bind:value={filter} aria-label="Filter tags" />
    <div class="seg" role="group" aria-label="Order">
      <button aria-pressed={sortBy === 'count'} onclick={() => (sortBy = 'count')}>Most used</button>
      <button aria-pressed={sortBy === 'name'} onclick={() => (sortBy = 'name')}>A–Z</button>
    </div>
  </div>
  {#if !counts.length}
    <p class="soft">No page has a tag yet.</p>
  {:else}
    <ul class="cloud">
      {#each sorted as [t, n] (t)}
        <li><a class="chip big" href="#/tags/{encodeURIComponent(t)}" style:--w={0.25 + (0.75 * n) / most}>{t}<span class="num">{n}</span></a></li>
      {/each}
    </ul>
  {/if}
{/if}

<style>
  .label a {
    color: var(--soft);
  }
  .about {
    color: var(--soft);
    max-width: 46rem;
    margin: 0.5rem 0 0;
  }
  .bar {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    margin: 1.25rem 0 0.75rem;
  }
  .bar input {
    flex: 0 1 18rem;
  }
  .seg {
    display: flex;
  }
  .seg button[aria-pressed='true'] {
    border-color: var(--accent);
    color: var(--accent);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .cloud {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .chip {
    display: inline-flex;
    gap: 0.4rem;
    align-items: center;
    border: 1px solid var(--line-strong);
    border-radius: 2px;
    padding: 0.05rem 0.45rem;
    font-size: 0.75rem;
    color: var(--soft);
    text-decoration: none;
  }
  .chip.big {
    font-size: 0.875rem;
    padding: 0.3rem 0.6rem;
    background: color-mix(in srgb, var(--accent) calc(var(--w) * 22%), transparent);
    color: var(--text);
  }
  .chip:hover {
    border-color: var(--accent);
    color: var(--accent);
  }
  .chip .num {
    color: var(--faint);
    font-size: 0.72rem;
  }
  .pages {
    border: 1px solid var(--line);
  }
  .pages li {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    border-bottom: 1px solid var(--line);
    padding: 0 0.75rem;
    min-height: 38px;
  }
  .pages li:last-child {
    border-bottom: 0;
  }
  .pages li:hover {
    background: var(--hover);
  }
  .pages li > a {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0.55rem;
    color: var(--text);
    text-decoration: none;
  }
  .t {
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .path {
    font: 0.72rem var(--mono);
    color: var(--faint);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .others {
    display: flex;
    gap: 0.25rem;
    flex-wrap: wrap;
    justify-content: flex-end;
  }
</style>
