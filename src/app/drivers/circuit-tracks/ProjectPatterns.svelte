<script lang="ts">
  // A Circuit Tracks project's patterns and scenes (`src/core/circuit/project.ts`, `project-edit.ts`) as the device lays
  // them out: one chosen and saved as a score of its own, every pattern at once, or the song its scenes play in a row.
  import { type ItemPage } from '../../../core';
  import { fileOf } from '../../page-file';
  import { session } from '../../session.svelte';
  import ProjectGrid from './ProjectGrid.svelte';
  import { hasSong, saveParts } from './project-parts';

  let { page }: { page: ItemPage } = $props();

  let read = $state.raw<Uint8Array | string | null>(null);
  $effect(() => {
    const p = page;
    read = null;
    fileOf(p).then(
      (bytes) => (read = bytes),
      (e: unknown) => (read = e instanceof Error ? e.message : String(e)),
    );
  });
  const from = $derived({ page: page.name, title: page.title });
</script>

<section class="patterns" aria-label="Patterns">
  <p class="soft">A Circuit Tracks project: it plays on the device with its pack’s samples and patches, by slot.</p>
  {#if !read}
    <p class="soft">Reading its patterns…</p>
  {:else if typeof read === 'string'}
    <p class="soft">Its patterns can’t be read: {read}</p>
  {:else}
    {@const ncs = read}
    <div class="head">
      <h3>Patterns and scenes</h3>
      <button type="button" class="small" disabled={session.busy} onclick={() => saveParts(ncs, 'patterns', from)}>Save all patterns as scores</button>
      {#if hasSong(ncs)}<button type="button" class="small" disabled={session.busy} onclick={() => saveParts(ncs, 'song', from)}>Save the song as a score</button>{/if}
    </div>
    <ProjectGrid {ncs}>
      {#snippet act(part)}
        <button type="button" disabled={session.busy} onclick={() => saveParts(ncs, [part], from)}>Save as score</button>
      {/snippet}
    </ProjectGrid>
  {/if}
</section>

<style>
  .patterns {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.4rem 0.8rem;
  }
  h3 {
    margin: 0 auto 0 0;
    font-size: 1rem;
  }
  p {
    margin: 0;
  }
</style>
