<script lang="ts">
  // A Circuit Tracks patch's readout (CIRCUIT-HACKS-RC, read): its category, genre and size, from its SysEx.
  import { categoryName, readPatchSysex } from '../../core';
  import Readout from '../blocks/Readout.svelte';
  import { opened } from '../opened.svelte';

  const patch = $derived(opened.file ? readPatchSysex(opened.file) : null);
</script>

{#if patch && !('problem' in patch)}
  <Readout
    facts={[
      ['Category', categoryName(patch.category) ?? String(patch.category)],
      ['Genre', String(patch.genre)],
      ['Size', `${patch.body.length} B`],
    ]}
  />
  <p class="soft">Sending a patch to the Circuit Tracks' working memory is next (cell-universe#5).</p>
{:else if patch}
  <p class="warn">{patch.problem}</p>
{/if}

<style>
  p {
    margin: 0;
  }
  .warn {
    color: var(--warn);
  }
</style>
