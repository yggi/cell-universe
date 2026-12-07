<script lang="ts">
  // Tags edited where they show (cell-universe decision 023): each a chip, a link where `href` gives one, ✕ to take it
  // off; typed in the field and Enter (or a comma) to add one, the known tags offered as you type; Backspace in an
  // empty field takes the last one off. What a tag becomes when typed is the app's (`normalize`); '' is no tag.
  import Glyph from './Glyph.svelte';

  let {
    tags,
    known = [],
    onchange,
    href,
    normalize = (t: string) => t.trim(),
    disabled = false,
    label = 'Tags',
    add = 'Add a tag',
    placeholder = (n: number) => (n ? '+ tag' : 'Add a tag…'),
    takeOff = (t: string) => `Take off ${t}`,
    every = (t: string) => `Every one tagged ${t}`,
  }: {
    tags: readonly string[];
    /** Tags offered as you type, with how many carry each, the most first. */
    known?: readonly (readonly [string, number])[];
    onchange: (tags: readonly string[]) => void;
    href?: (tag: string) => string;
    normalize?: (typed: string) => string;
    disabled?: boolean;
    label?: string;
    add?: string;
    placeholder?: (count: number) => string;
    takeOff?: (tag: string) => string;
    every?: (tag: string) => string;
  } = $props();
  let typed = $state('');
  const offered = $derived(known.filter(([t]) => !tags.includes(t)).slice(0, 50));
  const id = `tags-${Math.random().toString(36).slice(2, 8)}`;

  function put(): void {
    const t = normalize(typed);
    typed = '';
    if (t && !tags.includes(t)) onchange([...tags, t]);
  }
  function keys(e: KeyboardEvent): void {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      put();
    } else if (e.key === 'Backspace' && !typed && tags.length) {
      e.preventDefault();
      onchange(tags.slice(0, -1));
    }
  }
</script>

<div class="tags" role="group" aria-label={label}>
  {#each tags as t, i (i)}
    <span class="chip">
      {#if href}<a href={href(t)} title={every(t)}>{t}</a>{:else}<span class="t">{t}</span>{/if}
      <button class="x" aria-label={takeOff(t)} {disabled} onclick={() => onchange(tags.filter((x) => x !== t))}><Glyph shape="close" /></button>
    </span>
  {/each}
  <input bind:value={typed} onkeydown={keys} onblur={() => typed.trim() && put()} list={id} placeholder={placeholder(tags.length)} aria-label={add} {disabled} />
  <datalist {id}>
    {#each offered as [t, n] (t)}<option value={t}>{n}</option>{/each}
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
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: 2px;
    font-size: 0.75rem;
    background: var(--cell-ui-raise);
  }
  .chip a,
  .chip .t {
    color: var(--cell-ui-soft);
    text-decoration: none;
    padding: 0.1rem 0.15rem 0.1rem 0.45rem;
  }
  .chip a:hover {
    color: var(--cell-ui-accent);
  }
  .x {
    min-height: 0;
    min-width: 0;
    border: 0;
    background: none;
    padding: 0.1rem 0.35rem;
    font-size: 0.65rem;
    color: var(--cell-ui-faint);
  }
  .x:hover:not(:disabled) {
    color: var(--cell-ui-danger);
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
