<script lang="ts">
  // A choice from a list that changes, as a button (cell-universe decision 191): it says what is chosen, as a select
  // would, and opens the pick window scoped to its setting; a "+" is one whose words say what it adds.
  // Never inside a <label>: a click in its window would reach the label and open it again.
  import type { Snippet } from 'svelte';
  import Pick from './Pick.svelte';
  import type { PickFacets, PickFound, PickPlace, PickRow, PickScope } from './types';

  let {
    chosen,
    label,
    title,
    disabled = false,
    class: cls = 'ghost small',
    scope,
    search,
    onpick,
    onhear,
    hearing = false,
    preview,
  }: {
    /** What it says: what is chosen, or what it adds (`+ processor`). */
    chosen: string;
    /** Its accessible name, the window's too. */
    label: string;
    title?: string | undefined;
    disabled?: boolean | undefined;
    class?: string | undefined;
    scope: PickScope;
    search: (text: string, facets: PickFacets, scope: PickScope) => PickFound;
    onpick: (row: PickRow, place: PickPlace) => void;
    onhear?: ((row: PickRow | undefined, place?: PickPlace) => void) | undefined;
    hearing?: boolean | undefined;
    preview?: Snippet<[PickRow, PickPlace]> | undefined;
  } = $props();

  let open = $state(false);
</script>

<button type="button" class="pick-button {cls}" aria-haspopup="dialog" aria-label={label} {title} {disabled} onclick={() => (open = true)}>{chosen}</button>
{#if open}<Pick bind:open {scope} {search} {onpick} {onhear} {hearing} {preview} {label} />{/if}
