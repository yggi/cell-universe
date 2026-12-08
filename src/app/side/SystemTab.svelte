<script lang="ts">
  // The system tab (decision 076): the way to Settings, by its groups, and the theme; what the app is doing now (its
  // tasks, a device read or pulled, a render, the agent's link), what went wrong, what it said, the library's changes
  // with their Undo, how it is doing (long tasks, how long its tasks took, memory and storage) and what build it is.
  import NoticeList from '../../ui/NoticeList.svelte';
  import Spinner from '../../ui/Spinner.svelte';
  import Dot from '../../ui/Dot.svelte';
  import { FORMAT, RENDITION, SEED_VERSION } from '../../core';
  import { agent } from '../agent.svelte';
  import { BUILD, commitHref } from '../build';
  import { settingGroups } from '../contrib';
  import { hrefOf, route } from '../route.svelte';
  import { sidebar } from '../sidebar.svelte';
  import { theme } from '../theme.svelte';
  import { notify } from '../notify.svelte';
  import ChangeList from '../ChangeList.svelte';
  import { devices } from '../devices.svelte';
  import { notices } from '../notify.svelte';
  import { perf } from '../perf.svelte';
  import { playback } from '../playback.svelte';
  import { session } from '../session.svelte';
  import Section from './Section.svelte';
  import { update } from '../update.svelte';

  const titleOf = (name: string) => session.library?.pages.get(name)?.title ?? name;
  const mb = (n?: number) => (n === undefined ? '?' : n < 1e9 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e9).toFixed(2)} GB`);
  const PHASE = { listing: 'Listing', naming: 'Naming', pulling: 'Pulling' } as const;
  const AGENT: Record<string, string> = {
    waiting: 'Waiting for the agent’s bridge',
    linked: 'Linked to an agent',
    refused: 'The agent’s link was refused',
    replaced: 'Another tab took the agent’s link',
  };
  const working = $derived(session.tasks.length > 0 || !!devices.reading || !!devices.pull || !!playback.preparing || agent.state !== 'off');
  const problems = $derived([...session.shownProblems, ...(devices.error ? [devices.error] : [])]);
  let heap = $state<number | undefined>(perf.heap());
  $effect(() => {
    const t = setInterval(() => (heap = perf.heap()), 2000);
    return () => clearInterval(t);
  });
  const clock = (d: Date) => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const took = (ms: number) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

  const groups = settingGroups();
  // a link followed from the drawer shows its view; the pane beside the view stays
  const leave = () => (sidebar.drawer = false);
  const when = (iso?: string) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '?');
  const short = BUILD.commit?.slice(0, 7);
  const siblings = Object.entries(BUILD.siblings);
  /** The build in one line, for a bug report. */
  const line = [
    `cell-universe ${BUILD.version}`,
    BUILD.mode === 'production' ? '' : BUILD.mode,
    short ? `${short}${BUILD.dirty ? '+changes' : ''}${BUILD.branch ? ` (${BUILD.branch})` : ''}` : 'no commit',
    `built ${BUILD.built}`,
    `${FORMAT}, seed ${SEED_VERSION}, rendition ${RENDITION}`,
    ...siblings.map(([n, t]) => `${n} ${t}`),
  ]
    .filter(Boolean)
    .join(' · ');
  async function copy() {
    try {
      await navigator.clipboard.writeText(line);
      notify('The build is copied.');
    } catch {
      notify('This browser refused the clipboard.', 'warn');
    }
  }
</script>

<Section title="Settings">
  {#snippet actions()}<button
      onclick={() => {
        leave();
        route.go('settings');
      }}
    >
      Open
    </button>{/snippet}
  <ul class="links" aria-label="Settings by group">
    {#each groups as g (g.id)}<li><a href={hrefOf('settings', g.id)} onclick={leave}>{g.label}</a></li>{/each}
  </ul>
  <label class="theme"><input type="checkbox" checked={theme.mode === 'light'} onchange={() => theme.toggle()} /> Light theme</label>
</Section>

<Section title="Working">
  {#if working}
    <ul class="rows" aria-label="Working now">
      {#each session.tasks as t, i (i)}
        <li><Spinner label="Working" /><span class="grow">{t.progress || t.what}</span></li>
      {/each}
      {#if devices.reading}<li><Spinner label="Reading" /><span class="grow">Reading {titleOf(devices.reading)}</span></li>{/if}
      {#if devices.pull}
        <li>
          <Spinner label="Pulling" />
          <span class="grow">
            {titleOf(devices.pull.device)}: {devices.pull.progress
              ? `${PHASE[devices.pull.progress.phase]} ${devices.pull.progress.done} of ${devices.pull.progress.total}`
              : 'starting'}
          </span>
          <button class="ghost" onclick={() => devices.cancelPull()}>Stop</button>
        </li>
      {/if}
      {#if playback.preparing}<li><Spinner label="Rendering" /><span class="grow">Rendering to play</span></li>{/if}
      {#if agent.state !== 'off'}
        <li>
          <Dot tone={agent.state === 'linked' ? 'on' : agent.state === 'refused' || agent.state === 'replaced' ? 'warn' : 'off'} />
          <span class="grow">
            {AGENT[agent.state]}{agent.state === 'linked' ? `: ${agent.calls} call${agent.calls === 1 ? '' : 's'}${agent.last ? `, the last ${agent.last}` : ''}` : ''}
          </span>
        </li>
      {/if}
    </ul>
  {:else}
    <p class="soft small">Nothing running.</p>
  {/if}
</Section>

{#if problems.length}
  <Section title="Problems">
    {#snippet actions()}{#if session.shownProblems.length}<button onclick={() => session.dismissProblems()}>Dismiss</button>{/if}{/snippet}
    <ul class="rows" aria-label="Problems">
      {#each problems.slice(0, 30) as p, i (i)}<li class="warn"><span class="problem">{p}</span></li>{/each}
      {#if problems.length > 30}<li class="soft">and {problems.length - 30} more</li>{/if}
    </ul>
  </Section>
{/if}

<Section title="Notifications">
  {#snippet actions()}<button onclick={() => notices.clear()} disabled={!notices.history.length}>Clear</button>{/snippet}
  <NoticeList {notices} />
</Section>

<Section title="Changes">
  <ChangeList />
</Section>

<Section title="Performance">
  {#snippet actions()}{#if perf.longCount}<button onclick={() => perf.forget()}>Forget</button>{/if}{/snippet}
  <dl>
    <dt>Long tasks</dt>
    <dd class="num">
      {#if !perf.watching}not reported by this browser{:else if perf.longCount}{perf.longCount}, the longest {perf.longest} ms{:else}none over 50 ms{/if}
    </dd>
    {#if session.library}<dt>Library</dt>
      <dd class="num">{session.library.pages.size} pages</dd>{/if}
    {#if session.storage}<dt>Storage</dt>
      <dd class="num">{mb(session.storage.used)} of {mb(session.storage.quota)}{session.storage.persisted ? ', kept' : ''}</dd>{/if}
    {#if heap !== undefined}<dt>Memory</dt>
      <dd class="num">{mb(heap)} of script</dd>{/if}
  </dl>
  {#if perf.tasks.length}
    <h3 class="label">Tasks, the newest first</h3>
    <ul class="rows" aria-label="Tasks timed">
      {#each perf.tasks.slice(0, 10) as t, i (i)}
        <li class:warn={!t.ok}><span class="grow" title={clock(t.at)}>{t.what.replace(/…$/, '')}</span><span class="num tagline">{took(t.ms)}</span></li>
      {/each}
    </ul>
  {/if}
</Section>

<Section title="Build">
  {#snippet actions()}<button onclick={copy}>Copy</button>
    <button onclick={() => update.reload()} title="Load the app again, the newest version if there is one; the library stays">Reload</button>{/snippet}
  {#if update.newer}<p class="small"><span class="accent">A new version is ready.</span> Reload to take it, or it is taken when nothing is going on.</p>{/if}
  <dl aria-label="This build">
    <dt>Version</dt>
    <dd class="num">{BUILD.version}{BUILD.mode === 'production' ? '' : `, ${BUILD.mode === 'development' ? 'dev server' : BUILD.mode}`}</dd>
    <dt>Commit</dt>
    <dd class="num">
      {#if BUILD.commit}<a href={commitHref(BUILD.commit)} target="_blank" rel="noreferrer">{short}</a>{BUILD.dirty ? ' with changes' : ''}{BUILD.branch
          ? ` on ${BUILD.branch}`
          : ''}{:else}not known{/if}
    </dd>
    {#if BUILD.committed}<dt>Committed</dt>
      <dd class="num">{when(BUILD.committed)}</dd>{/if}
    <dt>{BUILD.mode === 'development' ? 'Served since' : 'Built'}</dt>
    <dd class="num">{when(BUILD.built)}</dd>
    <dt>Writes</dt>
    <dd class="num">{FORMAT}, seed {SEED_VERSION}, rendition {RENDITION}</dd>
    {#each siblings as [name, tag] (name)}<dt>{name}</dt>
      <dd class="num">{tag}</dd>{/each}
  </dl>
</Section>

<style>
  .accent {
    color: var(--look);
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.9rem;
    list-style: none;
    margin: 0 0 0.6rem;
    padding: 0;
    font-size: 0.85rem;
  }
  .theme {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.85rem;
  }
  .problem {
    overflow-wrap: anywhere;
    font-size: 0.8rem;
  }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 0.3rem 0.8rem;
    margin: 0 0 0.6rem;
    font-size: 0.82rem;
  }
  dt {
    color: var(--soft);
  }
  dd {
    margin: 0;
  }
  h3 {
    margin: 0.6rem 0 0.3rem;
  }
</style>
