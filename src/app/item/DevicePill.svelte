<script lang="ts">
  // A device in a line (decision 081, after 072): whether it is there, its title as its link, what it is, the port it
  // speaks by, when it was read; the place's action in `trail` (Add). The same device as a card is `DeviceCard`; both
  // read `device.ts`. Its width decides what it shows: the title before anything said beside it.
  import type { Snippet } from 'svelte';
  import type { AudioFound, DevicePage, Found } from '../../core';
  import { hrefOf } from '../route.svelte';
  import { deviceAtAGlance } from './device';
  import DeviceIcon from './DeviceIcon.svelte';
  import Icon from '../Icon.svelte';
  import { toolLinks } from './device-tools';

  let { page, found, trail }: { page?: DevicePage; found?: { midi?: Found; audio?: AudioFound }; trail?: Snippet } = $props();
  const d = $derived(deviceAtAGlance(page, found));
  // its first tool, a tap away (decision 146)
  const first = $derived(page ? toolLinks(page)[0] : undefined);
</script>

<span class="box">
  <span class="pill">
    <DeviceIcon driver={d.driver} {page} found={d.midi} online={d.online} reading={d.reading} height={20} />
    {#if page}<a class="t" href={hrefOf('devices', page.name)} title={d.title}>{d.title}</a>{:else}<span class="t" title={d.title}>{d.title}</span>{/if}
    <span class="what">{d.what}</span>
    <span class="where num" title={d.ports.map((p) => `${p.role}: ${p.label} (${p.ways})`).join('\n') || d.where}>
      {d.ports[0] ? `${d.ports[0].label} · ${d.ports[0].ways}` : d.where}{d.ports.length > 1 ? ` +${d.ports.length - 1}` : ''}
    </span>
    {#if d.read}<span class="read num">{d.read}</span>{/if}
    {#if first}<a class="tool" href={first.href} title={first.label} aria-label={first.label}>
        {#if first.icon}<Icon name={first.icon} size="0.9em" />{:else}{first.label}{/if}
      </a>{/if}
    {@render trail?.()}
  </span>
</span>

<style>
  .box {
    display: block;
    flex: 1;
    min-width: 0;
    container-type: inline-size;
  }
  .pill {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    min-width: 0;
  }
  .t {
    flex: 1 1 6rem;
    min-width: 5rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text);
    text-decoration: none;
    font-weight: 500;
  }
  a.t:hover {
    text-decoration: underline;
  }
  .what,
  .where,
  .read {
    flex: 0 3 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.75rem;
    color: var(--soft);
  }
  .tool {
    flex: none;
    display: inline-grid;
    place-items: center;
    color: var(--soft);
    text-decoration: none;
  }
  .tool:hover {
    color: var(--text);
  }
  .where {
    font-family: var(--mono);
    color: var(--faint);
  }
  @container (max-width: 34rem) {
    .what {
      display: none;
    }
  }
  @container (max-width: 24rem) {
    .read {
      display: none;
    }
  }
  @container (max-width: 17rem) {
    .where {
      display: none;
    }
  }
</style>
