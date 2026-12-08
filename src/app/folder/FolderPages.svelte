<script lang="ts">
  // A folder's pages (decision 108): those kept in it, or with those below it; drawn on an atlas when they are mostly
  // recordings (decision 103), else as a table with the columns their kinds' providers declare; either one a tap away,
  // the choice and whether those below are shown kept in this browser for all folders.
  import type { SubjectOf } from '../contrib/types';
  import { columnsFor } from '../contrib';
  import AtlasLens from '../AtlasLens.svelte';
  import PageTable from '../PageTable.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import { mostlyRecordings } from '../folders.svelte';
  import { keepText, keptText } from '../kept';

  let { subject }: { subject: SubjectOf<'folder'> } = $props();
  const folder = $derived(subject.folder);
  // a folder that keeps nothing itself, only folders, shows what is below it
  let deep = $state(keptText('folder.deep') === 'yes');
  const setDeep = (d: boolean) => ((deep = d), keepText('folder.deep', d ? 'yes' : 'no'));
  const pages = $derived(deep || !folder.pages.length ? folder.below : folder.pages);
  const kinds = $derived([...new Set(pages.map((p) => p.kind))]);
  const recordings = $derived(pages.filter((p) => p.kind === 'recording'));
  const atlasable = $derived(recordings.length > 0);
  let picked = $state<'atlas' | 'table' | undefined>(keptText('lens.folder') as 'atlas' | 'table' | undefined);
  const lens = $derived(!atlasable ? 'table' : (picked ?? (mostlyRecordings(pages) ? 'atlas' : 'table')));
  const setLens = (l: 'atlas' | 'table') => ((picked = l), keepText('lens.folder', l));
</script>

{#if pages.length}
  <div class="bar soft">
    {#if atlasable}
      <Segmented
        label="Shown as"
        value={lens}
        onchange={setLens}
        options={[
          { value: 'atlas', label: 'Atlas' },
          { value: 'table', label: 'Table' },
        ]}
      />
    {/if}
    {#if folder.pages.length && folder.below.length > folder.pages.length}
      <label class="deep">
        <input type="checkbox" checked={deep} onchange={(e) => setDeep(e.currentTarget.checked)} /> and the <span class="num">{folder.below.length - folder.pages.length}</span> in its
        folders
      </label>
    {/if}
    {#if lens === 'atlas' && recordings.length < pages.length}<span><span class="num">{pages.length - recordings.length}</span> not recordings, in the table</span>{/if}
  </div>
  {#if lens === 'atlas'}
    <AtlasLens pages={recordings} label="{folder.path || 'The library'}/ by length and tone" keep="folder" />
  {:else}
    <PageTable {pages} columns={columnsFor(kinds)} />
  {/if}
{/if}

<style>
  .bar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-top: 0.5rem;
    font-size: var(--fs-xs);
  }
  .deep {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
</style>
