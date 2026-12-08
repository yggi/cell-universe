<script lang="ts" module>
  export type { Tab } from './TabList.svelte';
</script>

<script lang="ts">
  // A few tabs over one pane (cell-universe decision 092, staged for cell-ui's ui layer, decision 061): the sample
  // editor's and the sample recorder's panels alike. Each tab its word and a count where it has one, `hot` where the
  // count wants looking at; the arrows, Home and End move between them as a tablist's should. The pane is the height it
  // is given and scrolls inside itself alone, so the sheet around it never does; the row is TabList's.
  import type { Snippet } from 'svelte';
  import TabList, { type Tab } from './TabList.svelte';

  let {
    tabs,
    value = $bindable(),
    label,
    height = '8.4rem',
    onselect,
    after,
    children,
  }: {
    tabs: readonly Tab[];
    value: string;
    /** What the tabs are, for a reader. */
    label: string;
    /** The pane's height: fixed, so choosing a tab never moves what is around it. */
    height?: string;
    /** Called with a tab's id when it is chosen. */
    onselect?: ((id: string) => void) | undefined;
    /** Drawn at the tab row's end. */
    after?: Snippet | undefined;
    children: Snippet<[string]>;
  } = $props();

  const uid = $props.id();
  let row = $state<TabList>();
</script>

<div class="tabbed">
  <TabList {tabs} bind:value {label} {onselect} {after} controls="{uid}-pane" bind:this={row} />
  <div class="pane" id="{uid}-pane" role="tabpanel" aria-labelledby={row?.idOf(value)} style:height>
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
  .pane {
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
    padding: 0.55rem 0.7rem;
  }
</style>
