<script lang="ts">
  // One setting with its name over it (cell-universe decision 091, staged for cell-ui's ui layer, decision 061): its
  // name small, what it stands at beside the name, a dot where it differs from what is kept, and its control under. A
  // switch for whether it is on at all goes before its name (`toggle`). A label around one control, a group around many.
  import type { Snippet } from 'svelte';

  let {
    name,
    value,
    changed = false,
    group = false,
    span,
    toggle,
    children,
  }: {
    name: string;
    /** What it stands at, beside its name. */
    value?: string | undefined;
    /** It differs from what is kept: a dot says so. */
    changed?: boolean;
    /** Several controls under one name: a group, not a label. */
    group?: boolean;
    /** Grid columns it takes in a grid of fields. */
    span?: number | undefined;
    toggle?: Snippet;
    children: Snippet;
  } = $props();
</script>

{#snippet head()}
  <span class="head">
    {@render toggle?.()}<span class="name" class:changed>{name}</span>{#if value !== undefined}<output>{value}</output>{/if}
  </span>
  {@render children()}
{/snippet}

{#if group}
  <div class="field" role="group" aria-label={name} style:grid-column={span ? `span ${span}` : undefined}>{@render head()}</div>
{:else}
  <label class="field" style:grid-column={span ? `span ${span}` : undefined}>{@render head()}</label>
{/if}

<style>
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    min-width: 0;
  }
  .head {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    min-height: 1.1rem;
    font-size: 0.72rem;
    color: var(--cell-ui-soft);
  }
  .name {
    letter-spacing: 0.02em;
  }
  .changed::after {
    content: '';
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-left: 0.35rem;
    border-radius: 50%;
    background: var(--cell-ui-accent);
    vertical-align: middle;
  }
  output {
    margin-left: auto;
    font: 0.72rem var(--cell-ui-mono);
    font-variant-numeric: tabular-nums;
    color: var(--cell-ui-text);
    white-space: nowrap;
  }
</style>
