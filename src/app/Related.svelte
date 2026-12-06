<script lang="ts">
  // A page's relations at its foot (decision 033), as SilverBullet shows linked mentions: every edge both ways, a group
  // per key and way, each page with its kind's code. Nothing here is particular to a kind: a device's snapshots, a
  // crate's members and a note's mentions are the same question.
  import type { LibraryPage } from '../core';
  import KindTag from './KindTag.svelte';
  import { groupsOf } from './relations.svelte';
  import { viewOf } from './route.svelte';

  let { page, skip = [] }: { page: LibraryPage; skip?: readonly string[] } = $props();
  const groups = $derived(groupsOf(page).filter((g) => !skip.includes(`${g.dir}:${g.key}`)));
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
              <li><KindTag page={p} /><a href="#/{viewOf(p.kind)}/{p.name}">{p.title}</a></li>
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
  li a {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .all {
    min-height: 26px;
    font-size: 0.8rem;
    color: var(--accent);
    padding: 0;
  }
</style>
