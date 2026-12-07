<script lang="ts">
  // The open page in the centre (decisions 017 and 037): its head (the page's largest face, `item/PageHead.svelte`), the blocks its providers declare for what it is (a
  // recording's editor, a crate's members, a device's state and its driver's panel), its notes with their live queries
  // (decision 035) and its other fenced blocks in its layout (decision 089), and what it is related to (decision 034). What it is and what it touches is the context pane's.
  import PageHead from './item/PageHead.svelte';
  import Related from './Related.svelte';
  import Blocks from './Blocks.svelte';
  import Laid from './Laid.svelte';
  import { isItem, type LibraryPage } from '../core';
  import { opened } from './opened.svelte';
  import { session } from './session.svelte';
  import { devices } from './devices.svelte';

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
  // its fenced blocks each drawn by its provider (decision 089), a query changed there on a page at home only
  const mine = $derived((void session.library, !!session.library?.pages.has(page.name)));
</script>

<article>
  <PageHead {page} />

  <Blocks subject={{ type: 'page', page }} live={page.kind === 'device' && devices.online(page)} />

  {#if opened.note}<p class="note">{opened.note}</p>{/if}

  {#if notes}
    <h2 class="label">Notes</h2>
    <Laid body={notes} {page} {mine} />
  {/if}
  <!-- a device's snapshots are its History, and what is for it its For it side (decision 087) -->
  <Related {page} skip={page.kind === 'device' ? ['in:device', 'in:for'] : []} />
</article>

<style>
  article {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-width: 0;
  }
  h2 {
    margin: 0.75rem 0 0;
  }
  .note {
    margin: 0;
    color: var(--warn);
  }
</style>
