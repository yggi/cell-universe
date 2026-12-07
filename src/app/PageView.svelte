<script lang="ts">
  // The open page in the centre (decisions 017 and 037): its head (the page's largest face, `item/PageHead.svelte`), the blocks its providers declare for what it is (a
  // recording's editor, a crate's members, a device's state and its driver's panel), its notes with their live queries
  // (decision 035), and what it is related to (decision 034). What it is and what it touches is the context pane's.
  import PageHead from './item/PageHead.svelte';
  import Related from './Related.svelte';
  import QueryBlock from './QueryBlock.svelte';
  import Blocks from './Blocks.svelte';
  import Prose from './Prose.svelte';
  import { bodyParts, isItem, type LibraryPage } from '../core';
  import { opened } from './opened.svelte';
  import { changeQuery } from './pages.svelte';
  import { session } from './session.svelte';
  import { activitiesHere, sidesHere, type Side } from './contrib';
  import DeviceOverview from './device/DeviceOverview.svelte';
  import DoPage from './device/DoPage.svelte';
  import SideNav from './device/SideNav.svelte';
  import { route } from './route.svelte';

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

  // a device's parts (decision 088): its own page, each side a page of its own, each thing done with it a page under Do
  const device = $derived(page.kind === 'device' ? page : null);
  const sides = $derived(device ? sidesHere({ type: 'page', page }) : []);
  const part = $derived(sides.length ? route.part : null);
  const side = $derived(part ? (part.split('/')[0] as Side) : null);
  const doing = $derived(part?.startsWith('do/') ? part.slice(3) : null);
  const activity = $derived(doing ? activitiesHere({ type: 'page', page }).find((a) => a.id === doing && a.block) : undefined);
</script>

{#snippet notesOf()}
  {#if opened.note}<p class="note">{opened.note}</p>{/if}
  {#if notes}
    <h2 class="label">Notes</h2>
    {#each parts as part, i (i)}
      {#if 'query' in part}<QueryBlock text={part.query} onchange={mine ? () => changeQuery(page, part.k, part.query) : undefined} />{:else}<Prose text={part.prose} />{/if}
    {/each}
  {/if}
{/snippet}

{#if device && sides.length}
  <article class:fit={!!part}>
    <PageHead {page} />
    <SideNav {page} />
    {#if !part}
      <Blocks subject={{ type: 'page', page }} side={null} />
      <DeviceOverview page={device} />
      {@render notesOf()}
    {:else if activity}
      <Blocks subject={{ type: 'page', page }} only={activity.id} panels />
    {:else if side === 'do'}
      <div class="scroll"><DoPage page={device} /></div>
    {:else if side === 'on' || side === 'for'}
      <Blocks subject={{ type: 'page', page }} {side} panels />
      <!-- what relates to it, past what For it already lists (decision 087) -->
      {#if side === 'for'}<Related {page} skip={['in:device', 'in:for']} />{/if}
    {:else}
      <p class="soft">{page.title} has no part {part}.</p>
    {/if}
  </article>
{:else}
  <article>
    <PageHead {page} />
    <Blocks subject={{ type: 'page', page }} />
    {@render notesOf()}
    <Related {page} />
  </article>
{/if}

<style>
  article {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-width: 0;
  }
  /* a device's part fills the pane and never scrolls; its panels scroll within themselves (decision 088) */
  article.fit {
    height: 100%;
    min-height: 0;
  }
  .scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
  @media (max-width: 40rem) {
    article.fit {
      height: auto;
    }
  }
  h2 {
    margin: 0.75rem 0 0;
  }
  .note {
    margin: 0;
    color: var(--warn);
  }
</style>
