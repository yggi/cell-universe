<script lang="ts">
  // The button that keeps something (cell-universe decision 091, staged for cell-ui's ui layer, decision 061): bold at a
  // sheet's foot, in the colour of what it does: `new` adds beside what is there (the safe New, decision 089's green),
  // `change` replaces what is kept, Undo taking it back, and `danger` replaces a file. Off, it keeps its colour as an
  // outline, so a foot reads the same before it can be pressed.
  import type { Snippet } from 'svelte';

  let {
    tone = 'new',
    disabled = false,
    title,
    label,
    onclick,
    children,
  }: {
    tone?: 'new' | 'change' | 'danger';
    disabled?: boolean;
    title?: string;
    /** Its name where its words are short. */
    label?: string;
    onclick: () => void;
    children: Snippet;
  } = $props();
</script>

<button type="button" class="keep {tone}" {disabled} {title} aria-label={label} {onclick}>{@render children()}</button>

<style>
  .keep {
    --tone: var(--cell-ui-ok);
    --edge: var(--cell-ui-ok);
    font-weight: 700;
    white-space: nowrap;
    padding: 0 1rem;
    color: var(--cell-ui-accent-ink);
    background: var(--tone);
    border-color: var(--edge);
  }
  .change {
    --tone: var(--cell-ui-accent);
    --edge: var(--cell-ui-accent);
  }
  .danger {
    --tone: var(--cell-ui-accent);
    --edge: var(--cell-ui-danger);
  }
  .keep:hover:not(:disabled) {
    background: color-mix(in srgb, var(--edge) 85%, var(--cell-ui-text));
  }
  .keep:disabled {
    opacity: 1;
    background: transparent;
    border-color: color-mix(in srgb, var(--edge) 35%, transparent);
    color: color-mix(in srgb, var(--edge) 50%, transparent);
  }
  @media (max-width: 640px) {
    .keep {
      padding: 0 0.7rem;
    }
  }
</style>
