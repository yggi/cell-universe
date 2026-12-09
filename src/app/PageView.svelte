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
  import { activitiesHere, movedPart, partsHere } from './contrib';
  import ControlPage from './device/ControlPage.svelte';
  import DeviceOverview from './device/DeviceOverview.svelte';
  import DoPage from './device/DoPage.svelte';
  import SideNav from './device/SideNav.svelte';
  import { partHref, route } from './route.svelte';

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

  // a device's parts (decisions 091, 130 and 134): its own page, then Control and Edit (a tool each, `control/<id>`,
  // `edit/<id>`), On it, For it and Manage (`manage/<id>` for one thing there), each a page of its own
  const device = $derived(page.kind === 'device' ? page : null);
  const subject = $derived({ type: 'page' as const, page });
  const parts = $derived(device ? partsHere(subject) : []);
  const part = $derived(parts.length ? route.part : null);
  // an address an earlier decision wrote, moved where it went, in place of it in the history
  $effect(() => {
    const moved = device && part ? movedPart(subject, part) : part;
    if (moved && moved !== part) location.replace(partHref(page, moved));
  });
  const top = $derived(part ? part.split('/')[0]! : null);
  const sub = $derived(part && part.includes('/') ? part.slice(part.indexOf('/') + 1) : undefined);
  const activity = $derived(top === 'manage' && sub ? activitiesHere(subject).find((a) => a.id === sub && a.block) : undefined);
</script>

{#snippet notesOf()}
  {#if opened.note}<p class="note">{opened.note}</p>{/if}
  {#if notes}
    <h2 class="label">Notes</h2>
    <Laid body={notes} {page} {mine} />
  {/if}
{/snippet}

{#if device && parts.length}
  <article class:fit={!!part}>
    <!-- its overview draws its face large in its card; its parts draw it small in the head -->
    <PageHead {page} picture={!!part} />
    <SideNav {page} />
    {#if !part}
      <Blocks subject={{ type: 'page', page }} side={null} />
      <DeviceOverview page={device} />
      {@render notesOf()}
    {:else if top === 'control' || top === 'edit'}
      <ControlPage page={device} group={top} tool={sub} />
    {:else if activity}
      <Blocks subject={{ type: 'page', page }} only={activity.id} panels />
    {:else if top === 'manage'}
      <div class="scroll"><DoPage page={device} groups={['manage']} /></div>
    {:else if top === 'on' || top === 'for'}
      <Blocks subject={{ type: 'page', page }} side={top} panels />
      <!-- what relates to it, past what For it already lists (decision 087) -->
      {#if top === 'for'}<Related {page} skip={['in:device', 'in:for']} />{/if}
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
  /* a device's part fills the pane and never scrolls; its panels scroll within themselves (decision 091) */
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
