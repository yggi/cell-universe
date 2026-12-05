<script lang="ts">
  // One page: what it says of itself, its file heard or seen, and where it is used.
  import { attachmentPath, compositionOf, driverOf, readPatchSysex, readWavInfo, usages, CIRCUIT_TRACKS, EP_133, type LibraryPage } from '../core';
  import { readBytes } from '../web/store';
  import { renditionOf, sourceOf } from '../web/renditions';
  import { play, stop } from './audio';
  import { composer } from './composer.svelte';
  import { route, viewOf } from './route.svelte';
  import { session } from './session.svelte';
  import Waveform from './Waveform.svelte';

  let { page }: { page: LibraryPage } = $props();

  const library = $derived(session.library);
  const usedIn = $derived(library ? (usages(library).get(page.name) ?? []) : []);
  const titleOf = (name: string) => library?.pages.get(name)?.title ?? name;
  const shown = $derived(Object.entries(page.meta).filter(([k]) => !['title', 'tags', 'kind', 'slots', 'placements', 'recipe'].includes(k)));
  const value = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));

  let file = $state<Uint8Array | null>(null);
  let note = $state('');
  $effect(() => {
    const p = page;
    file = null;
    note = '';
    if (!session.store || !('attachment' in p) || !p.attachment) return;
    readBytes(session.store, attachmentPath(p.name, p.attachment))
      .then((b) => {
        if (p === page) file = b;
      })
      .catch((e: unknown) => (note = `Its file could not be read: ${e instanceof Error ? e.message : String(e)}`));
  });

  const info = $derived(file && page.kind === 'sample' ? readWavInfo(file) : null);
  const patch = $derived(file && page.kind === 'patch' ? readPatchSysex(file) : null);

  async function hear(target: typeof CIRCUIT_TRACKS | null) {
    if (page.kind !== 'sample' || !session.store) return;
    note = '';
    if (!target) return play(await sourceOf(session.store, page));
    const r = await renditionOf(session.store, page, target);
    if ('problem' in r) note = r.problem;
    else {
      note = r.made ? `A rendition at ${target.rate} Hz${r.clipped ? `, ${r.clipped} samples clipped` : ''}.` : `Its own file already fits ${target.rate} Hz mono 16-bit.`;
      await play(r.wav);
    }
  }
</script>

<article>
  <header>
    <p class="kind">{page.kind}{page.kind === 'cells' ? ` · ${page.role}` : ''}</p>
    <h2>{page.title}</h2>
    <p class="path">{page.name}.md</p>
    {#if page.tags.length}<p class="tags">
        {#each page.tags as t (t)}<span class="chip">{t}</span>{/each}
      </p>{/if}
  </header>

  {#if page.kind === 'sample'}
    {#if file}<Waveform wav={file} recipe={page.recipe} />{/if}
    <div class="row">
      <button onclick={() => hear(null)}>▶ Play</button>
      <button onclick={() => hear(CIRCUIT_TRACKS)}>▶ As the Circuit Tracks gets it</button>
      <button onclick={() => hear(EP_133)}>▶ As the EP-133 stores it</button>
      <button onclick={stop} aria-label="Stop">■</button>
    </div>
    {#if info && !('problem' in info)}
      <p class="soft">{info.rate} Hz · {info.channels === 1 ? 'mono' : `${info.channels} channels`} · {info.bits}-bit · {(info.frames / info.rate).toFixed(3)} s</p>
    {/if}
    {#if Object.keys(page.recipe).length}<p class="soft">
        Recipe: {Object.entries(page.recipe)
          .map(([k, v]) => `${k} ${v}`)
          .join(' · ')}
      </p>{/if}
  {:else if page.kind === 'patch' && patch && !('problem' in patch)}
    <p>Engine <strong>{page.engine ?? 'unknown'}</strong> · category {patch.category} · genre {patch.genre} · {patch.body.length} bytes</p>
    <p class="soft">Sending a patch to the Circuit Tracks' working memory is next (cell-universe#5).</p>
  {:else if page.kind === 'set'}
    {#each Object.entries(page.slots) as [what, list] (what)}
      <h3>{what}</h3>
      <ol class="slots">
        {#each list as name, i (i)}
          {#if name}<li><span class="slot">{i}</span><a href="#/{viewOf(library?.pages.get(name)?.kind ?? '')}/{name}">{titleOf(name)}</a></li>{/if}
        {/each}
      </ol>
    {/each}
    {#if Object.keys(page.slots).length}
      <button
        onclick={() => {
          composer.set(compositionOf(page as never), false);
          route.go('compose');
        }}
      >
        Open in the composer
      </button>
    {/if}
  {:else if page.kind === 'device'}
    {@const d = driverOf(page.driver)}
    <p>Driver <strong>{d ? `${d.maker} ${d.name}` : `${page.driver} (unknown)`}</strong></p>
  {:else if page.kind === 'cells'}
    <p class="soft">Cells pages are kept here; they are written and played in Cell studio (decision 003).</p>
  {/if}

  {#if note}<p class="note">{note}</p>{/if}

  {#if usedIn.length}
    <h3>Used in</h3>
    <ul>
      {#each usedIn as s (s)}<li><a href="#/sets/{s}">{titleOf(s)}</a></li>{/each}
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
