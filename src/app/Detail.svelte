<script lang="ts">
  // One page: what it is and says of itself, its file heard or seen, and where it is used; an item can be told it is
  // another kind (decision 012), which rewrites one line of its page.
  import {
    attachmentPath,
    categoryName,
    compositionOf,
    isItem,
    isSnapshot,
    isWav,
    readPatchSysex,
    readWavInfo,
    rewrite,
    usages,
    CIRCUIT_TRACKS,
    EP_133,
    ITEM_KINDS,
    PACK_LAYOUT,
    STREAMS,
    type LibraryPage,
  } from '../core';
  import { readBytes } from '../web/store';
  import { renditionOf, sourceOf } from '../web/renditions';
  import { play, stop } from './audio';
  import { composer } from './composer.svelte';
  import DeviceCard from './DeviceCard.svelte';
  import { route, viewOf } from './route.svelte';
  import ScoreView from './ScoreView.svelte';
  import { session } from './session.svelte';
  import Waveform from './Waveform.svelte';

  let { page }: { page: LibraryPage } = $props();

  const library = $derived(session.library);
  const usedIn = $derived(library ? (usages(library).get(page.name) ?? []) : []);
  const titleOf = (name: string) => library?.pages.get(name)?.title ?? name;
  const shown = $derived(Object.entries(page.meta).filter(([k]) => !['title', 'tags', 'kind', 'slots', 'placements', 'members', 'recipe', 'facts'].includes(k)));
  const value = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));

  let file = $state<Uint8Array | null>(null);
  let note = $state('');
  $effect(() => {
    const p = page;
    file = null;
    note = '';
    if (!session.store || !isItem(p) || !p.attachment) return;
    readBytes(session.store, attachmentPath(p.name, p.attachment))
      .then((b) => {
        if (p === page) file = b;
      })
      .catch((e: unknown) => (note = `Its file could not be read: ${e instanceof Error ? e.message : String(e)}`));
  });

  const item = $derived(isItem(page) ? page : null);
  const wav = $derived(item && isWav(item));
  const info = $derived(file && wav ? readWavInfo(file) : null);
  const patch = $derived(file && item?.engine === 'circuit' ? readPatchSysex(file) : null);
  const midi = $derived(item?.format === 'midi');

  async function hear(target: typeof CIRCUIT_TRACKS | null) {
    if (!item || !session.store) return;
    note = '';
    if (!target) return play(await sourceOf(session.store, item));
    const r = await renditionOf(session.store, item, target);
    if ('problem' in r) note = r.problem;
    else {
      note = r.made ? `A rendition at ${target.rate} Hz${r.clipped ? `, ${r.clipped} samples clipped` : ''}.` : `Its own file already fits ${target.rate} Hz mono 16-bit.`;
      await play(r.wav);
    }
  }

  /** The kinds an item may be told it is: a processor twice, by what it takes and gives. */
  const CHOICES = ITEM_KINDS.flatMap((k) => (k === 'processor' ? STREAMS.map((s) => `${k} ${s}`) : [k]));
  const choice = $derived(item ? (item.kind === 'processor' ? `processor ${item.stream}` : item.kind) : '');

  const reclassify = (e: Event) =>
    session.task('Changing its kind…', async () => {
      const [kind, stream] = (e.currentTarget as HTMLSelectElement).value.split(' ') as [string, string | undefined];
      if (!session.store || (kind === page.kind && (!stream || stream === item?.stream))) return;
      const text = new TextDecoder().decode(await readBytes(session.store, `${page.name}.md`));
      let next = rewrite(text, 'kind', () => kind, 'kind', kind);
      if (next !== undefined && stream) next = rewrite(next, 'stream', () => stream, 'stream', stream) ?? next;
      if (next === undefined) throw new Error(`${page.name}.md could not be rewritten`);
      await session.write([{ path: `${page.name}.md`, data: next }]);
      session.status = `${page.title} is now a ${kind}.`;
      route.go(viewOf(kind), page.name);
    });
</script>

<article>
  <header>
    <p class="kind">
      {#if item}
        <label>
          A <select value={choice} onchange={reclassify} disabled={session.busy} aria-label="Kind">
            {#each CHOICES as k (k)}<option value={k}>{k}</option>{/each}
          </select>
        </label>
        {#if item.engine}· engine {item.engine}{/if}
        {#if item.format}· {item.format}{/if}
        {#if item.cells}· cells {item.cells.role}{/if}
      {:else}
        {isSnapshot(page) ? 'snapshot (a bundle)' : page.kind}
        {#if page.kind === 'bundle' && page.layout}· {page.layout}{/if}
      {/if}
    </p>
    <h2>{page.title}</h2>
    <p class="path">{page.name}.md</p>
    {#if page.tags.length}<p class="tags">
        {#each page.tags as t (t)}<span class="chip">{t}</span>{/each}
      </p>{/if}
  </header>

  {#if item && wav}
    {#if file}<Waveform wav={file} recipe={item.recipe} />{/if}
    <div class="row">
      <button onclick={() => hear(null)}>▶ Play</button>
      <button onclick={() => hear(CIRCUIT_TRACKS)}>▶ As the Circuit Tracks gets it</button>
      <button onclick={() => hear(EP_133)}>▶ As the EP-133 stores it</button>
      <button onclick={stop} aria-label="Stop">■</button>
    </div>
    {#if info && !('problem' in info)}
      <p class="soft">{info.rate} Hz · {info.channels === 1 ? 'mono' : `${info.channels} channels`} · {info.bits}-bit · {(info.frames / info.rate).toFixed(3)} s</p>
    {/if}
    {#if Object.keys(item.recipe).length}<p class="soft">
        Recipe: {Object.entries(item.recipe)
          .map(([k, v]) => `${k} ${v}`)
          .join(' · ')}
      </p>{/if}
  {:else if item && midi && file}
    <ScoreView bytes={file} />
  {:else if patch && !('problem' in patch)}
    <p>Circuit Tracks patch · {categoryName(patch.category) ?? `category ${patch.category}`} · genre {patch.genre} · {patch.body.length} bytes</p>
    <p class="soft">Sending a patch to the Circuit Tracks' working memory is next (cell-universe#5).</p>
  {:else if item?.cells}
    <p class="soft">A cells {item.cells.role}: kept here, written and played in Cell studio (decision 003).</p>
  {:else if page.kind === 'crate'}
    <ol>
      {#each page.members as name, i (i)}<li><a href="#/{viewOf(library?.pages.get(name)?.kind ?? '')}/{name}">{titleOf(name)}</a></li>{/each}
    </ol>
  {:else if page.kind === 'bundle' && !isSnapshot(page)}
    {#if page.format === 'circuit-tracks-ncs'}
      <p class="soft">A Circuit Tracks project: it plays on the device with its pack's samples and patches, by slot.</p>
    {/if}
    {#each Object.entries(page.slots) as [what, list] (what)}
      <h3>{what}</h3>
      <ol class="slots">
        {#each list as name, i (i)}
          {#if name}<li><span class="slot">{i}</span><a href="#/{viewOf(library?.pages.get(name)?.kind ?? '')}/{name}">{titleOf(name)}</a></li>{/if}
        {/each}
      </ol>
    {/each}
    {#if page.layout === PACK_LAYOUT || (page.layout === undefined && Object.keys(page.slots).length)}
      <button
        onclick={() => {
          if (page.kind !== 'bundle') return;
          composer.set(compositionOf(page), false);
          route.go('compose');
        }}
      >
        Open in the composer
      </button>
    {/if}
  {:else if isSnapshot(page)}
    <p><a href="#/devices/{page.device}">{titleOf(page.device)}</a>, read {page.taken.slice(0, 16).replace('T', ' ')}</p>
    {#if page.meta.facts && typeof page.meta.facts === 'object'}
      <dl>
        {#each Object.entries(page.meta.facts) as [k, v] (k)}<dt>{k}</dt>
          <dd>{value(v)}</dd>{/each}
      </dl>
    {/if}
    <ul>
      {#each page.placements as p (p.slot)}
        {@const held = library && p.item ? [...library.pages.values()].find((x) => isItem(x) && x.hash === p.item) : undefined}
        <li>
          <code>{p.slot}</code>
          {#if held}<a href="#/{viewOf(held.kind)}/{held.name}">{p.name ?? held.title}</a>{:else}{p.name ?? '—'}{/if}
        </li>
      {/each}
    </ul>
  {:else if page.kind === 'device'}
    <DeviceCard {page} />
  {/if}

  {#if note}<p class="note">{note}</p>{/if}

  {#if usedIn.length}
    <h3>Used in</h3>
    <ul>
      {#each usedIn as s (s)}<li><a href="#/{viewOf(library?.pages.get(s)?.kind ?? '')}/{s}">{titleOf(s)}</a></li>{/each}
    </ul>
  {/if}

  {#if shown.length}
    <h3>Frontmatter</h3>
    <dl>
      {#each shown as [k, v] (k)}<dt>{k}</dt>
        <dd>{value(v)}</dd>{/each}
    </dl>
  {/if}
  {#if page.body.trim()}
    <h3>Notes</h3>
    <pre>{page.body}</pre>
  {/if}
</article>

<style>
  article {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-width: 0;
  }
  h2 {
    margin: 0;
  }
  h3 {
    margin: 0.75rem 0 0;
    font-size: 1em;
  }
  .kind,
  .path,
  .soft {
    color: var(--soft);
    margin: 0;
    font-size: 0.9em;
  }
  .kind select {
    font: inherit;
    min-height: 32px;
    border-radius: 6px;
    border: 1px solid var(--line);
    background: Canvas;
    color: inherit;
  }
  .path {
    font-family: ui-monospace, monospace;
    overflow-wrap: anywhere;
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    margin: 0.25rem 0 0;
  }
  .chip {
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 0 0.5rem;
    font-size: 0.85em;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .note {
    color: var(--warn);
  }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 0.25rem 1rem;
    margin: 0;
  }
  dt {
    color: var(--soft);
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
    font-family: ui-monospace, monospace;
    font-size: 0.9em;
  }
  pre {
    white-space: pre-wrap;
    font: inherit;
    margin: 0;
  }
  .slots {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .slots li {
    display: flex;
    gap: 0.75rem;
    min-height: 32px;
    align-items: center;
  }
  .slot {
    width: 2.5rem;
    color: var(--soft);
    font-variant-numeric: tabular-nums;
  }
</style>
