<script lang="ts">
  // Where a page is put (decision 034): each crate and each bundle whose layout takes it, ticked when it is there; a new
  // crate with it.
  import { listFor, type BundlePage, type CratePage } from '../core';
  import type { SubjectOf } from './contrib/types';
  import { addToBundle, addToCrate, editableBundles, makeCrate, takeOutOfBundle, takeOutOfCrate } from './organize.svelte';
  import { session } from './session.svelte';

  let { subject }: { subject: SubjectOf<'page'> } = $props();
  const page = $derived(subject.page);
  const all = $derived(session.pages);
  const crates = $derived(all.filter((p): p is CratePage => p.kind === 'crate' && p.name !== page.name).sort((a, b) => a.title.localeCompare(b.title)));
  const bundles = $derived(
    editableBundles()
      .filter((b) => b.name !== page.name)
      .map((b) => ({ b, list: listFor(b, page)?.key }))
      .filter((x): x is { b: BundlePage; list: string } => x.list !== undefined),
  );
  let crateName = $state('');
</script>

<ul class="toggles">
  {#each crates as c (c.name)}
    {@const on = c.members.includes(page.name)}
    <li>
      <button class="toggle" aria-pressed={on} disabled={session.busy} onclick={() => (on ? takeOutOfCrate(c, [page.name]) : addToCrate(c, [page.name]))}>
        <span class="box">{on ? '■' : ''}</span><span class="t">{c.title}</span><span class="n num">crate · {c.members.length}</span>
      </button>
    </li>
  {/each}
  {#each bundles as { b, list } (b.name)}
    {@const on = Object.values(b.slots).some((l) => l.includes(page.name))}
    <li>
      <button class="toggle" aria-pressed={on} disabled={session.busy} onclick={() => (on ? takeOutOfBundle(b, [page.name]) : addToBundle(b, [page.name]))}>
        <span class="box">{on ? '■' : ''}</span><span class="t">{b.title}</span><span class="n">bundle · {list}</span>
      </button>
    </li>
  {/each}
</ul>
<form
  class="make"
  onsubmit={(e) => {
    e.preventDefault();
    if (crateName.trim()) makeCrate(crateName.trim(), [page.name]).then(() => (crateName = ''));
  }}
>
  <input placeholder="A new crate with it" bind:value={crateName} aria-label="A new crate's title" />
  <button disabled={session.busy || !crateName.trim()}>+</button>
</form>

<style>
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .toggle {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    border: 0;
    background: transparent;
    min-height: 30px;
    padding: 0 0.25rem;
    font-weight: 500;
    text-align: left;
  }
  .box {
    width: 14px;
    height: 14px;
    border: 1px solid var(--line-strong);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    line-height: 1;
    color: var(--accent);
    flex: none;
  }
  .toggle[aria-pressed='true'] .box {
    border-color: var(--accent);
  }
  .t {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .n {
    color: var(--faint);
    font-size: 0.72rem;
  }
  .make {
    display: flex;
    gap: 0.35rem;
    margin-top: 0.4rem;
  }
  .make input {
    flex: 1;
    min-width: 0;
    min-height: 30px;
  }
  .make button {
    min-height: 30px;
  }
  @media (pointer: coarse) {
    .toggle {
      min-height: 44px;
    }
  }
</style>
