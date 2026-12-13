<script lang="ts">
  // A device's Manage › Library (decision 167), where its driver keeps the library (`Driver.library`): this computer's.
  // Where it lives here, its home in this browser and the folder or SilverBullet space mirroring it (decisions 015 and
  // 060, `Storage`), then the repositories it reads (decision 040), each its page, and where more are added.
  import type { LibraryPage } from '../../core';
  import { hrefOf, pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import Storage from '../Storage.svelte';
  import Section from '../../ui/Section.svelte';

  const repositories = $derived(session.pages.filter((p: LibraryPage) => p.kind === 'repository').sort((a, b) => a.title.localeCompare(b.title)));
</script>

<div class="library">
  <Section title="Where it is kept" level={3}>
    <Storage />
  </Section>
  <Section title="Repositories it reads" count={repositories.length} level={3}>
    {#if repositories.length}
      <ul class="rows" aria-label="Repositories it reads">
        {#each repositories as r (r.name)}<li><a href={pageHref(r)}>{r.title}</a></li>{/each}
      </ul>
    {:else}
      <p class="soft">None yet.</p>
    {/if}
    <p class="soft"><a href={hrefOf('repositories')}>Repositories</a>: add a folder, cells at a tag or a SilverBullet space.</p>
  </Section>
</div>

<style>
  .library {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    overflow: auto;
    min-height: 0;
  }
  .rows {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.3rem;
  }
  .soft {
    color: var(--soft);
  }
</style>
