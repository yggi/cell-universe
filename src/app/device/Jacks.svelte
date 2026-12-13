<script lang="ts">
  // A device's Edit › MIDI or Edit › Audio (decision 147): its jacks of that signal as its driver declares them, each with
  // the routes of the setup the app runs on that use it; those routes, to and from which device, by which jack and on
  // which channels (decision 127). MIDI's also holds the clock: who leads it in that setup and who follows; its controls
  // and its templates are MIDI's sections of their own (`MidiPage.svelte`). With no setup loaded it says so and offers to make one of what is
  // plugged in, or to run the app on one.
  import { driverOf, type DevicePage, type Route, type RouteChannels, type SetupPage } from '../../core';
  import { endOf } from '../host-page';
  import OutputPicker from '../OutputPicker.svelte';
  import HostInterfaces from './HostInterfaces.svelte';
  import OutputRouting from '../OutputRouting.svelte';
  import { hrefOf, pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import Dot from '../../ui/Dot.svelte';
  import Section from '../../ui/Section.svelte';
  import { jackOf, jacksFor, routesOf } from './tiers';

  let { page, signal }: { page: DevicePage; signal: 'midi' | 'audio' } = $props();
  const driver = $derived(driverOf(page.driver));
  const jacks = $derived(jacksFor(page, signal));
  const setup = $derived(setups.loadedPage());
  // the name a setup gives it: `computer` for this computer's page, kept or not (decision 167)
  const end = $derived(endOf(page));
  const routes = $derived(setup ? routesOf(setup, end, signal) : []);
  const used = (jack: string) => routes.filter((r) => jackOf(r.from === end ? r.out : r.in) === jack).length;
  const ways = (id: string) => [
    ...new Set(
      jacks.find((j) => j.id === id)!.modes.flatMap((m) => m.streams.filter((s) => s.signal === signal || (signal === 'midi' && s.signal === 'clock')).map((s) => s.direction)),
    ),
  ];
  const titleOf = (name: string) => session.library?.pages.get(name)?.title ?? name;
  /** A route's end on this device and its other end, in words. */
  const ends = (r: Route) => {
    const out = r.from === end;
    const mine = jackOf(out ? r.out : r.in);
    const theirs = jackOf(out ? r.in : r.out);
    const other = out ? r.to : r.from;
    const there = session.library?.pages.get(other);
    const otherJack = (there?.kind === 'device' ? driverOf((there as DevicePage).driver)?.jacks?.find((j) => j.id === theirs)?.label : undefined) ?? theirs;
    return { out, mine: jacks.find((j) => j.id === mine)?.label ?? mine ?? 'its port', other, otherJack };
  };
  /** A route's channels at each end, where it names them (decision 127): `1 2 → 5 6`. */
  const channels = (c: RouteChannels) => `${c.out?.join(' ') ?? 'all'} → ${c.in?.join(' ') ?? 'all'}`;
  const clock = $derived(setup?.clock);
  let busy = $state(false);
  /** A setup made of what is plugged in, saved and the app run on it (as Learn makes one, decision 129). */
  async function make() {
    busy = true;
    try {
      const name = await setups.save('What is plugged in', setups.current());
      const made = name ? session.library?.pages.get(name) : undefined;
      if (made?.kind === 'setup') setups.runOn(made as SetupPage);
    } finally {
      busy = false;
    }
  }
</script>

<div class="jacks-page">
  {#if signal === 'audio' && driver?.output}
    <!-- its output, chosen here (decisions 150 and 167): what the audio tab chooses, and who chooses it -->
    <Section title="Its output" level={3}>
      <OutputPicker />
      <OutputRouting />
    </Section>
  {/if}
  <!-- the interfaces and ports no other driver claims, its own (decision 167) -->
  {#if signal === 'audio' && driver?.unclaimed?.audio}<HostInterfaces />{/if}
  <Section title={signal === 'midi' ? 'Its MIDI jacks' : 'Its audio jacks'} level={3}>
    {#if jacks.length}
      <div class="jacks">
        {#each jacks as j (j.id)}
          {@const n = used(j.id)}
          <span class="jack" class:used={n > 0} title="{j.connector} · seen: {j.seen}">
            <b>{j.label}</b><span class="soft">{ways(j.id).join(' · ')}</span>{#if n}<span class="count num">{n}</span>{/if}
          </span>
        {/each}
      </div>
    {:else}
      <p class="soft">
        {driver?.name ?? 'Its driver'} declares no jacks: {signal === 'midi'
          ? `it is spoken to on its port${page.port ? `, ${page.port}` : ''}`
          : 'where its sound goes is not known'}.
      </p>
    {/if}
  </Section>

  {#if setup}
    <Section title="Routes in {setup.title}" count={routes.length} level={3}>
      {#each routes as r, i (i)}
        {@const e = ends(r)}
        {@const there = session.library?.pages.get(e.other)}
        <p class="line">
          <b>{e.mine}</b>
          <span class="soft">{e.out ? '→' : '←'}</span>
          {#if there}<a href={pageHref(there)}>{there.title}</a>{:else}<span>{titleOf(e.other)}</span>{/if}
          {#if e.otherJack}<span class="soft">· {e.otherJack}</span>{/if}
          {#if r.signal === 'clock'}<span class="tag">sync</span>{/if}
          {#if r.channels}<span class="soft num">{channels(r.channels)}</span>{/if}
        </p>
      {:else}
        <p class="soft">No {signal === 'midi' ? 'MIDI' : 'audio'} route of it in {setup.title}. <a href={pageHref(setup)}>Route it there</a></p>
      {/each}
    </Section>
  {:else}
    <div class="none">
      <p><Dot tone="look" /> No setup loaded: the app runs on what is plugged in, so {signal === 'midi' ? 'what it sends and takes' : 'where its sound goes'} is not known.</p>
      <p class="acts">
        <button type="button" class="primary" disabled={busy} onclick={make}>Make a setup of what is plugged in</button>
        <a href={hrefOf('setups')}>Run the app on a setup…</a>
      </p>
    </div>
  {/if}

  {#if signal === 'midi'}
    {#if setup && clock && (clock.leader === end || clock.followers.includes(end))}
      <Section title="Clock" level={3}>
        <p class="line">
          <Dot tone="ok" />
          {#if clock.leader === end}It leads the clock in {setup.title}{:else}It follows {titleOf(clock.leader)}’s clock{/if}{#if clock.tempo}, {clock.tempo} BPM{/if}.
        </p>
      </Section>
    {/if}
  {/if}
</div>

<style>
  .jacks-page {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    overflow: auto;
    min-height: 0;
  }
  .jacks {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .jack {
    display: inline-flex;
    gap: 0.4rem;
    align-items: center;
    border: 1px solid var(--line);
    border-radius: 4px;
    padding: 0.25rem 0.5rem;
    font-size: 0.8rem;
  }
  .jack.used {
    border-color: var(--line-strong);
  }
  .count {
    font-size: 0.7rem;
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 0 0.35rem;
  }
  .line {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    margin: 0.3rem 0;
    flex-wrap: wrap;
  }
  .tag {
    font: 0.68rem var(--mono);
    border: 1px solid var(--line);
    border-radius: 3px;
    padding: 0 0.3rem;
  }
  .none {
    border: 1px dashed var(--line-strong);
    border-radius: 6px;
    padding: 0.8rem 1rem;
  }
  .none p {
    margin: 0.2rem 0;
    display: flex;
    gap: 0.6rem;
    align-items: center;
  }
  .soft {
    color: var(--soft);
  }
</style>
