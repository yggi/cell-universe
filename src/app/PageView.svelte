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
  import { movedTier, tiersHere, type DoGroup } from './contrib';
  import ControlPage from './device/ControlPage.svelte';
  import DeviceOverview from './device/DeviceOverview.svelte';
  import SideNav from './device/SideNav.svelte';
  import SetupBlock from './blocks/SetupBlock.svelte';
  import SetupBase from './setups/SetupBase.svelte';
  import SetupLayer from './setups/SetupLayer.svelte';
  import SetupNav from './setups/SetupNav.svelte';
  import SetupTable from './setups/SetupTable.svelte';
  import SetupTier from './setups/SetupTier.svelte';
  import { overview } from './setups/overview.svelte';
  import { setups } from './setups.svelte';
  import { isSetupTier, movedSetupTier } from './setups/tiers';
  import { tierHref, route } from './route.svelte';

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

  // a device's tiers (decisions 091, 130, 134 and 147): its own page, then Use, Edit and Manage, a sub-page each
  // (`control/<id>`, `edit/<id>`, `manage/<id>`), each a page of its own
  const device = $derived(page.kind === 'device' ? page : null);
  // a setup's page has tiers of its own, Devices, Routes and Settings, its tables its sub-pages (decisions 152 and 156)
  // (with its bases folded under it, decision 168: its rows its own and its bases', changes landing on its own page)
  const setup = $derived(page.kind === 'setup' ? (void session.library, setups.folded(page).setup) : null);
  const subject = $derived({ type: 'page' as const, page });
  const tiers = $derived(device ? tiersHere(subject) : []);
  const tier = $derived(tiers.length || setup ? route.tier : null);
  // an address an earlier decision wrote, moved where it went, in place of it in the history
  $effect(() => {
    const moved = device && tier ? movedTier(subject, tier) : setup && tier ? movedSetupTier(tier) : tier;
    if (moved && moved !== tier) location.replace(tierHref(page, moved));
  });
  const top = $derived(tier ? tier.split('/')[0]! : null);
  const sub = $derived(tier && tier.includes('/') ? tier.slice(tier.indexOf('/') + 1) : undefined);
</script>

{#snippet notesOf()}
  {#if opened.note}<p class="note">{opened.note}</p>{/if}
  {#if notes}
    <h2 class="label">Notes</h2>
    <Laid body={notes} {page} {mine} />
  {/if}
{/snippet}

{#if setup}
  <article class:fit={!!tier}>
    <PageHead {page} picture={!!tier} />
    <SetupNav page={setup} />
    {#if !tier}
      <!-- its Overview: its Flow (the graph) or its Table (a device a row), the summary line over either -->
      {@const table = overview.as(setup.name) === 'table'}
      <SetupBase page={setup} />
      <SetupLayer page={setup} />
      <SetupBlock {setup} page={setup} part={table ? 'summary' : 'overview'} />
      {#if table}<SetupTable page={setup} />{/if}
      <Blocks subject={{ type: 'page', page }} side={null} skip={['setup']} />
      {@render notesOf()}
    {:else if isSetupTier(top ?? '')}
      <SetupTier page={setup} tier={top as 'devices' | 'routes' | 'settings'} {sub} />
    {:else}
      <p class="soft">{page.title} has no tier {tier}.</p>
    {/if}
  </article>
{:else if device && tiers.length}
  <article class:fit={!!tier}>
    <!-- its overview draws its face large in its card; its tiers draw it small in the head -->
    <PageHead {page} picture={!!tier} />
    <!-- drawn again when a driver is learned from what its device brought (decision 172): its controls and face its own -->
    {#key devices.learned}
      <SideNav {page} />
      {#if !tier}
        <Blocks subject={{ type: 'page', page }} side={null} />
        <DeviceOverview page={device} />
        {@render notesOf()}
      {:else if top === 'control' || top === 'edit' || top === 'manage'}
        <ControlPage {page} group={top as DoGroup} tool={sub} />
      {:else}
        <p class="soft">{page.title} has no tier {tier}.</p>
      {/if}
    {/key}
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
  /* a device's tier fills the pane and never scrolls; its panels scroll within themselves (decision 091) */
  article.fit {
    height: 100%;
    min-height: 0;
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
