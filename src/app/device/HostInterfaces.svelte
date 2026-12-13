<script lang="ts">
  // This computer's own audio interfaces on its Edit › Audio (decision 167): every interface no driver of its own claims
  // (the built-in speaker and microphone, a Scarlett), the soundcard's (decision 046), its ports as a setup draws them
  // (decision 078). Each plugged in or not, which ways it goes, and its page where one is kept, as a route's end needs;
  // one not kept is offered a page here, no longer as a new device.
  import { devices } from '../devices.svelte';
  import Icon from '../Icon.svelte';
  import { pageHref } from '../route.svelte';
  import Dot from '../../ui/Dot.svelte';
  import Section from '../../ui/Section.svelte';
  import type { AudioFound, DevicePage } from '../../core';

  type Row = { readonly key: string; readonly title: string; readonly page?: DevicePage; readonly found?: AudioFound };
  const rows = $derived<readonly Row[]>([
    ...devices
      .interfacePages()
      .map((page) => ({ key: page.name, title: page.title, page, ...(devices.audioFor(page) ? { found: devices.audioFor(page)! } : {}) }))
      .sort((a, b) => Number(!!b.found) - Number(!!a.found) || a.title.localeCompare(b.title)),
    ...devices.unclaimedAudio().map((found) => ({ key: `found:${found.name}`, title: found.name, found })),
  ]);
  let adding = $state('');
  async function keep(found: AudioFound) {
    adding = found.name;
    try {
      await devices.add({ audio: found });
    } finally {
      adding = '';
    }
  }
</script>

<Section title="Its interfaces" count={rows.length} level={3}>
  {#snippet actions()}<button onclick={() => void devices.scanAudio()} title="List the audio interfaces again"><Icon name="sync" size="0.9em" /> Look again</button>{/snippet}
  {#if rows.length}
    <ul class="rows" aria-label="Its interfaces">
      {#each rows as r (r.key)}
        <li>
          <Dot tone={r.found ? 'on' : 'off'} />
          <span class="grow">
            {#if r.page}<a href={pageHref(r.page)}>{r.title}</a>{:else}{r.title}{/if}
          </span>
          <span class="soft small">{r.found ? [r.found.input && 'in', r.found.output && 'out'].filter(Boolean).join(' · ') : 'not here'}</span>
          {#if r.page}
            <span class="soft small">kept</span>
          {:else if r.found}
            <button onclick={() => keep(r.found!)} disabled={!!adding} title="Keep a page for it, so a setup's route can end on it">
              {adding === r.found.name ? 'Keeping…' : 'Keep a page'}
            </button>
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p class="soft">None listed yet.</p>
  {/if}
  <p class="soft small">Audio interfaces are named once an input has been allowed: open one in Record, and they are listed here.</p>
</Section>

<style>
  .rows {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.35rem;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .soft {
    color: var(--soft);
  }
  .small {
    font-size: 0.85rem;
  }
</style>
