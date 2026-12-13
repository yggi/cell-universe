<script lang="ts">
  // A sequencer's Use › Sequence (decision 163): what plays on it of its own, under its own clock. Its clock first: the
  // run started, stopped and continued while this computer leads it, else who leads it (`Run.svelte`, decision 147).
  // Then its sequences as its driver says it holds them, unit within unit (a Circuit Tracks' project, scene and pattern):
  // the pages that keep its largest, each opened for what it holds (a project's patterns kept as scores). Then what of
  // it isn't read yet, its arpeggiators among them, said rather than guessed (decision 004).
  import { driverOf, type DevicePage } from '../../core';
  import Section from '../../ui/Section.svelte';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import Run from './Run.svelte';

  let { page }: { page: DevicePage } = $props();
  const sequencer = $derived(driverOf(page.driver)?.sequencer);
  const kept = $derived(sequencer ? session.pages.filter((p) => 'format' in p && p.format === sequencer.format).sort((a, b) => a.title.localeCompare(b.title)) : []);
  const largest = $derived(sequencer?.units[0]?.toLowerCase() ?? 'sequence');
</script>

<div class="sequence">
  <Section title="Its clock" level={3}>
    <Run {page} />
  </Section>
  {#if sequencer}
    <Section title="Its sequences" level={3} count={kept.length}>
      <p class="units" title="What it holds, unit within unit">
        {#each sequencer.units as u, i (u)}{#if i}<span class="soft"> › </span>{/if}<span>{u}</span>{/each}
      </p>
      {#if kept.length}
        <ul class="kept">
          {#each kept as p (p.name)}
            <li><a href={pageHref(p)}>{p.title}</a> <span class="soft small">{p.name}</span></li>
          {/each}
        </ul>
        <p class="soft small">Each {largest} opened shows what it holds; its patterns are kept as scores there, to audition or perform.</p>
      {:else}
        <p class="soft">No {largest} of it in the library yet: they come {sequencer.comes}.</p>
      {/if}
      <p class="soft small">Read as {sequencer.seen}.</p>
    </Section>
    {#if sequencer.unread?.length}
      <Section title="Not read yet" level={3}>
        <ul class="unread">
          {#each sequencer.unread as u (u)}<li class="soft">{u}</li>{/each}
        </ul>
        <p class="soft small">Each waits for a source that documents its bytes (decision 004): said here, not guessed.</p>
      </Section>
    {/if}
  {/if}
</div>

<style>
  .sequence {
    display: flex;
    flex-direction: column;
    gap: 1.2rem;
    overflow: auto;
    min-height: 0;
  }
  .units {
    margin: 0;
    font-family: var(--mono);
    font-size: 0.85rem;
  }
  ul {
    margin: 0;
    padding-left: 1.1rem;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  p {
    margin: 0;
  }
  .soft {
    color: var(--soft);
  }
  .small {
    font-size: 0.8rem;
  }
</style>
