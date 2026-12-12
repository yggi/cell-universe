<script lang="ts">
  // A page's identity in the context (decision 034): its kind's code, its title (a click renames it), its path (a click
  // copies it), its kind and what its kind says of it, its tags.
  import { isItem, isSnapshot, ITEM_KINDS, rewrite, STREAMS } from '../core';
  import type { SubjectOf } from './contrib/types';
  import KindTag from './KindTag.svelte';
  import { notify } from './notify.svelte';
  import { askTitle } from './pages.svelte';
  import { route, viewOf } from './route.svelte';
  import { keep } from './changes.svelte';
  import { session } from './session.svelte';
  import PageTags from './PageTags.svelte';
  import { isHostPage } from './host-page';

  let { subject }: { subject: SubjectOf<'page'> } = $props();
  const page = $derived(subject.page);
  // this computer's page is the app's, not a file in the library: no name to rename, no path, no tags (decision 150)
  const host = $derived(isHostPage(page));

  const CHOICES = ITEM_KINDS.flatMap((k) => (k === 'processor' ? STREAMS.map((s) => `${k} ${s}`) : [k]));
  const choice = $derived(isItem(page) ? (page.kind === 'processor' ? `processor ${page.stream}` : page.kind) : '');
  const reclassify = (e: Event) =>
    session.task('Changing its kind…', async () => {
      const [kind, stream] = (e.currentTarget as HTMLSelectElement).value.split(' ') as [string, string | undefined];
      if (!session.store) return;
      const text = await session.textOf(page.name);
      let next = rewrite(text, 'kind', () => kind, 'kind', kind);
      if (next !== undefined && stream) next = rewrite(next, 'stream', () => stream, 'stream', stream) ?? next;
      if (next === undefined) throw new Error(`${page.name}.md could not be rewritten`);
      await keep({ say: `${page.title} is now a ${kind}.`, write: [{ path: `${page.name}.md`, data: next }] });
      route.go(viewOf(kind), page.name);
    });
  const copy = (t: string) => navigator.clipboard?.writeText(t).then(() => notify(`Copied ${t}`, 'info'));
</script>

<div class="ident">
  <KindTag {page} big />
  <div>
    {#if host}
      <span class="title">{page.title}</span>
    {:else}
      <button class="title ghost" title="Rename (F2)" onclick={() => askTitle(page)} disabled={session.busy}>{page.title}</button>
      <button class="path ghost" title="Copy the path" onclick={() => copy(`${page.name}.md`)}>{page.name}.md</button>
    {/if}
  </div>
</div>
<dl class="facts">
  <dt>Kind</dt>
  {#if isItem(page)}
    <dd>
      <select value={choice} onchange={reclassify} disabled={session.busy} aria-label="Kind">
        {#each CHOICES as k (k)}<option value={k}>{k}</option>{/each}
      </select>
    </dd>
    {#if page.engine}<dt>Engine</dt>
      <dd>{page.engine}</dd>{/if}
    {#if page.format}<dt>Format</dt>
      <dd>{page.format}</dd>{/if}
  {:else}
    <dd>{isSnapshot(page) ? 'snapshot (bundle)' : page.kind}</dd>
    {#if page.kind === 'bundle' && page.layout}<dt>Layout</dt>
      <dd>{page.layout}</dd>{/if}
    {#if page.kind === 'device'}<dt>Driver</dt>
      <dd>{page.driver}</dd>{/if}
  {/if}
  {#if page.added}<dt>Added</dt>
    <dd>{page.added.slice(0, 10)}</dd>{/if}
  {#if page.source && 'text' in page.source}<dt>Source</dt>
    <dd>{page.source.text}</dd>{/if}
</dl>
{#if !host}<PageTags {page} />{/if}

<style>
  .ident {
    display: flex;
    gap: 0.7rem;
    align-items: flex-start;
  }
  .ident > div {
    min-width: 0;
  }
  .title {
    font-weight: 700;
    font-size: 1.05rem;
    margin: 0;
    padding: 0;
    min-height: 0;
    text-align: left;
    overflow-wrap: anywhere;
    cursor: text;
  }
  .title:hover:not(:disabled) {
    background: none;
    color: var(--accent);
  }
  .path {
    min-height: 0;
    padding: 0;
    font: 400 0.75rem var(--mono);
    color: var(--soft);
    text-align: left;
    overflow-wrap: anywhere;
  }
  .path:hover:not(:disabled) {
    background: none;
    color: var(--accent);
  }
  .facts {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 0.35rem 0.9rem;
    margin: 0.8rem 0;
    font-size: 0.85rem;
    align-items: center;
  }
  dt {
    color: var(--faint);
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  dd select {
    width: 100%;
    min-height: 30px;
  }
</style>
