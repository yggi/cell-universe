<script lang="ts">
  import { hrefOf } from '../route.svelte';
  // A sampler's slots as last read (decision 047, cell-universe#3), for any driver whose read pulls its samples: how many,
  // how many the library keeps, a pull's progress, and each slot with its name, a link to its recording and its outline when kept, and,
  // with the device plugged in, pulled alone or played on the device's own speaker. Reads only: nothing is written to the
  // device (decision 004).
  import { driverOf, isItem, type DevicePage } from '../../core';
  import Icon from '../Icon.svelte';
  import Waveicon from '../Waveicon.svelte';
  import { devices } from '../devices.svelte';
  import { notify } from '../notify.svelte';
  import { session } from '../session.svelte';

  let { page, compact = false }: { page: DevicePage; compact?: boolean } = $props();
  const store = $derived(driverOf(page.driver)?.samples);
  const holding = $derived(devices.holdingOf(page));
  const items = $derived(session.pages.filter(isItem));
  const found = $derived(devices.foundFor(page));
  const pull = $derived(devices.pull?.device === page.name ? devices.pull : null);
  const sounds = $derived(holding?.placements ?? []);
  const kept = $derived(sounds.filter((p) => p.item && items.some((i) => i.hash === p.item)).length);
  const pct = $derived(pull?.progress && pull.progress.total ? Math.round((100 * pull.progress.done) / pull.progress.total) : 0);
  const sounding = $derived(devices.sounding[page.name]);
  const busy = $derived(!!devices.pull || !!devices.reading);
  const PHASE = { listing: 'Listing', naming: 'Naming', pulling: 'Pulling' } as const;

  async function play(slot: string): Promise<void> {
    if (sounding === slot) return void devices.silence(page);
    const problem = await devices.audition(page, slot);
    if (problem) notify(problem, 'warn');
  }
</script>

<div class="samples">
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
    </div>
  {:else if found && !compact}
    <p class="soft small">
      Pull samples takes what the library lacks; a slot already kept is not read again. About a minute per 4 MB.
      {#if store?.audition}A slot’s ▶ plays it on the device’s own speaker.{/if}
    </p>
  {/if}

  {#if sounds.length && !compact}
    <ol class="slots">
      {#each sounds as s (s.slot)}
        {@const item = s.item ? items.find((i) => i.hash === s.item) : undefined}
        <li class:kept={item} class:sounding={sounding === s.slot}>
          <span class="n num">{s.slot}</span>
          {#if item}<a href={hrefOf('recordings', item.name)}><Waveicon page={item} />{s.name ?? item.title}</a>{:else}<span class="soft name">{s.name ?? '—'}</span>{/if}
          {#if found}
            <span class="acts">
              {#if store?.audition}
                <button
                  type="button"
                  class="ghost"
                  aria-label="{sounding === s.slot ? 'Stop' : 'Play'} {s.slot} on {page.title}"
                  title="{sounding === s.slot ? 'Stop' : 'Play'} on {page.title}"
                  disabled={busy}
                  onclick={() => play(s.slot)}
                >
                  <Icon name={sounding === s.slot ? 'stop' : 'play'} size="0.85em" />
                </button>
              {/if}
              {#if !item}
                <button
                  type="button"
                  class="ghost"
                  aria-label="Pull {s.slot}"
                  title="Pull {s.slot} alone"
                  disabled={busy}
                  onclick={() => devices.pullSamples(page, { download: true, only: [s.slot] })}
                >
                  <Icon name="import" size="0.85em" />
                </button>
              {/if}
            </span>
          {/if}
        </li>
      {/each}
    </ol>
  {/if}
</div>

<style>
  .samples {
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
    grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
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
    padding: 0 0.3rem 0 0.6rem;
    font-size: 0.82rem;
    min-width: 0;
  }
  .slots li.kept {
    background: var(--panel);
  }
  .slots li.sounding {
    box-shadow: inset 2px 0 0 var(--accent);
  }
  .slots a,
  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .slots a {
    display: flex;
    align-items: center;
    gap: 0.4rem;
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
  .acts {
    display: inline-flex;
    margin-left: auto;
  }
  .acts button {
    min-height: 28px;
    padding: 0 0.4rem;
  }
</style>
