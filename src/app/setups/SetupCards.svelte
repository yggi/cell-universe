<script lang="ts">
  // A setup's Overview under its graph (decision 152): a card a table, its overlap and its gaps a line each, each opening
  // its sub-page: its devices (Manage), its routes (Edit), its settings (Use).
  import { deviceRows, driverOf, routeRows, type RouteState, type SetupPage } from '../../core';
  import Dot from '../../ui/Dot.svelte';
  import { devices } from '../devices.svelte';
  import { tierHref } from '../route.svelte';
  import { tableState } from './tables.svelte';

  let { page }: { page: SetupPage } = $props();
  const now = $derived(tableState(page));
  const rows = $derived(deviceRows(page, now.graph, devices.pages(), now.online, driverOf));
  const members = $derived(rows.filter((r) => r.inSetup));
  const away = $derived(members.filter((r) => !r.online));
  const outside = $derived(rows.filter((r) => r.standing === 'outside'));
  const routes = $derived(routeRows(now.shown, now.wireState, now.foundKeys));
  const n = (s: RouteState) => routes.filter((r) => r.state === s).length;
  const loads = $derived(page.loads?.length ?? 0);
  const controls = $derived(page.controls?.length ?? 0);
</script>

<section class="cards" aria-label="{page.title} at a glance">
  <a class="card" href={tierHref(page, 'manage/devices')}>
    <header>
      <h2>Devices</h2>
      <span class="soft small">Manage › Devices</span>
    </header>
    <p class="row"><Dot tone={away.length ? 'look' : 'on'} />{members.length - away.length} of {members.length} here</p>
    {#each away as r (r.name)}<p class="row"><Dot tone="warn" />{r.title} away</p>{/each}
    {#each outside as r (r.name)}<p class="row"><Dot tone="look" />{r.title} here, left out</p>{/each}
  </a>
  <a class="card" href={tierHref(page, 'edit/routes')}>
    <header>
      <h2>Routes</h2>
      <span class="soft small">Edit › Routes</span>
    </header>
    <p class="row"><Dot tone="ok" />{n('heard')} heard · {n('declared')} not checked</p>
    {#if n('failed')}<p class="row"><Dot tone="warn" />{n('failed')} failed</p>{/if}
    {#if n('missing')}<p class="row"><Dot tone="warn" />{n('missing')} missing</p>{/if}
    {#if n('found')}<p class="row"><Dot tone="look" />{n('found')} found, not on the page</p>{/if}
  </a>
  <a class="card" href={tierHref(page, 'control/settings')}>
    <header>
      <h2>Settings</h2>
      <span class="soft small">Use › Settings</span>
    </header>
    <p class="row"><Dot tone={loads ? 'on' : 'off'} />{loads} load{loads === 1 ? '' : 's'}, in order</p>
    <p class="row"><Dot tone={controls ? 'on' : 'off'} />{controls} control{controls === 1 ? '' : 's'} bound</p>
  </a>
</section>

<style>
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    gap: 0.7rem;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.6rem 0.7rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    color: var(--text);
    text-decoration: none;
  }
  .card:hover {
    border-color: var(--line-strong);
  }
  header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem;
  }
  h2 {
    font-size: 0.95rem;
    margin: 0;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    margin: 0;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
