<script lang="ts">
  // The open page in the centre (decision 017): its file heard or seen, a crate's members to order, a pack's slots, a
  // snapshot's placements, a device's panel, and its notes. What it is and what it touches is the context pane's.
  import ViewHead from './ViewHead.svelte';
  import Related from './Related.svelte';
  import QueryBlock from './QueryBlock.svelte';
  import { bodyParts } from '../core';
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
    type Peaks,
  } from '../core';
  import { readBytes } from '../web/store';
  import { keptPeaks } from '../web/peaks';
  import { renditionOf, sourceOf } from '../web/renditions';
  import { play, stop } from './audio';
  import { composer } from './composer.svelte';
  import BundleView from './BundleView.svelte';
  import CrateView from './CrateView.svelte';
  import DevicePanel from './DevicePanel.svelte';
  import DeviceControls from './DeviceControls.svelte';
  import TraceView from './TraceView.svelte';
  import { inCrate, moveInCrate } from './edits.svelte';
  import { lengthOf, seconds } from './kinds';
  import KindTag from './KindTag.svelte';
  import { route, viewOf } from './route.svelte';
  import SampleEditor from './SampleEditor.svelte';
  import ScoreView from './ScoreView.svelte';
  import { session } from './session.svelte';

  let { page }: { page: LibraryPage } = $props();

  const library = $derived(session.library);
  const get = (name: string) => library?.pages.get(name);
  const href = (name: string) => `#/${viewOf(get(name)?.kind ?? '')}/${name}`;

  let file = $state<Uint8Array | null>(null);
  /** A recording's kept peaks (decision 030): its waveform drawn from them while its file is read. */
  let peaks = $state.raw<Peaks | undefined>();
  let note = $state('');
  $effect(() => {
    const p = page;
    file = null;
    peaks = undefined;
    note = '';
    if (!session.store || !isItem(p) || !p.attachment) return;
    if (isWav(p) && p.hash)
      void keptPeaks(session.store, p.hash).then((k) => {
        if (p === page && !file) peaks = k;
      });
    readBytes(session.store, attachmentPath(p.name, p.attachment))
      .then((b) => {
        if (p === page) file = b;
      })
      .catch((e: unknown) => (note = `Its file could not be read: ${e instanceof Error ? e.message : String(e)}`));
  });

  const item = $derived(isItem(page) ? page : null);
  // the prose, without the embed of the page's own file (it is shown above)
  const notes = $derived(
    page.body
      .split('\n')
      .filter((l) => !/^!\[[^\]]*\]\([^)]*\)\s*$/.test(l.trim()))
      .join('\n')
      .trim(),
  );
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
  <ViewHead title={page.title}>
    <KindTag {page} />{#each sub as s, i (s)}{#if i}<span class="sep">·</span>{/if}{s}{/each}
  </ViewHead>

  {#if item && wav}
    {#if file || peaks}<SampleEditor page={item} wav={file} {peaks} />{:else}<div class="blank"></div>{/if}
    <div class="transport">
      <span class="label">Hear as</span>
      <button onclick={() => hear(CIRCUIT_TRACKS)}>▶ Circuit Tracks</button>
      <button onclick={() => hear(EP_133)}>▶ EP-133</button>
      <button onclick={stop} aria-label="Stop">■</button>
    </div>
    {#if info && !('problem' in info)}
      <dl class="readout cells">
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
      </dl>
    {/if}
  {:else if item && midi && file}
    <ScoreView bytes={file} />
  {:else if item?.format === 'midi-trace' && file}
    <TraceView bytes={file} />
  {:else if patch && !('problem' in patch)}
    <dl class="readout cells">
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
    <CrateView {page} />
  {:else if page.kind === 'bundle' && !isSnapshot(page)}
    {#if page.format === 'circuit-tracks-ncs'}
      <p class="soft">A Circuit Tracks project: it plays on the device with its pack's samples and patches, by slot.</p>
    {:else}
      <BundleView {page} />
    {/if}
  {:else if isSnapshot(page)}
    <p>What <a href="#/devices/{page.device}">{get(page.device)?.title ?? page.device}</a> held at <span class="num">{page.taken.slice(0, 16).replace('T', ' ')}</span>.</p>
    {#if page.meta.facts && typeof page.meta.facts === 'object'}
      <dl class="readout cells">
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
    <DeviceControls {page} />
  {/if}

  {#if note}<p class="note">{note}</p>{/if}

  {#if notes}
    <h2 class="label">Notes</h2>
    {#each bodyParts(notes) as part, i (i)}
      {#if 'query' in part}<QueryBlock text={part.query} />{:else}<div class="notes">{part.prose}</div>{/if}
    {/each}
  {/if}
  <Related {page} />
</article>

<style>
  article {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-width: 0;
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
  .blank {
    height: 160px;
  }
  .transport {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
  }
  .readout div {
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
  .note {
    color: var(--warn);
  }
  .notes {
    white-space: pre-wrap;
    max-width: 46rem;
    color: var(--soft);
  }
</style>
