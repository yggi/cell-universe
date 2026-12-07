<script lang="ts">
  // A few tabs over one pane (cell-universe decision 091, staged for cell-ui's ui layer, decision 061): the sample
  // editor's and the sample recorder's panels alike. Each tab its word and a count where it has one, `hot` where the
  // count wants looking at; the arrows, Home and End move between them as a tablist's should. The pane is the height it
  // is given and scrolls inside itself alone, so the sheet around it never does.
  import type { Snippet } from 'svelte';

  export interface Tab {
    readonly id: string;
    readonly label: string;
    readonly count?: number | undefined;
    readonly hot?: boolean;
  }

  let {
    tabs,
    value = $bindable(),
    label,
    height = '8.4rem',
    children,
  }: {
    tabs: readonly Tab[];
    value: string;
    /** What the tabs are, for a reader. */
    label: string;
    /** The pane's height: fixed, so choosing a tab never moves what is around it. */
    height?: string;
    children: Snippet<[string]>;
  } = $props();

  const uid = $props.id();
  let list = $state<HTMLDivElement>();
  function keys(e: KeyboardEvent) {
    const at = tabs.findIndex((t) => t.id === value);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length]!;
    value = next.id;
    list?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
  }
</script>

<div class="tabbed">
  <div class="tabs" role="tablist" aria-label={label} tabindex="-1" bind:this={list} onkeydown={keys}>
    {#each tabs as t (t.id)}
      <button
        type="button"
        role="tab"
        class="tab"
        id="{uid}-{t.id}"
        data-tab={t.id}
        aria-selected={value === t.id}
        aria-controls="{uid}-pane"
        tabindex={value === t.id ? 0 : -1}
        onclick={() => (value = t.id)}
      >
        {t.label}{#if t.count}<span class="count" class:hot={t.hot}>{t.count}</span>{/if}
      </button>
    {/each}
  </div>
  <div class="pane" id="{uid}-pane" role="tabpanel" aria-labelledby="{uid}-{value}" style:height>
    {@render children(value)}
  </div>
</div>

<style>
  .tabbed {
    display: flex;
    flex-direction: column;
    min-width: 0;
    border: 1px solid var(--cell-ui-line);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-panel);
  }
  .tabs {
    display: flex;
    gap: 0.1rem;
    padding: 0 0.4rem;
    border-bottom: 1px solid var(--cell-ui-line);
    overflow-x: auto;
    scrollbar-width: none;
  }
  .tab {
    position: relative;
    flex: none;
    min-height: 2.1rem;
    padding: 0 0.75rem;
    gap: 0.35rem;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: var(--cell-ui-soft);
  }
  .tab:hover:not(:disabled) {
    background: transparent;
    color: var(--cell-ui-text);
  }
  .tab[aria-selected='true'] {
    color: var(--cell-ui-text);
  }
  .tab[aria-selected='true']::after {
    content: '';
    position: absolute;
    left: 0.5rem;
    right: 0.5rem;
    bottom: -1px;
    height: 2px;
    border-radius: 2px;
    background: var(--cell-ui-accent);
  }
  .count {
    min-width: 1.15rem;
    height: 1.15rem;
    padding: 0 0.3rem;
    border-radius: 999px;
    background: var(--cell-ui-hover);
    color: var(--cell-ui-soft);
    font: 600 0.68rem/1.15rem var(--cell-ui-mono);
    text-align: center;
  }
  .count.hot {
    background: var(--cell-ui-accent);
    color: var(--cell-ui-accent-ink);
  }
  .pane {
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
    padding: 0.55rem 0.7rem;
  }
</style>
