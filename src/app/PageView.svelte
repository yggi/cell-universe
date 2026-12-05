<script lang="ts">
  // The open page in the centre (decision 017): its file heard or seen, a crate's members to order, a pack's slots, a
  // snapshot's placements, a device's panel, and its notes. What it is and what it touches is the context pane's.
  import {
    attachmentPath,
    categoryName,
    compositionOf,
    isItem,
    isSnapshot,
    isWav,
    readPatchSysex,
    readWavInfo,
    CIRCUIT_TRACKS,
    EP_133,
    PACK_LAYOUT,
    type LibraryPage,
  } from '../core';
  import { readBytes } from '../web/store';
  import { renditionOf, sourceOf } from '../web/renditions';
  import { play, stop } from './audio';
  import { composer } from './composer.svelte';
  import DevicePanel from './DevicePanel.svelte';
  import { inCrate, moveInCrate } from './edits.svelte';
  import { codeOf, folderOf, KIND_GROUP, lengthOf, seconds } from './kinds';
  import KindTag from './KindTag.svelte';
  import { route, viewOf } from './route.svelte';
  import ScoreView from './ScoreView.svelte';
  import { session } from './session.svelte';
  import Waveform from './Waveform.svelte';

  let { page }: { page: LibraryPage } = $props();

  const library = $derived(session.library);
  const get = (name: string) => library?.pages.get(name);
  const href = (name: string) => `#/${viewOf(get(name)?.kind ?? '')}/${name}`;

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
  const sub = $derived(
    [
      item?.kind === 'processor' && item.stream ? `${item.stream} → ${item.stream}` : '',
      item?.engine ? `engine ${item.engine}` : '',
      item?.format ?? '',
      page.kind === 'bundle' ? (isSnapshot(page) ? 'snapshot' : (page.layout ?? '')) : '',
      folderOf(page.name),
    ].filter(Boolean),
  );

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
</script>

<article>
  <header class="viewhead">
    <p class="label">
      <span class="k {KIND_GROUP[page.kind]}">{codeOf(page)}</span>{#each sub as s (s)}<span class="sep">·</span>{s}{/each}
    </p>
    <h1>{page.title}</h1>
  </header>

  {#if item && wav}
    <div class="scope">
      {#if file}<Waveform wav={file} recipe={item.recipe} />{:else}<div class="blank"></div>{/if}
    </div>
    <div class="transport">
      <button class="primary" onclick={() => hear(null)}>▶ Play</button>
      <button onclick={() => hear(CIRCUIT_TRACKS)}>▶ As the Circuit Tracks gets it</button>
      <button onclick={() => hear(EP_133)}>▶ As the EP-133 stores it</button>
      <button onclick={stop} aria-label="Stop">■</button>
    </div>
    {#if info && !('problem' in info)}
      <dl class="readout">
        <div>
          <dt class="label">Rate</dt>
          <dd class="num">{info.rate} Hz</dd>
        </div>
        <div>
          <dt class="label">Channels</dt>
          <dd class="num">{info.channels === 1 ? 'mono' : info.channels}</dd>
        </div>
        <div>
          <dt class="label">Depth</dt>
          <dd class="num">{info.bits}-bit</dd>
        </div>
        <div>
          <dt class="label">Length</dt>
          <dd class="num">{seconds(info.frames / info.rate)}</dd>
        </div>
        {#each Object.entries(item.recipe) as [k, v] (k)}<div>
            <dt class="label">{k}</dt>
            <dd class="num">{v}</dd>
          </div>{/each}
      </dl>
    {/if}
  {:else if item && midi && file}
    <ScoreView bytes={file} />
  {:else if patch && !('problem' in patch)}
    <dl class="readout">
      <div>
        <dt class="label">Category</dt>
        <dd class="num">{categoryName(patch.category) ?? patch.category}</dd>
      </div>
      <div>
        <dt class="label">Genre</dt>
        <dd class="num">{patch.genre}</dd>
      </div>
      <div>
        <dt class="label">Size</dt>
        <dd class="num">{patch.body.length} B</dd>
      </div>
    </dl>
    <p class="soft">Sending a patch to the Circuit Tracks' working memory is next (cell-universe#5).</p>
  {:else if item?.cells}
    <p class="soft">A cells {item.cells.role}: kept here, written and played in Cell studio (decision 003).</p>
  {:else if page.kind === 'crate'}
    {#if page.members.length}
      <ol class="rows">
        {#each page.members as name, i (name + i)}
          {@const m = get(name)}
          <li>
            <span class="i num">{String(i + 1).padStart(2, '0')}</span>
            {#if m}<KindTag page={m} />{/if}
            <a class="t" href={href(name)}>{m?.title ?? name}</a>
            {#if m && lengthOf(m) !== undefined}<span class="num soft">{seconds(lengthOf(m))}</span>{/if}
            <span class="tools">
              <button class="ghost" aria-label="Up" disabled={session.busy || i === 0} onclick={() => moveInCrate(page.name, i, -1)}>↑</button>
              <button class="ghost" aria-label="Down" disabled={session.busy || i === page.members.length - 1} onclick={() => moveInCrate(page.name, i, 1)}>↓</button>
              <button class="ghost" aria-label="Take out" disabled={session.busy} onclick={() => inCrate(page.name, name, false)}>✕</button>
            </span>
          </li>
        {/each}
      </ol>
    {:else}
      <p class="soft">Empty. Put pages in from the context pane of each page.</p>
    {/if}
  {:else if page.kind === 'bundle' && !isSnapshot(page)}
    {#if page.format === 'circuit-tracks-ncs'}<p class="soft">A Circuit Tracks project: it plays on the device with its pack's samples and patches, by slot.</p>{/if}
    {#if page.layout === PACK_LAYOUT || (page.layout === undefined && Object.keys(page.slots).length)}
      <div>
        <button
          class="primary"
          onclick={() => {
            if (page.kind !== 'bundle') return;
            composer.set(compositionOf(page), false);
            route.go('compose');
          }}
        >
          Open in the composer
        </button>
      </div>
    {/if}
    {#each Object.entries(page.slots) as [what, list] (what)}
      <h2 class="label">{what} <span class="num">{list.filter(Boolean).length}/{list.length}</span></h2>
      <ol class="grid">
        {#each list as name, i (i)}
          {@const m = name ? get(name) : undefined}
          <li class:empty={!name}>
            <span class="i num">{i + 1}</span>
            {#if name}<a href={href(name)}>{m?.title ?? name}</a>{/if}
          </li>
        {/each}
      </ol>
    {/each}
  {:else if isSnapshot(page)}
    <p>What <a href="#/devices/{page.device}">{get(page.device)?.title ?? page.device}</a> held at <span class="num">{page.taken.slice(0, 16).replace('T', ' ')}</span>.</p>
    {#if page.meta.facts && typeof page.meta.facts === 'object'}
      <dl class="readout">
        {#each Object.entries(page.meta.facts) as [k, v] (k)}<div>
            <dt class="label">{k}</dt>
            <dd class="num">{typeof v === 'string' ? v : JSON.stringify(v)}</dd>
          </div>{/each}
      </dl>
    {/if}
    <ol class="rows">
      {#each page.placements as p (p.slot)}
        {@const held = library && p.item ? [...library.pages.values()].find((x) => isItem(x) && x.hash === p.item) : undefined}
        <li>
          <span class="slot num">{p.slot}</span>
          {#if held}<KindTag page={held} /><a class="t" href={href(held.name)}>{p.name ?? held.title}</a>{:else}<span class="t soft">{p.name ?? '—'}</span>{/if}
        </li>
      {/each}
    </ol>
  {:else if page.kind === 'device'}
    <DevicePanel {page} />
  {/if}

  {#if note}<p class="note">{note}</p>{/if}

  {#if page.body.trim()}
    <h2 class="label">Notes</h2>
    <div class="notes">{page.body.trim()}</div>
  {/if}
</article>

<style>
  article {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-width: 0;
  }
  .k {
    font-family: var(--mono);
  }
  .static {
    color: var(--k-static);
  }
  .transform {
    color: var(--k-transform);
  }
  .hold {
    color: var(--k-hold);
  }
  .sep {
    margin: 0 0.5rem;
    color: var(--line-strong);
  }
  h2 {
    margin: 0.75rem 0 0;
  }
  p {
    margin: 0;
  }
  .scope {
    border: 1px solid var(--line);
    background: var(--panel);
    padding: 0.5rem;
  }
  .scope :global(svg) {
    height: 160px;
    border: 0;
  }
  .blank {
    height: 160px;
  }
  .transport {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .readout {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
    gap: 1px;
    margin: 0;
    background: var(--line);
    border: 1px solid var(--line);
  }
  .readout div {
    background: var(--panel);
    padding: 0.6rem 0.8rem;
  }
  dd {
    margin: 0.35rem 0 0;
    font-size: 1.1rem;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .rows {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--line);
  }
  .rows li {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    min-height: 40px;
    border-bottom: 1px solid var(--line);
    padding: 0 0.25rem;
  }
  .rows li:hover {
    background: var(--hover);
  }
  .i,
  .slot {
    color: var(--faint);
    font-size: 0.8rem;
    min-width: 1.6rem;
  }
  .slot {
    min-width: 5rem;
  }
  .t {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  a.t {
    color: var(--text);
    text-decoration: none;
  }
  a.t:hover {
    color: var(--accent);
  }
  .tools {
    display: flex;
    gap: 2px;
  }
  .tools button {
    min-height: 30px;
    padding: 0 0.55rem;
    color: var(--soft);
  }
  .grid {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    gap: 3px;
  }
  .grid li {
    background: var(--panel);
    border: 1px solid var(--line-strong);
    display: flex;
    gap: 0.6rem;
    align-items: center;
    min-height: 38px;
    padding: 0 0.6rem;
    min-width: 0;
    font-size: 0.875rem;
  }
  .grid li.empty {
    background: transparent;
    border: 1px dashed var(--line);
  }
  .grid a {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text);
    text-decoration: none;
  }
  .grid a:hover {
    color: var(--accent);
  }
  .note {
    color: var(--warn);
  }
  .notes {
    white-space: pre-wrap;
    max-width: 46rem;
    color: var(--soft);
  }
  @media (pointer: coarse) {
    .tools button {
      min-height: 44px;
      min-width: 44px;
    }
  }
</style>
