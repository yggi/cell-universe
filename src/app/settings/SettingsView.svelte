<script lang="ts">
  // The Settings view (decision 050): every group the providers declare, in order; a group named in the address
  // (`#/settings/tuner`, a picture's own link) scrolled to. What the library's page sets aside is said at the top.
  import { SETTINGS_PAGE } from '../../core';
  import { declaredSettings, settingGroups } from '../contrib';
  import { route, hrefOf } from '../route.svelte';
  import { session } from '../session.svelte';
  import { settings } from '../settings.svelte';
  import ViewHead from '../ViewHead.svelte';
  import SettingRow from './SettingRow.svelte';

  const groups = $derived(settingGroups().map((g) => ({ ...g, settings: declaredSettings().filter((s) => s.group === g.id) })));
  const lib = $derived(settings.library);

  $effect(() => {
    const id = route.page;
    if (!id) return;
    queueMicrotask(() => document.getElementById(`settings-${id}`)?.scrollIntoView({ block: 'start' }));
  });
</script>

<ViewHead
  title="Settings"
  about="Taste is kept with the library, in its {SETTINGS_PAGE}.md, so it travels with the mirror and SilverBullet reads it; what belongs to this machine stays in this browser."
/>

{#if !session.library}<p class="soft">Open a library to change what is kept in it; this browser’s settings are below.</p>{/if}
{#if session.library}
  <p class="soft">
    {#if settings.page}
      <a href={hrefOf('data', SETTINGS_PAGE)}>{SETTINGS_PAGE}.md</a> sets {Object.keys(lib.values).filter((k) => !settings.isDefault(k)).length} of {Object.keys(lib.values)
        .length}; the rest are at their defaults.
      {#if lib.unknown.length}It also keeps {lib.unknown.join(', ')}, which this app doesn’t read.{/if}
    {:else}
      Everything is at its default; the library’s {SETTINGS_PAGE}.md is written on the first change.
    {/if}
  </p>
  {#each lib.problems as p (p.key)}<p class="warn">{SETTINGS_PAGE}.md: {p.message}.</p>{/each}
{/if}

{#each groups as g (g.id)}
  <section id="settings-{g.id}" class:here={route.page === g.id} aria-labelledby="settings-{g.id}-h">
    <h2 id="settings-{g.id}-h">{g.label}</h2>
    {#if g.hint}<p class="soft">{g.hint}</p>{/if}
    {#each g.settings as s (s.key)}<SettingRow setting={s} />{/each}
    {#if g.component}<g.component />{/if}
  </section>
{/each}

<style>
  section {
    max-width: 52rem;
    margin: 1.25rem 0;
    scroll-margin-top: 1rem;
  }
  section.here h2 {
    color: var(--accent);
  }
  h2 {
    margin: 0 0 0.25rem;
    font-size: 1.05em;
  }
  .soft {
    color: var(--soft);
    margin: 0.25rem 0 0.5rem;
  }
  .warn {
    color: var(--warn);
    margin: 0.25rem 0;
  }
</style>
