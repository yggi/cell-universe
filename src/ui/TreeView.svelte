<script lang="ts" module>
  /** A row of a tree: its id (unique in the tree), the words type-ahead matches, its children when it is a branch. */
  export interface TreeNode<T = unknown> {
    readonly id: string;
    readonly label: string;
    readonly data: T;
    readonly children?: readonly TreeNode<T>[];
  }
</script>

<script lang="ts" generics="T">
  // A tree as the WAI-ARIA tree pattern has it (cell-universe decision 023): one tab stop, the arrows to move, open and
  // close, Home and End, Enter or Space to choose, a letter typed to jump to the next row it starts. The rows are the
  // caller's (a snippet); what is open is the caller's too, so a filter can open everything and the open row keep its
  // branch open. A row dragged carries its data as `dragType` (and as text, for a drop elsewhere); a drop takes only that.
  import type { Snippet } from 'svelte';
  import Glyph from './Glyph.svelte';

  let {
    nodes,
    label,
    isOpen,
    toggle,
    onactivate,
    selected = () => false,
    row,
    dragData,
    canDrop,
    ondropData,
    dragType = 'text/plain',
  }: {
    nodes: readonly TreeNode<T>[];
    label: string;
    isOpen: (node: TreeNode<T>) => boolean;
    toggle: (node: TreeNode<T>) => void;
    onactivate: (node: TreeNode<T>) => void;
    /** Whether a row is the one open; the same page may stand in several places. */
    selected?: (node: TreeNode<T>) => boolean;
    row: Snippet<[TreeNode<T>, { depth: number; open: boolean }]>;
    /** What a row carries when dragged, if it can be. */
    dragData?: (node: TreeNode<T>) => string | undefined;
    /** Whether a row takes what is dropped on it (a crate, a bundle). */
    canDrop?: (node: TreeNode<T>) => boolean;
    ondropData?: (node: TreeNode<T>, data: string) => void;
    /** The type a row's data is dragged as, and the only one a drop takes: an app's own (`text/x-…`). */
    dragType?: string;
  } = $props();

  function carry(e: DragEvent, data: string): void {
    const t = e.dataTransfer;
    if (!t) return;
    t.effectAllowed = 'copyMove';
    t.setData(dragType, data);
    if (dragType !== 'text/plain') t.setData('text/plain', data);
  }
  const carries = (e: DragEvent): boolean => !!e.dataTransfer?.types.includes(dragType);
  let over = $state<string | null>(null);

  interface Flat {
    readonly node: TreeNode<T>;
    readonly depth: number;
    readonly parent: string | null;
    readonly open: boolean;
  }
  const flat = $derived.by(() => {
    const out: Flat[] = [];
    const walk = (list: readonly TreeNode<T>[], depth: number, parent: string | null) => {
      for (const node of list) {
        const open = !!node.children?.length && isOpen(node);
        out.push({ node, depth, parent, open });
        if (open) walk(node.children!, depth + 1, node.id);
      }
    };
    walk(nodes, 1, null);
    return out;
  });

  /** The row that takes the tab stop: the one last focused, else the selected one, else the first. */
  let active = $state<string | null>(null);
  const stop = $derived(flat.some((f) => f.node.id === active) ? active : ((flat.find((f) => selected(f.node)) ?? flat[0])?.node.id ?? null));
  let root = $state<HTMLElement>();

  const focus = (id: string | undefined) => {
    if (!id) return;
    active = id;
    root?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.focus();
  };

  // the open page's row is brought into sight when it changes, not while the person scrolls
  const first = $derived(flat.find((f) => selected(f.node))?.node.id);
  $effect(() => {
    if (first) root?.querySelector(`[data-id="${CSS.escape(first)}"]`)?.scrollIntoView?.({ block: 'nearest' });
  });

  let typed = '';
  let typedAt = 0;
  function keys(e: KeyboardEvent, f: Flat): void {
    const i = flat.indexOf(f);
    const branch = !!f.node.children?.length;
    switch (e.key) {
      case 'ArrowDown':
        focus(flat[i + 1]?.node.id);
        break;
      case 'ArrowUp':
        focus(flat[i - 1]?.node.id);
        break;
      case 'ArrowRight':
        if (branch && !f.open) toggle(f.node);
        else if (branch) focus(flat[i + 1]?.node.id);
        else return;
        break;
      case 'ArrowLeft':
        if (branch && f.open) toggle(f.node);
        else if (f.parent) focus(f.parent);
        else return;
        break;
      case 'Home':
        focus(flat[0]?.node.id);
        break;
      case 'End':
        focus(flat.at(-1)?.node.id);
        break;
      case 'Enter':
      case ' ':
        onactivate(f.node);
        break;
      default: {
        if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
        const now = performance.now();
        typed = now - typedAt > 700 ? e.key.toLowerCase() : typed + e.key.toLowerCase();
        typedAt = now;
        const after = [...flat.slice(i + (typed.length === 1 ? 1 : 0)), ...flat.slice(0, i + 1)];
        focus(after.find((x) => x.node.label.toLowerCase().startsWith(typed))?.node.id);
      }
    }
    e.preventDefault();
  }
</script>

<div class="treeview" role="tree" aria-label={label} bind:this={root}>
  {#each flat as f (f.node.id)}
    {@const branch = !!f.node.children?.length}
    {@const drag = dragData?.(f.node)}
    <div
      class="row"
      class:branch
      role="treeitem"
      data-id={f.node.id}
      aria-level={f.depth}
      aria-expanded={branch ? f.open : undefined}
      aria-selected={selected(f.node)}
      tabindex={stop === f.node.id ? 0 : -1}
      style:--depth={f.depth - 1}
      draggable={drag ? 'true' : undefined}
      class:over={over === f.node.id}
      ondragstart={(e) => drag && carry(e, drag)}
      ondragover={(e) => {
        if (canDrop?.(f.node) && carries(e)) {
          e.preventDefault();
          over = f.node.id;
        }
      }}
      ondragleave={() => over === f.node.id && (over = null)}
      ondrop={(e) => {
        const data = e.dataTransfer?.getData(dragType) || undefined;
        over = null;
        if (data && canDrop?.(f.node)) {
          e.preventDefault();
          ondropData?.(f.node, data);
        }
      }}
      onfocus={() => (active = f.node.id)}
      onkeydown={(e) => keys(e, f)}
      onclick={() => onactivate(f.node)}
    >
      {#if branch}
        <span
          class="caret"
          class:open={f.open}
          role="presentation"
          onclick={(e) => {
            e.stopPropagation();
            toggle(f.node);
          }}
        >
          <Glyph shape="chevron" size="0.9em" />
        </span>
      {:else}
        <span class="caret" aria-hidden="true"></span>
      {/if}
      {@render row(f.node, { depth: f.depth, open: f.open })}
    </div>
  {/each}
</div>

<style>
  .treeview {
    display: flex;
    flex-direction: column;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    min-height: 30px;
    padding: 0 0.75rem 0 calc(0.4rem + var(--depth) * 0.9rem);
    cursor: pointer;
    color: var(--cell-ui-text);
    font-size: 0.875rem;
    min-width: 0;
    user-select: none;
  }
  .row:hover {
    background: var(--cell-ui-hover);
  }
  .row:focus-visible {
    outline: 2px solid var(--cell-ui-accent);
    outline-offset: -2px;
  }
  .row[aria-selected='true'] {
    background: var(--cell-ui-accent-soft);
    box-shadow: inset 2px 0 0 var(--cell-ui-accent);
    font-weight: 600;
  }
  .row.over {
    background: var(--cell-ui-accent-soft);
    box-shadow: inset 0 0 0 1px var(--cell-ui-accent);
  }
  .caret {
    flex: none;
    width: 1rem;
    display: inline-grid;
    place-items: center;
    color: var(--cell-ui-faint);
    transition: transform 120ms ease;
  }
  .caret.open {
    transform: rotate(90deg);
  }
  @media (prefers-reduced-motion: reduce) {
    .caret {
      transition: none;
    }
  }
  @media (pointer: coarse) {
    .row {
      min-height: 44px;
    }
    .caret {
      width: 1.6rem;
    }
  }
</style>
