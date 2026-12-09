<script lang="ts">
  import { hrefOf } from './route.svelte';
  // The Cells view (decision 039): the person's cells fragments listed beside cells' seed, as cells' catalogue lists them,
  // filtered by source and facet; one opened shows its signature, its place in style space and the presets nearest it,
  // its neighbours by cells' repository, what it takes from, and its text; it is heard alone in cells' host or rendered
  // into a recording. The person's pieces are listed above, heard and rendered the same way. Writing and playing a piece
  // stay Cell studio's (decision 003).
  import { onMount } from 'svelte';
  import { cells, HEAR_SECONDS, type EntryView } from './cells.svelte';
  import ViewHead from './ViewHead.svelte';
  import { session } from './session.svelte';
  import Icon from './Icon.svelte';
  import Spinner from '../ui/Spinner.svelte';
  import Meter from '../ui/Meter.svelte';
  import Segmented from '../ui/Segmented.svelte';

  let filter = $state('');
  let source = $state<'all' | 'mine' | 'seed'>('all');
  let facet = $state('');
  let open = $state<string | null>(cells.focus);
  cells.focus = null;
  let near = $state.raw<readonly { id: string; distance: number }[]>([]);

  onMount(() => void cells.refresh());
  $effect(() => {
    void session.library;
    void cells.refresh();
  });

  const facets = $derived([...new Set(cells.entries.flatMap((e) => e.facets))].sort());
  const mineCount = $derived(cells.entries.filter((e) => e.path === null).length);
  const shown = $derived.by(() => {
    const q = filter.trim().toLowerCase();
    return cells.entries.filter(
      (e) =>
        (source === 'all' || (source === 'mine') === (e.path === null)) &&
        (!facet || e.facets.includes(facet)) &&
        (!q || `${e.id} ${e.path ?? ''} ${e.facets.join(' ')} ${e.source ?? ''}`.toLowerCase().includes(q)),
    );
  });
  const entry = $derived(open ? cells.entries.find((e) => e.id === open) : undefined);
  $effect(() => {
    const id = open;
    void cells.entries; // asked again once cells has filed the layer anew
    near = [];
    if (id) void cells.near(id).then((n) => open === id && (near = n));
  });
  const pieces = $derived(cells.pages.filter((p) => p.cells?.role === 'piece'));

  const sig = (e: EntryView) =>
    e.signature ? `${e.signature.heads.join(' ')} from${e.signature.main ? ` ${e.signature.main}` : ''}${e.signature.optional.map((o) => ` [${o}]`).join('')}` : 'a collection';
  const nearest = (e: EntryView) => e.styles[0]?.name ?? '—';
  async function hearPiece(name: string) {
    const p = cells.pages.find((x) => x.name === name);
    if (p) await cells.hear(name, 'piece', await cells.textOf(p));
  }
  async function renderPiece(name: string) {
    const p = cells.pages.find((x) => x.name === name);
    if (p) await cells.render(name, 'piece', await cells.textOf(p), p.title, `[[${p.name}]]`);
  }
</script>

{#snippet hearing(key: string)}
  {#if cells.busy === key}<Spinner label="Starting" />Starting{:else if cells.heard === key}<Icon name="stop" />Stop{:else}<Icon name="play" />Hear {HEAR_SECONDS} s{/if}
{/snippet}

<ViewHead title="Cells" about="Your cells fragments and pieces beside cells' seed, read, placed and heard by cells itself; written and played in Cell studio.">
  <span class="num">{cells.entries.length}</span> fragments · <span class="num">{mineCount}</span> yours · <span class="num">{pieces.length}</span> pieces
</ViewHead>

{#if cells.error}<p class="warn" role="alert">{cells.error}</p>{/if}
{#if cells.left.length}
  <details class="left">
    <summary>{cells.left.length} of your pages left out of cells' layer</summary>
    <ul>
      {#each cells.left as l, i (i)}<li>{l}</li>{/each}
    </ul>
  </details>
{/if}

{#if pieces.length}
  <section class="pieces" aria-label="Your pieces">
    <h2 class="label">Your pieces</h2>
    <ul>
      {#each pieces as p (p.name)}
        <li>
          <a href={hrefOf('scores', p.name)}>{p.title}</a>
          <span class="soft">{p.name}</span>
          <span class="ops cell-ui-row">
            <button class="ghost" disabled={!!cells.busy && cells.busy !== p.name} onclick={() => hearPiece(p.name)}>{@render hearing(p.name)}</button>
            <button class="ghost" disabled={session.busy || !!cells.busy} onclick={() => renderPiece(p.name)}><Icon name="render" />Render</button>
          </span>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<div class="bar cell-ui-row">
  <input type="search" placeholder="Filter {cells.entries.length}" bind:value={filter} aria-label="Filter" />
  <Segmented
    label="Source"
    bind:value={source}
    options={[
      { value: 'all', label: 'All' },
      { value: 'mine', label: 'Yours' },
      { value: 'seed', label: 'Seed' },
    ]}
  />
  <select bind:value={facet} aria-label="Facet">
    <option value="">Every facet</option>
    {#each facets as f (f)}<option value={f}>{f}</option>{/each}
  </select>
  <span class="soft">
    {#if cells.loading}<Spinner label="Reading" /> cells is reading…{:else}{shown.length} shown{/if}
  </span>
</div>

<div class="cell-ui-split" style:--lay-gap="var(--gap)">
  <ol class="list" aria-label="Fragments">
    {#each shown.slice(0, 400) as e (e.id)}
      <li>
        <button class="row" aria-current={open === e.id} onclick={() => (open = open === e.id ? null : e.id)}>
          <span class="id">{e.id}</span>
          {#if e.path === null}<span class="mine">yours</span>{/if}
          <span class="soft facets">{e.facets.join(', ')}</span>
          <span class="soft style">{nearest(e)}</span>
        </button>
      </li>
    {/each}
    {#if shown.length > 400}<li class="soft more">{shown.length - 400} more: filter to find them.</li>{/if}
  </ol>

  {#if entry}
    <section class="detail" aria-label={entry.id}>
      <header>
        <h2>{entry.id}</h2>
        <button class="ghost" aria-label="Close" onclick={() => (open = null)}><Icon name="close" /></button>
      </header>
      <p class="soft">
        {entry.path === null ? 'yours' : `cells' seed, ${entry.path}`}{entry.source ? ` · by ${entry.source}` : ''}{#if entry.page}
          · <a href={hrefOf('scores', entry.page)}>its page</a>{/if}
      </p>
      <div class="ops cell-ui-row">
        <button class="primary" disabled={!!cells.busy && cells.busy !== entry.id} onclick={() => cells.hear(entry.id, 'fragment', entry.text)}>{@render hearing(entry.id)}</button>
        <button
          disabled={session.busy || !!cells.busy}
          onclick={() => cells.render(entry.id, 'fragment', entry.text, entry.id, entry.page ? `[[${entry.page}]]` : `cells' ${entry.id}`)}
        >
          <Icon name="render" />Render to a recording
        </button>
      </div>
      <dl>
        <dt>Signature</dt>
        <dd><code>{sig(entry)}</code></dd>
        <dt>Facets</dt>
        <dd>
          {#if entry.facets.length}{entry.facets.join(', ')}{:else if entry.page}
            <select aria-label="File under" onchange={(e) => void cells.fileUnder(entry.page!, e.currentTarget.value)} disabled={session.busy}>
              <option value="">None: file it under…</option>
              {#each cells.folders as [folder, f] (folder)}<option value={folder}>{f} (cells/{folder}/)</option>{/each}
            </select>
          {:else}—{/if}
        </dd>
        {#if entry.takes.length}<dt>Takes from</dt>
          <dd>
            {#each entry.takes as t, i (i)}{i ? ', ' : ''}<button class="link" onclick={() => (open = t)}>{t}</button>{/each}
          </dd>{/if}
      </dl>
      {#if Object.keys(entry.point).length}
        <h3 class="label">Its place in style space</h3>
        <div class="axes">
          {#each Object.entries(entry.point) as [axis, v] (axis)}
            <span class="axis">{axis}</span><Meter thin value={v} label={axis} text={v.toFixed(2)} /><span class="num">{v.toFixed(2)}</span>
          {/each}
        </div>
        <p class="soft">Nearest {entry.styles.map((s) => `${s.name} (${s.distance.toFixed(2)})`).join(', ')}.</p>
      {/if}
      {#if near.length}
        <h3 class="label">Its neighbours</h3>
        <p class="soft">The fragments nearest it by sound, cells' repository says: hear one beside it, open it here, or go to its page.</p>
        <ol class="near">
          {#each near as n (n.id)}
            {@const other = cells.entries.find((e) => e.id === n.id)}
            <li>
              {#if other}<button
                  class="ghost icon"
                  aria-label="Hear {n.id}"
                  disabled={!!cells.busy && cells.busy !== n.id}
                  onclick={() => cells.hear(n.id, 'fragment', other.text)}
                >
                  <Icon name={cells.heard === n.id ? 'stop' : 'play'} />
                </button>{/if}
              <button class="link" onclick={() => (open = n.id)}>{n.id}</button>
              <span class="num soft">{n.distance.toFixed(3)}</span>
              {#if other?.page}<a href={hrefOf('scores', other.page)}>its page</a>{/if}
            </li>
          {/each}
        </ol>
      {/if}
      <h3 class="label">Its text</h3>
      <pre><code>{entry.text}</code></pre>
    </section>
  {/if}
</div>

<style>
  .bar {
    margin: 0.75rem 0;
  }
  .bar input[type='search'] {
    flex: 1 1 14rem;
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    border: 1px solid var(--line);
    max-height: 70vh;
    overflow: auto;
  }
  .row {
    display: grid;
    grid-template-columns: minmax(8rem, 1.2fr) auto minmax(6rem, 1fr) minmax(5rem, 0.6fr);
    gap: 0.5rem;
    width: 100%;
    text-align: left;
    border: 0;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
    background: none;
    min-height: 2rem;
    align-items: center;
  }
  .row[aria-current='true'] {
    background: var(--accent-soft);
  }
  .id {
    font-family: var(--mono, monospace);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mine {
    font-size: 0.7rem;
    border: 1px solid var(--accent);
    color: var(--accent);
    padding: 0 0.3rem;
    border-radius: 2px;
  }
  .facets,
  .style {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.85em;
  }
  .more {
    padding: 0.5rem;
  }
  .detail {
    --lay-share: 1.3;
    --lay-min: 20rem;
    border: 1px solid var(--line);
    background: var(--panel);
    padding: 0.5rem var(--gap) var(--gap);
    position: sticky;
    top: 0;
    max-height: 80vh;
    overflow: auto;
  }
  .detail header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .detail h2 {
    font-family: var(--mono, monospace);
    font-size: 1.05rem;
    margin: 0.3rem 0;
  }
  .detail h3 {
    margin: 0.9rem 0 0.3rem;
  }
  .ops {
    margin: 0.5rem 0;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.25rem 0.75rem;
    margin: 0.5rem 0;
  }
  dt {
    color: var(--soft);
  }
  dd {
    margin: 0;
  }
  .axes {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 0.25rem 0.5rem;
    align-items: center;
    font-size: 0.85rem;
  }
  .near {
    margin: 0;
    padding-left: 1.25rem;
  }
  .link {
    border: 0;
    background: none;
    padding: 0;
    min-height: 0;
    color: var(--accent);
    font-family: var(--mono, monospace);
    cursor: pointer;
  }
  pre {
    background: var(--raise, var(--bg));
    border: 1px solid var(--line);
    padding: 0.5rem;
    overflow: auto;
    max-height: 24rem;
    font-size: 0.8rem;
  }
  .pieces ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .pieces li {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    padding: 0.35rem 0;
    border-bottom: 1px solid var(--line);
  }
  .pieces .ops {
    margin: 0 0 0 auto;
  }
  .left {
    margin: 0.5rem 0;
    color: var(--soft);
  }
  .soft {
    color: var(--soft);
  }
  .warn {
    color: var(--warn);
  }
  @media (max-width: 900px) {
    .detail {
      position: static;
      max-height: none;
    }
  }
</style>
