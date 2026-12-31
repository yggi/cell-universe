<script lang="ts">
  // Where a device's tiers are (decisions 091, 134 and 147), in one row under its head: its overview, named as the device
  // is (the tab says whose page this is, the head's title scrolled away), then Play, Edit and
  // Manage by when each is safe (Play while performing, Edit while preparing, Manage never in front of an audience). A
  // tier is its first sub-page (one view, one address): the open tier draws its icon and its name, then its other
  // sub-pages; a folded tier is its icon alone, a tap from its first sub-page, so every sub-page is two taps from the
  // overview. Wider than its room, the row scrolls sideways inside itself alone.
  import type { LibraryPage } from '../../core';
  import { activitiesHere, DO_GROUPS, TIER_LABELS, tiersHere, type DeviceTier } from '../contrib';
  import Icon from '../Icon.svelte';
  import { pageHref, tierHref, route } from '../route.svelte';

  let { page }: { page: LibraryPage } = $props();
  const subject = $derived({ type: 'page' as const, page });
  const tiers = $derived(tiersHere(subject));
  const at = $derived(route.tier?.split('/')[0] ?? null);
  const sub = $derived(route.tier?.includes('/') ? route.tier.slice(route.tier.indexOf('/') + 1) : null);
  const subs = $derived(activitiesHere(subject).filter((a) => a.block));
  const subsOf = (t: DeviceTier) => subs.filter((a) => a.group === t);
  const when = (t: DeviceTier) => DO_GROUPS.find((g) => g.id === t)!;
  // the sub-page open kept in sight as the row scrolls
  let row = $state<HTMLElement>();
  $effect(() => {
    void route.tier;
    row?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
</script>

{#if tiers.length}
  <nav class="parts" aria-label="Its tiers" bind:this={row}>
    <a href={pageHref(page)} aria-current={at === null ? 'page' : undefined} title="Its overview">{page.title}</a>
    {#each tiers as t (t)}
      {@const open = at === t}
      {@const own = open ? subsOf(t).slice(1) : []}
      <span class="part" class:open class:grouped={open}>
        <a
          class="name group"
          href={tierHref(page, t)}
          title="{when(t).label}: {when(t).when}"
          aria-label={TIER_LABELS[t]}
          aria-current={open && !own.some((a) => sub?.split('/')[0] === a.id) ? 'page' : undefined}
        >
          <Icon name={when(t).icon} size="1.15em" />{#if open}<span class="word">{TIER_LABELS[t]}</span>{/if}
        </a>
        {#each own as a (a.id)}
          <a class="tool" href={tierHref(page, `${t}/${a.id}`)} aria-current={sub?.split('/')[0] === a.id ? 'page' : undefined}>{a.label}</a>
        {/each}
      </span>
    {/each}
  </nav>
{/if}

<style>
  /* one row of tabs that are links (decision 134), as TabList draws a tab, the open group's tools after its name */
  .parts {
    display: flex;
    align-items: stretch;
    gap: 0.1rem;
    overflow-x: auto;
    scrollbar-width: none;
    border-bottom: 1px solid var(--line);
    flex-shrink: 0;
  }
  .parts::-webkit-scrollbar {
    display: none;
  }
  .part {
    display: flex;
    align-items: stretch;
  }
  .part.grouped {
    background: color-mix(in srgb, var(--panel) 60%, transparent);
    border-radius: 4px 4px 0 0;
    padding-right: 0.2rem;
  }
  a {
    display: inline-flex;
    align-items: center;
    min-height: 32px;
    padding: 0 0.65rem;
    color: var(--soft);
    text-decoration: none;
    font-size: 0.86rem;
    white-space: nowrap;
    border-bottom: 2px solid transparent;
    margin-bottom: -1px;
  }
  a:hover {
    color: var(--text);
  }
  a[aria-current='page'] {
    color: var(--text);
    border-bottom-color: var(--accent);
  }
  /* the open tier: its icon in the accent and its name, the first of its sub-pages */
  .grouped .name.group {
    color: var(--accent);
    gap: 0.4rem;
    padding-right: 0.65rem;
  }
  .word {
    color: var(--text);
  }
  .tool {
    padding: 0 0.55rem;
  }
  /* a group's icon is its name; a tap target as wide as it is tall */
  .name.group {
    justify-content: center;
    min-width: 36px;
    padding: 0 0.45rem;
  }
  @media (pointer: coarse) {
    .name.group {
      min-width: 44px;
    }
  }
</style>
