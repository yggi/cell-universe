<script lang="ts">
  // The open page in the centre (decisions 017 and 037): its head, the blocks its providers declare for what it is (a
  // recording's editor, a crate's members, a device's state and its driver's panel), its notes with their live queries
  // (decision 035), and what it is related to (decision 034). What it is and what it touches is the context pane's.
  import ViewHead from './ViewHead.svelte';
  import Related from './Related.svelte';
  import QueryBlock from './QueryBlock.svelte';
  import Blocks from './Blocks.svelte';
  import Prose from './Prose.svelte';
  import { bodyParts, isItem, isSnapshot, type LibraryPage } from '../core';
  import KindTag from './KindTag.svelte';
  import { opened } from './opened.svelte';
  import { changeQuery } from './pages.svelte';
  import { session } from './session.svelte';

  let { page }: { page: LibraryPage } = $props();

  $effect(() => opened.follow(page));

  const item = $derived(isItem(page) ? page : null);
  // the prose, without the embed of the page's own file or its cells text (each is shown above)
  const notes = $derived(
    (item?.cells ? page.body.replace(/^```cells[ \t]*\n[\s\S]*?^```[ \t]*$/m, '') : page.body)
      .split('\n')
      .filter((l) => !/^!\[[^\]]*\]\([^)]*\)\s*$/.test(l.trim()))
      .join('\n')
      .trim(),
  );
  // each query numbered as the page's text holds it, to be changed there; a page at home only, a repository's read-only
  const parts = $derived.by(() => {
    let k = 0;
    return bodyParts(notes).map((p) => ('query' in p ? { ...p, k: k++ } : p));
  });
  const mine = $derived((void session.library, !!session.library?.pages.has(page.name)));
  const sub = $derived(
    [
      item?.kind === 'processor' && item.stream ? `${item.stream} → ${item.stream}` : '',
      item?.engine ? `engine ${item.engine}` : '',
      item?.format ?? '',
      page.kind === 'bundle' ? (isSnapshot(page) ? 'snapshot' : (page.layout ?? '')) : '',
    ].filter(Boolean),
  );
</script>

<article>
  <ViewHead title={page.title}>
    <KindTag {page} />{#each sub as s, i (s)}{#if i}<span class="sep">·</span>{/if}{s}{/each}
  </ViewHead>

  <Blocks subject={{ type: 'page', page }} />

  {#if opened.note}<p class="note">{opened.note}</p>{/if}

  {#if notes}
    <h2 class="label">Notes</h2>
    {#each parts as part, i (i)}
      {#if 'query' in part}<QueryBlock text={part.query} onchange={mine ? () => changeQuery(page, part.k, part.query) : undefined} />{:else}<Prose text={part.prose} />{/if}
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
  .note {
    margin: 0;
    color: var(--warn);
  }
</style>
