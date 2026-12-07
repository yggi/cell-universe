<script lang="ts">
  // A page's relations at its foot (decision 034), as SilverBullet shows linked mentions: every edge both ways, a group
  // per key and way, each page a pill, heard from where it is listed. Nothing here is particular to a kind: a device's snapshots, a
  // crate's members and a note's mentions are the same question.
  import { isSnapshot, type LibraryPage } from '../core';
  import ItemPill from './item/ItemPill.svelte';
  import { groupsOf } from './relations.svelte';

  let { page, skip = [] }: { page: LibraryPage; skip?: readonly string[] } = $props();
  // a snapshot is its device's history, shown there and not here (decision 087)
  const groups = $derived(
    groupsOf(page)
      .filter((g) => !skip.includes(`${g.dir}:${g.key}`))
      .map((g) => (page.kind === 'device' ? { ...g, pages: g.pages.filter((p) => !isSnapshot(p)) } : g))
      .filter((g) => g.pages.length),
  );
  const LIMIT = 12;
  let opened = $state<Record<string, boolean>>({});
</script>

{#if groups.length}
  <section class="related" aria-label="Related">
    <h2 class="label">Related</h2>
    <div class="groups">
      {#each groups as g (`${g.dir}:${g.key}`)}
        {@const id = `${g.dir}:${g.key}`}
        {@const list = opened[id] ? g.pages : g.pages.slice(0, LIMIT)}
        <div class="group">
          <h3><span class="dir" aria-hidden="true">{g.dir === 'out' ? '→' : '←'}</span>{g.label}<span class="num n">{g.pages.length}</span></h3>
          <ul>
            {#each list as p (p.name)}
              <li><ItemPill page={p} facts={1} tags={0} /></li>
            {/each}
          </ul>
          {#if g.pages.length > LIMIT && !opened[id]}<button class="ghost all" onclick={() => (opened = { ...opened, [id]: true })}>All {g.pages.length}</button>{/if}
        </div>
      {/each}
    </div>
  </section>
{/if}

<style>
  .related {
    margin-top: 2rem;
    border-top: 1px solid var(--line);
    padding-top: 0.9rem;
  }
  h2 {
    margin: 0 0 0.6rem;
  }
  .groups {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    gap: 0.6rem 1.5rem;
  }
  h3 {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0 0 0.3rem;
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--soft);
  }
  .dir {
    color: var(--faint);
    font-family: var(--mono);
  }
  .n {
    color: var(--faint);
    font-weight: 500;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 28px;
    font-size: 0.875rem;
    min-width: 0;
  }
  .all {
    min-height: 26px;
    font-size: 0.8rem;
    color: var(--accent);
    padding: 0;
  }
</style>
