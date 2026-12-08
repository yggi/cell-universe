<script lang="ts">
  // The folders in a folder (decision 108): each a link to its own page, with how many pages it holds and of what kinds,
  // its recordings in miniature on the atlas (decision 103).
  import type { SubjectOf } from '../contrib/types';
  import AtlasMini from '../../ui/AtlasMini.svelte';
  import Icon from '../Icon.svelte';
  import KindTag from '../KindTag.svelte';
  import { pointsOf } from '../atlas.svelte';
  import { under } from '../folders.svelte';
  import { hrefOf } from '../route.svelte';

  let { subject }: { subject: SubjectOf<'folder'> } = $props();
  const folder = $derived(subject.folder);
  const recordingsIn = (path: string) => folder.below.filter((p) => p.kind === 'recording' && under(path, p.name));
</script>

<nav class="folders" aria-label="Folders in it">
  {#each folder.folders as f (f.path)}
    {@const points = f.kinds.includes('recording') ? pointsOf(recordingsIn(f.path)).points : []}
    <a class="folder" href={hrefOf('folders', f.path)}>
      <span class="icon">
        {#if points.length}<AtlasMini {points} size={28} />{:else}<Icon name="folder" size="1.1em" />{/if}
      </span>
      <span class="name">{f.name}/</span>
      <span class="facts">
        {#each f.kinds as k (k)}<KindTag kind={k} />{/each}<span class="num">{f.count}</span>
      </span>
    </a>
  {/each}
</nav>

<style>
  .folders {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
    gap: 0.5rem;
    margin: 0.75rem 0;
  }
  .folder {
    display: grid;
    grid-template-columns: 2rem 1fr;
    grid-template-rows: auto auto;
    column-gap: 0.6rem;
    align-items: center;
    padding: 0.5rem 0.7rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--text);
    text-decoration: none;
  }
  .folder:hover {
    border-color: var(--line-strong);
  }
  .icon {
    grid-row: span 2;
    display: grid;
    place-items: center;
    color: var(--faint);
  }
  .name {
    font-family: var(--mono);
    font-size: var(--fs-sm);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .facts {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    font-size: var(--fs-xs);
    color: var(--soft);
  }
</style>
