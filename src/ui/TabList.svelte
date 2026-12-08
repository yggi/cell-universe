<script lang="ts" module>
  export interface Tab {
    readonly id: string;
    readonly label: string;
    /** A count beside the word, or a fraction like `3/16`; nothing at 0 or none. */
    readonly count?: number | string | undefined;
    readonly hot?: boolean;
  }
</script>

<script lang="ts">
  // A row of tabs alone (cell-universe decision 092, staged for cell-ui's ui layer, decision 061): Tabs puts it over
  // one pane, and a view whose tabs choose what a list below shows uses it bare. Each tab its word and a count where it
  // has one, `hot` where the count wants looking at, or what `tab` draws; the arrows, Home and End move between them as
  // a tablist's should. What `after` draws sits at the row's end, outside the tablist.
  import type { Snippet } from 'svelte';

  let {
    tabs,
    value = $bindable(),
    label,
    controls,
    onselect,
    tab,
    after,
    flush = false,
  }: {
    tabs: readonly Tab[];
    value: string;
    /** What the tabs are, for a reader. */
    label: string;
    /** The id of the pane the tabs show, when there is one. */
    controls?: string | undefined;
    /** Called with a tab's id when it is chosen, after `value` is set. */
    onselect?: ((id: string) => void) | undefined;
    /** A tab's content in place of its word and count. */
    tab?: Snippet<[Tab]> | undefined;
    /** Drawn at the row's end, beside the tabs. */
    after?: Snippet | undefined;
    /** No rule under the row, for a head that draws its own. */
    flush?: boolean;
  } = $props();

  const uid = $props.id();
  let list = $state<HTMLDivElement>();
  const choose = (id: string) => {
    value = id;
    onselect?.(id);
  };
  function keys(e: KeyboardEvent) {
    const at = tabs.findIndex((t) => t.id === value);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length]!;
    choose(next.id);
    list?.querySelector<HTMLElement>(`[data-tab="${CSS.escape(next.id)}"]`)?.focus();
  }
  export const idOf = (id: string) => `${uid}-${id}`;
</script>

<div class="row" class:flush>
  <div class="tabs" role="tablist" aria-label={label} tabindex="-1" bind:this={list} onkeydown={keys}>
    {#each tabs as t (t.id)}
      <button
        type="button"
        role="tab"
        class="tab"
        id={idOf(t.id)}
        data-tab={t.id}
        aria-selected={value === t.id}
        aria-controls={controls}
        tabindex={value === t.id ? 0 : -1}
        onclick={() => choose(t.id)}
      >
        {#if tab}{@render tab(t)}{:else}{t.label}{#if t.count}<span class="count" class:hot={t.hot}>{t.count}</span>{/if}{/if}
      </button>
    {/each}
  </div>
  {#if after}<div class="after">{@render after()}</div>{/if}
</div>

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
    min-width: 0;
    border-bottom: 1px solid var(--cell-ui-line);
  }
  .flush {
    align-self: stretch;
    border-bottom: 0;
  }
  .flush .tabs {
    align-self: stretch;
    padding: 0;
  }
  .tabs {
    display: flex;
    flex: 1 1 auto;
    min-width: 0;
    gap: 0.1rem;
    padding: 0 0.4rem;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .after {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.3rem;
    flex-wrap: wrap;
    justify-content: flex-end;
    margin-left: auto;
    padding: 0.2rem 0;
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
    bottom: 0;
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
</style>
