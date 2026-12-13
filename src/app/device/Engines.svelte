<script lang="ts">
  // A device's Manage › Engines (decisions 155 and 167): each engine its driver names, held as a capability (the device
  // renders it) or as an implementation (this computer's code renders it here); where it comes from; its voices, the
  // library's pages that are its voices and those that are no page; and what it brings to a library (#272), with
  // what the driver's other layers bring after.
  import { driverOf, engineHold, engineOf, isItem, type DevicePage, type EnginePackage, type ItemPage } from '../../core';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import Section from '../../ui/Section.svelte';
  import Brings from './Brings.svelte';

  let { page }: { page: DevicePage } = $props();
  const SHOWN = 8;
  const driver = $derived(driverOf(page.driver));
  const engines = $derived((driver?.engines ?? []).flatMap((id) => (engineOf(id) ? [engineOf(id)!] : [])));
  const voicesOf = (e: EnginePackage): readonly ItemPage[] =>
    e.voice ? session.pages.filter((p): p is ItemPage => isItem(p) && !!e.voice!(p)).sort((a, b) => a.title.localeCompare(b.title)) : [];
  /** What the driver's layers bring that no engine of it does: this computer's audition scores. */
  const others = $derived.by(() => {
    const byEngines = new Set(engines.flatMap((e) => (e.brings ?? []).map((b) => b.name)));
    return (driver?.brings ?? []).filter((b) => !byEngines.has(b.name));
  });
  const HOLD = { implementation: 'rendered here, by this computer’s code', capability: 'rendered by the device; its driver translates' } as const;
</script>

<div class="engines">
  {#each engines as e (e.id)}
    {@const hold = driver ? engineHold(driver, e.id) : undefined}
    {@const voices = voicesOf(e)}
    <Section title={e.label} count={voices.length + (e.builtin?.length ?? 0)} level={3}>
      <p class="line"><code class="soft">{e.id}</code><span>{hold ? HOLD[hold] : ''}</span><span class="soft">{e.via}</span></p>
      {#if voices.length || e.builtin?.length}
        <p class="line voices">
          {#each e.builtin ?? [] as b (b.id)}<span class="chip">{b.label}</span>{/each}
          {#each voices.slice(0, SHOWN) as v (v.name)}<a class="chip" href={pageHref(v)}>{v.title}</a>{/each}
          {#if voices.length > SHOWN}<span class="soft">and {voices.length - SHOWN} more</span>{/if}
        </p>
      {:else if hold === 'implementation'}
        <p class="soft">None of its voices is in the library yet{e.brings?.length ? ': add what it brings' : ''}.</p>
      {/if}
      {#if e.brings?.length}<Brings title={e.label} sub="engine" pages={e.brings} />{/if}
    </Section>
  {:else}
    <p class="soft">Its driver names no engine.</p>
  {/each}
  {#if others.length}
    <Section title="Its other layers" level={3}>
      <Brings title={driver?.name ?? page.title} sub="driver" pages={others} />
    </Section>
  {/if}
</div>

<style>
  .engines {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    overflow: auto;
    min-height: 0;
  }
  .line {
    display: flex;
    gap: 0.6rem;
    align-items: baseline;
    flex-wrap: wrap;
    margin: 0.3rem 0;
  }
  .chip {
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 0.05rem 0.55rem;
    font-size: 0.85rem;
  }
  .soft {
    color: var(--soft);
  }
</style>
