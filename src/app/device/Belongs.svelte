<script lang="ts">
  // What a device is part of, on its Manage page (decision 215): the setups that hold it, the one the app runs on first,
  // each with its cables, and how it was last probed and checked. This computer is in every setup.
  import { isDevicePreset, type DevicePage, type SetupPage } from '../../core';
  import { Dot, Section } from '@yggi/cell-ui/ui';
  import { deviceProbe } from '../device-probe.svelte';
  import { isHostDevice } from '../host-page';
  import { hrefOf, pageHref, tierHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';

  let { page }: { page: DevicePage } = $props();
  const host = $derived(isHostDevice(page));
  const loaded = $derived(setups.loaded);
  const holding = $derived(
    [...(session.library?.pages.values() ?? [])]
      .filter((p): p is SetupPage => p.kind === 'setup' && (host || (p as SetupPage).devices.includes(page.name)))
      .sort((a, b) => Number(b.name === loaded) - Number(a.name === loaded) || a.title.localeCompare(b.title)),
  );
  const presets = $derived([...(session.library?.pages.values() ?? [])].filter((p) => isDevicePreset(p, page.driver, (n) => session.library?.pages.get(n))).length);
  const kept = $derived(deviceProbe.kept(page));
</script>

<Section title="Setups" count={holding.length} level={3}>
  {#each holding as s (s.name)}
    <p class="line">
      <Dot tone={s.name === loaded ? 'live' : 'off'} /><a href={pageHref(s)}>{s.title}</a>
      <span class="soft">{s.name === loaded ? 'the app runs on it' : `${s.devices.length} devices`} · {setups.cablesSay(s.routes)}</span>
    </p>
  {:else}
    <p class="soft">In no setup yet. <a href={hrefOf('setups')}>Setups</a></p>
  {/each}
</Section>
<Section title="Checks" level={3}>
  {#if host}
    <p class="line"><a href={hrefOf('checks')}>What this computer hears</a> <span class="soft">its outputs and inputs, checked</span></p>
  {:else}
    <p class="line">
      <Dot tone={kept ? 'ok' : 'off'} />
      {#if kept}Probed {kept.at.slice(0, 16).replace('T', ' ')}{:else}Not probed yet{/if}
      <a href={tierHref(page, 'manage/probe')}>Probe</a>
      <a href={hrefOf('checks')}>Checks</a>
    </p>
    {#if presets}<p class="line soft">{presets} {presets === 1 ? 'preset' : 'presets'} of its knobs kept (<a href={tierHref(page, 'edit/voices')}>for it</a>).</p>{/if}
  {/if}
</Section>

<style>
  .line {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    margin: 0.3rem 0;
    flex-wrap: wrap;
  }
  .soft {
    color: var(--soft);
  }
</style>
