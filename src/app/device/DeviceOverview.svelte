<script lang="ts">
  // A device's own page below its card (decision 088): each of its sides at a glance, never what the side's page shows.
  // On it: how many slots it holds and when that was known, and its history's last change; For it: its documents and
  // the pages kept for it, counted; Do: what can be done with it, by group, each a tap away.
  import { changeWords, documentOf, driverOf, historyOf, snapshotsOf, type DevicePage } from '../../core';
  import { activitiesHere, DO_GROUPS, sidesHere } from '../contrib';
  import { devices } from '../devices.svelte';
  import { groupsOf } from '../relations.svelte';
  import { partHref } from '../route.svelte';
  import { session } from '../session.svelte';

  let { page }: { page: DevicePage } = $props();
  const subject = $derived({ type: 'page' as const, page });
  const sides = $derived(sidesHere(subject));
  const driver = $derived(driverOf(page.driver));
  const holding = $derived(devices.holdingOf(page));
  const spans = $derived(historyOf(snapshotsOf(page.name, session.pages)));
  const last = $derived(spans.find((s) => s.changes.length));
  const forIt = $derived(groupsOf(page).find((g) => g.key === 'for' && g.dir === 'in')?.pages ?? []);
  const docs = $derived(driver?.documents ?? []);
  const kept = $derived(forIt.filter((p) => documentOf(p)).length);
  const activities = $derived(activitiesHere(subject));
  const groups = $derived(DO_GROUPS.map((g) => ({ ...g, items: activities.filter((a) => a.group === g.id) })).filter((g) => g.items.length));
  const when = (t: string) => t.slice(0, 16).replace('T', ' ');
</script>

<div class="tiles">
  {#if sides.includes('on')}
    <a class="tile" href={partHref(page, 'on')}>
      <h2 class="label">On it</h2>
      <p class="big num">{holding?.placements.length ?? 0}<span class="unit">slots</span></p>
      <p class="soft">{holding ? `as ${holding.saved ? 'kept' : 'read'} ${when(holding.at)}` : 'not read yet'}</p>
      {#if last}
        <p class="change">{changeWords(last.changes[0]!, driver?.parameters ?? [])}{last.changes.length > 1 ? `, and ${last.changes.length - 1} more` : ''}</p>
        <p class="soft">changed {when(last.from)}</p>
      {:else}<p class="soft">{spans.length ? `unchanged since ${when(spans.at(-1)!.from)}` : 'no history yet'}</p>{/if}
    </a>
  {/if}
  {#if sides.includes('for')}
    <a class="tile" href={partHref(page, 'for')}>
      <h2 class="label">For it</h2>
      <p class="big num">{forIt.length - kept}<span class="unit">pages</span></p>
      {#if docs.length}<p class="soft">{kept} of {docs.length} documents kept</p>{/if}
      {#each forIt.filter((p) => !documentOf(p)).slice(0, 3) as p (p.name)}<p class="item">{p.title}</p>{/each}
    </a>
  {/if}
  {#if sides.includes('do')}
    <a class="tile" href={partHref(page, 'do')}>
      <h2 class="label">Do</h2>
      <p class="big num">{activities.length}<span class="unit">things</span></p>
      {#each groups as g (g.id)}<p class="item"><span class="g">{g.label}</span> {g.items.map((a) => a.label).join(', ')}</p>{/each}
    </a>
  {/if}
</div>

<style>
  .tiles {
    display: grid;
    gap: 1rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
  }
  .tile {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 0.8rem 0.9rem;
    color: var(--text);
    text-decoration: none;
    min-width: 0;
  }
  a.tile:hover {
    border-color: var(--accent);
  }
  h2 {
    margin: 0;
  }
  p {
    margin: 0;
    font-size: 0.85rem;
  }
  .big {
    font-size: 1.6rem;
  }
  .unit {
    font-size: 0.8rem;
    color: var(--soft);
    margin-left: 0.35rem;
  }
  .item,
  .change {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .g {
    font: 0.7rem var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--soft);
  }
</style>
