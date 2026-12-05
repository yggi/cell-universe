<script lang="ts" module>
  /** A thing the palette can do: go somewhere or run something. */
  export interface Command {
    readonly id: string;
    readonly label: string;
    readonly group: string;
    readonly hint?: string;
    readonly words?: string;
    readonly run: () => void;
  }
</script>

<script lang="ts">
  // Everything one keystroke away (decision 023): Ctrl or ⌘ K opens it, words typed narrow it (each must appear), the
  // arrows move, Enter goes. With nothing typed: the pages opened last, the actions and the views.
  import { tagCounts } from '../core';
  import { codeOf } from './kinds';
  import { route, VIEWS, viewOf } from './route.svelte';
  import { session } from './session.svelte';

  let { actions, open = $bindable(false) }: { actions: readonly Command[]; open?: boolean } = $props();

  let dialog = $state<HTMLDialogElement>();
  let query = $state('');
  let at = $state(0);
  let list = $state<HTMLElement>();

  $effect(() => {
    if (open && dialog && !dialog.open) {
      query = '';
      at = 0;
      dialog.showModal();
    } else if (!open && dialog?.open) dialog.close();
  });

  const pages = $derived([...(session.library?.pages.values() ?? [])]);
  const page = (name: string): Command | null => {
    const p = session.library?.pages.get(name);
    return p
      ? {
          id: `page:${p.name}`,
          label: p.title,
          group: 'Pages',
          hint: `${codeOf(p)} · ${p.name}`,
          words: `${p.name} ${p.tags.join(' ')}`,
          run: () => route.go(viewOf(p.kind), p.name),
        }
      : null;
  };
  const views = $derived<Command[]>(VIEWS.map((v) => ({ id: `view:${v.id}`, label: v.label, group: 'Views', hint: v.group, run: () => route.go(v.id) })));
  const tags = $derived<Command[]>(
    tagCounts(pages).map(([t, n]) => ({ id: `tag:${t}`, label: `#${t}`, group: 'Tags', hint: `${n} page${n === 1 ? '' : 's'}`, run: () => route.go('tags', t) })),
  );
  const items = $derived.by(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) {
      const recent = route.recent.map(page).filter((c): c is Command => !!c);
      return [...recent.map((c) => ({ ...c, group: 'Recent' })), ...actions, ...views];
    }
    const hit = (c: Command) => {
      const hay = `${c.label} ${c.words ?? ''} ${c.hint ?? ''}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    };
    const starts = (c: Command) => (c.label.toLowerCase().startsWith(words[0]!) ? 0 : 1);
    const all = [...actions.filter(hit), ...views.filter(hit), ...tags.filter(hit).slice(0, 8)];
    const found = pages
      .map((p) => page(p.name)!)
      .filter(hit)
      .sort((a, b) => starts(a) - starts(b) || a.label.localeCompare(b.label, undefined, { numeric: true }))
      .slice(0, 40);
    return [...all, ...found];
  });
  $effect(() => {
    void query;
    at = 0;
  });
  $effect(() => {
    list?.querySelector(`[data-at="${at}"]`)?.scrollIntoView({ block: 'nearest' });
  });

  function go(c: Command | undefined): void {
    if (!c) return;
    open = false;
    c.run();
  }
  function keys(e: KeyboardEvent): void {
    if (e.key === 'ArrowDown') at = Math.min(items.length - 1, at + 1);
    else if (e.key === 'ArrowUp') at = Math.max(0, at - 1);
    else if (e.key === 'PageDown') at = Math.min(items.length - 1, at + 8);
    else if (e.key === 'PageUp') at = Math.max(0, at - 8);
    else if (e.key === 'Enter') go(items[at]);
    else return;
    e.preventDefault();
  }
</script>

<dialog bind:this={dialog} class="palette" aria-label="Go to or do" onclose={() => (open = false)} onclick={(e) => e.target === dialog && (open = false)}>
  <!-- svelte-ignore a11y_autofocus -->
  <input
    type="search"
    placeholder="Go to a page, a view, a tag, or do…"
    bind:value={query}
    onkeydown={keys}
    autofocus
    role="combobox"
    aria-expanded="true"
    aria-controls="palette-list"
    aria-activedescendant="palette-{at}"
    aria-label="Go to or do"
  />
  <ul id="palette-list" role="listbox" bind:this={list}>
    {#each items as c, i (c.group + c.id)}
      {#if i === 0 || items[i - 1]!.group !== c.group}<li class="group" role="presentation">{c.group}</li>{/if}
      <li id="palette-{i}" data-at={i} role="option" aria-selected={i === at} onpointermove={() => (at = i)} onclick={() => go(c)} onkeydown={() => {}}>
        <span class="l">{c.label}</span>{#if c.hint}<span class="h">{c.hint}</span>{/if}
      </li>
    {:else}
      <li class="none" role="presentation">Nothing matches.</li>
    {/each}
  </ul>
  <p class="foot"><kbd>↑</kbd><kbd>↓</kbd> move <kbd>↵</kbd> go <kbd>esc</kbd> close</p>
</dialog>

<style>
  .palette {
    margin: 12dvh auto auto;
    width: min(38rem, calc(100vw - 32px));
    padding: 0;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--text);
    box-shadow: var(--shadow);
    overflow: hidden;
  }
  .palette[open] {
    display: flex;
    flex-direction: column;
    max-height: 70dvh;
  }
  .palette::backdrop {
    background: rgb(0 0 0 / 45%);
  }
  input {
    border: 0;
    border-bottom: 1px solid var(--line-strong);
    border-radius: 0;
    min-height: 48px;
    padding: 0 1rem;
    font-size: 1rem;
    background: transparent;
    flex: none;
  }
  input:focus {
    outline: none;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0.3rem 0;
    overflow-y: auto;
  }
  li[role='option'] {
    display: flex;
    gap: 0.75rem;
    align-items: baseline;
    padding: 0.45rem 1rem;
    cursor: pointer;
    min-width: 0;
  }
  li[aria-selected='true'] {
    background: var(--accent-soft);
    box-shadow: inset 2px 0 0 var(--accent);
  }
  .l {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .h {
    margin-left: auto;
    font: 0.72rem var(--mono);
    color: var(--faint);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex: 0 1 auto;
    min-width: 0;
  }
  .group {
    font: 700 0.65rem var(--sans);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--faint);
    padding: 0.6rem 1rem 0.2rem;
  }
  .none {
    padding: 1rem;
    color: var(--soft);
  }
  .foot {
    margin: 0;
    padding: 0.4rem 1rem;
    border-top: 1px solid var(--line);
    font-size: 0.72rem;
    color: var(--faint);
    display: flex;
    gap: 0.3rem;
    align-items: center;
    flex: none;
  }
  kbd {
    font: 0.68rem var(--mono);
    border: 1px solid var(--line-strong);
    border-radius: 2px;
    padding: 0 0.3rem;
  }
</style>
