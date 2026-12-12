<script lang="ts">
  // Where a setup's tiers are (decision 156), in one row under its head, as a device's (`../device/SideNav.svelte`):
  // its Overview, then Devices, Routes and Settings. A tier is its first sub-page: the open one draws its icon and its
  // name, then its other sub-pages; a folded one is its icon alone. On the Overview, Flow or Table at the row's end, as
  // a folder offers Atlas or Table.
  import type { SetupPage } from '../../core';
  import Segmented from '../../ui/Segmented.svelte';
  import Icon from '../Icon.svelte';
  import { pageHref, route, tierHref } from '../route.svelte';
  import { overview, type OverviewAs } from './overview.svelte';
  import { SETUP_TIERS, setupSubs } from './tiers';

  let { page }: { page: SetupPage } = $props();
  const at = $derived(route.tier?.split('/')[0] ?? null);
  const sub = $derived(route.tier?.includes('/') ? route.tier.slice(route.tier.indexOf('/') + 1) : null);
  const AS: readonly { value: OverviewAs; label: string }[] = [
    { value: 'flow', label: 'Flow' },
    { value: 'table', label: 'Table' },
  ];
  let row = $state<HTMLElement>();
  $effect(() => {
    void route.tier;
    row?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
</script>

<div class="row">
  <nav class="parts" aria-label="Its tiers" bind:this={row}>
    <a href={pageHref(page)} aria-current={at === null ? 'page' : undefined}>Overview</a>
    {#each SETUP_TIERS as t (t.id)}
      {@const open = at === t.id}
      {@const own = open ? setupSubs(page, t.id) : []}
      <span class="part" class:grouped={open}>
        <a class="name" href={tierHref(page, t.id)} title="{t.label}: {t.hint}" aria-label={t.label} aria-current={open && !sub ? 'page' : undefined}>
          <Icon name={t.icon} size="1.15em" />{#if open}<span class="word">{t.label}</span>{/if}
        </a>
        {#each own as s (s.id)}
          <a class="tool" href={tierHref(page, `${t.id}/${s.id}`)} aria-current={sub === s.id ? 'page' : undefined}>{s.label}</a>
        {/each}
      </span>
    {/each}
  </nav>
  {#if at === null}
    <span class="as"><Segmented small options={AS} value={overview.as(page.name)} label="Show the setup as" onchange={(v) => overview.set(page.name, v)} /></span>
  {/if}
</div>

<style>
  /* as a device's row of tiers (decision 134): tabs that are links, the open tier's sub-pages after its name */
  .row {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    border-bottom: 1px solid var(--line);
    flex-shrink: 0;
  }
  .parts {
    display: flex;
    align-items: stretch;
    gap: 0.1rem;
    overflow-x: auto;
    scrollbar-width: none;
    flex: 1;
    min-width: 0;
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
  }
  a:hover {
    color: var(--text);
  }
  a[aria-current='page'] {
    color: var(--text);
    border-bottom-color: var(--accent);
  }
  .name {
    justify-content: center;
    min-width: 36px;
    padding: 0 0.45rem;
  }
  .grouped .name {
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
  .as {
    flex: none;
  }
  @media (pointer: coarse) {
    .name {
      min-width: 44px;
    }
  }
</style>
