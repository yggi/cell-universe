<script lang="ts">
  // The EP-133's panel (cell-universe#3): its sounds by slot as last read, listed or pulled into the library as WAV
  // recordings, with the pull's progress and a stop. Reads only: nothing is written to the device (decision 004).
  import { isItem } from '../../core';
  import { devices } from '../devices.svelte';
  import { session } from '../session.svelte';
  import type { DriverViewProps } from './index';

  let { page, holding, compact }: DriverViewProps = $props();
  const items = $derived([...(session.library?.pages.values() ?? [])].filter(isItem));
  const found = $derived(devices.foundFor(page));
  const pull = $derived(devices.pull?.device === page.name ? devices.pull : null);
  const sounds = $derived(holding?.placements ?? []);
  const kept = $derived(sounds.filter((p) => p.item && items.some((i) => i.hash === p.item)).length);
  const pct = $derived(pull?.progress && pull.progress.total ? Math.round((100 * pull.progress.done) / pull.progress.total) : 0);
  const PHASE = { listing: 'Listing', naming: 'Naming', pulling: 'Pulling' } as const;
</script>

<div class="ep">
  <div class="meters">
    <div>
      <p class="label">Sounds</p>
      <p class="big num">{sounds.length || '—'}</p>
    </div>
    <div>
      <p class="label">In the library</p>
      <p class="big num">{sounds.length ? kept : '—'}</p>
    </div>
  </div>

  {#if pull}
    <div class="progress" aria-live="polite">
      <p class="label">{pull.progress ? PHASE[pull.progress.phase] : 'Starting'} <span class="num">{pull.progress ? `${pull.progress.done}/${pull.progress.total}` : ''}</span></p>
      <div class="track"><div class="fill" style:width="{pct}%"></div></div>
      {#if pull.progress?.current}<p class="soft small num">{pull.progress.current}</p>{/if}
      <button onclick={() => devices.cancelPull()}>■ Stop</button>
    </div>
  {:else if found}
    <div class="actions">
      <button class="primary" disabled={session.busy} onclick={() => devices.pullSamples(page, { download: true })}>⇣ Pull samples</button>
      <button disabled={session.busy} onclick={() => devices.pullSamples(page, { download: false })}>List only</button>
    </div>
    <p class="soft small">Pulls what the library lacks; a slot already kept is not read again. About a minute per 4 MB.</p>
  {/if}

  {#if sounds.length && !compact}
    <ol class="slots">
      {#each sounds as s (s.slot)}
        {@const item = s.item ? items.find((i) => i.hash === s.item) : undefined}
        <li class:kept={item}>
          <span class="n num">{s.slot}</span>
          {#if item}<a href="#/recordings/{item.name}">{s.name ?? item.title}</a>{:else}<span class="soft">{s.name ?? '—'}</span>{/if}
        </li>
      {/each}
    </ol>
  {/if}
</div>

<style>
  .ep {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
  }
  .meters {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1px;
    background: var(--line);
    border: 1px solid var(--line);
  }
  .meters div {
    background: var(--bg);
    padding: 0.7rem 0.9rem;
  }
  p {
    margin: 0;
  }
  .big {
    font-size: 1.6rem;
    font-weight: 700;
    margin-top: 0.35rem;
  }
  .actions {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
  .progress {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    align-items: flex-start;
  }
  .track {
    width: 100%;
    height: 6px;
    background: var(--raise);
    border: 1px solid var(--line);
  }
  .fill {
    height: 100%;
    background: var(--accent);
    transition: width 200ms linear;
  }
  .small {
    font-size: 0.8rem;
  }
  .slots {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
    gap: 1px;
    background: var(--line);
    border: 1px solid var(--line);
    max-height: 28rem;
    overflow-y: auto;
  }
  .slots li {
    background: var(--bg);
    display: flex;
    gap: 0.6rem;
    align-items: center;
    min-height: 32px;
    padding: 0 0.6rem;
    font-size: 0.82rem;
    min-width: 0;
  }
  .slots li.kept {
    background: var(--panel);
  }
  .slots a,
  .slots span:last-child {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .slots a {
    color: var(--text);
    text-decoration: none;
  }
  .slots a:hover {
    color: var(--accent);
  }
  .n {
    color: var(--faint);
    font-size: 0.72rem;
  }
</style>
