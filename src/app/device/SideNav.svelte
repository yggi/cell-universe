<script lang="ts">
  // Where a device's parts are (decisions 091, 130 and 134), in one row under its head: its overview, then 091's groups by
  // when each is safe (Control while performing, Edit while preparing, Manage never in front of an audience) and what is
  // on it and for it, each group drawn as its icon (decision 135). The group open lays its tools out after its name in the same row, the tool open marked; the others
  // stay a name, a tap from their first tool. Wider than its room, the row scrolls sideways inside itself alone.
  import type { LibraryPage } from '../../core';
  import { activitiesHere, DO_GROUPS, PART_LABELS, partsHere, type DevicePart } from '../contrib';
  import Icon from '../Icon.svelte';
  import { pageHref, partHref, route } from '../route.svelte';

  let { page }: { page: LibraryPage } = $props();
  const subject = $derived({ type: 'page' as const, page });
  const parts = $derived(partsHere(subject));
  const at = $derived(route.part?.split('/')[0] ?? null);
  const sub = $derived(route.part?.includes('/') ? route.part.slice(route.part.indexOf('/') + 1) : null);
  const tools = $derived(activitiesHere(subject).filter((a) => a.block));
  const toolsOf = (p: DevicePart) => tools.filter((a) => a.group === p);
  const when = (p: DevicePart) => DO_GROUPS.find((g) => g.id === p);
  /** A group's own address: Control's and Edit's their first tool, Manage's its list of what is done there. */
  const hrefOf = (p: DevicePart) => {
    const first = toolsOf(p)[0];
    return partHref(page, p !== 'manage' && first ? `${p}/${first.id}` : p);
  };
  // the tool open kept in sight as the row scrolls
  let row = $state<HTMLElement>();
  $effect(() => {
    void route.part;
    row?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
</script>

{#if parts.length}
  <nav class="parts" aria-label="Its parts" bind:this={row}>
    <a href={pageHref(page)} aria-current={at === null ? 'page' : undefined}>Overview</a>
    {#each parts as p (p)}
      {@const open = at === p}
      {@const own = open ? toolsOf(p) : []}
      <span class="part" class:open class:grouped={own.length > 0}>
        <a
          class="name"
          class:group={!!when(p)}
          href={hrefOf(p)}
          title={when(p) ? `${when(p)!.label}: ${when(p)!.when}` : undefined}
          aria-label={when(p) ? PART_LABELS[p] : undefined}
          aria-current={open && (!sub || !own.length) ? 'page' : undefined}
        >
          {#if when(p)}<Icon name={when(p)!.icon} size="1.15em" />{:else}{PART_LABELS[p]}{/if}
        </a>
        {#each own as t (t.id)}
          <a class="tool" href={partHref(page, `${p}/${t.id}`)} aria-current={sub === t.id || (!sub && p !== 'manage' && t === own[0]) ? 'page' : undefined}>{t.label}</a>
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
  /* the open group's name, a heading of its tools */
  .grouped .name {
    font: 0.66rem var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text);
    padding-right: 0.35rem;
  }
  .grouped .name.group {
    color: var(--accent);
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
