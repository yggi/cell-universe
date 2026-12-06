<script lang="ts">
  import { hrefOf } from './route.svelte';
  import Icon from './Icon.svelte';
  // A page's tags edited where they show (decision 023): each a chip that opens the tag's view, ✕ to take it off; typed in
  // the field and Enter (or a comma) to add one, the library's tags offered as you type; Backspace in an empty field
  // takes the last one off.
  import { normalTag, tagCounts, type LibraryPage } from '../core';
  import { retag } from './pages.svelte';
  import { session } from './session.svelte';

  let { page }: { page: LibraryPage } = $props();
  let typed = $state('');
  const known = $derived(tagCounts(session.library?.pages.values() ?? []).filter(([t]) => !page.tags.includes(t)));
  const id = `tags-${Math.random().toString(36).slice(2, 8)}`;

  const set = (tags: readonly string[]) => retag(page, tags);
  function add(): void {
    const t = normalTag(typed);
    typed = '';
    if (t && !page.tags.includes(t)) void set([...page.tags, t]);
  }
  function keys(e: KeyboardEvent): void {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add();
    } else if (e.key === 'Backspace' && !typed && page.tags.length) {
      e.preventDefault();
      void set(page.tags.slice(0, -1));
    }
  }
</script>

<div class="tags" role="group" aria-label="Tags">
  {#each page.tags as t (t)}
    <span class="chip">
      <a href={hrefOf('tags', t)} title="Every page tagged {t}">{t}</a>
      <button class="x" aria-label="Take off {t}" disabled={session.busy} onclick={() => set(page.tags.filter((x) => x !== t))}><Icon name="close" /></button>
    </span>
  {/each}
  <input
    bind:value={typed}
    onkeydown={keys}
    onblur={() => typed.trim() && add()}
    list={id}
    placeholder={page.tags.length ? '+ tag' : 'Add a tag…'}
    aria-label="Add a tag"
    disabled={session.busy}
  />
  <datalist {id}>
    {#each known.slice(0, 50) as [t, n] (t)}<option value={t}>{n}</option>{/each}
  </datalist>
</div>

<style>
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    align-items: center;
    margin: 0.7rem 0 0;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    border: 1px solid var(--line-strong);
    border-radius: 2px;
    font-size: 0.75rem;
    background: var(--raise);
  }
  .chip a {
    color: var(--soft);
    text-decoration: none;
    padding: 0.1rem 0.15rem 0.1rem 0.45rem;
  }
  .chip a:hover {
    color: var(--accent);
  }
  .x {
    min-height: 0;
    min-width: 0;
    border: 0;
    background: none;
    padding: 0.1rem 0.35rem;
    font-size: 0.65rem;
    color: var(--faint);
  }
  .x:hover:not(:disabled) {
    color: var(--warn);
    background: none;
  }
  input {
    flex: 1 1 6rem;
    min-width: 6rem;
    min-height: 26px;
    font-size: 0.8rem;
    border-style: dashed;
  }
  @media (pointer: coarse) {
    .x {
      min-width: 32px;
      min-height: 32px;
    }
  }
</style>
