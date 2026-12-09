<script lang="ts">
  // A view's head (decisions 034 and 134): the ui layer's head (`src/ui/Head.svelte`) with the actions for where the
  // person is at its end. Every view has this one head. Pages dragged onto it are taken by what is here, as its providers
  // declare (decision 038): onto a crate's head they join it, onto a tag's they are tagged.
  import type { Snippet } from 'svelte';
  import Head from '../ui/Head.svelte';
  import ActionBar from './ActionBar.svelte';
  import { dropOn, takesHere } from './contrib';
  import { carries, takenPages } from './dnd';
  import { here } from './here.svelte';
  import { session } from './session.svelte';

  /** As the ui layer's head takes them: `below`, `compact`, `picture`, `end` (how it stands). */
  let {
    title,
    about,
    below = false,
    compact = false,
    picture,
    end,
    children,
  }: { title: string; about?: string; below?: boolean; compact?: boolean; picture?: Snippet | undefined; end?: Snippet | undefined; children?: Snippet } = $props();
  const take = $derived(takesHere(here.subject)[0]);
  const label = $derived(take ? (take.label as (s: typeof here.subject) => string)(here.subject) : '');
  let over = $state(false);
</script>

{#snippet actions()}<ActionBar />{/snippet}

<div
  class="viewhead"
  class:over
  role="presentation"
  ondragover={(e) => {
    if (!take || !carries(e, 'page')) return;
    e.preventDefault();
    over = true;
  }}
  ondragleave={(e) => !(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node) && (over = false)}
  ondrop={(e) => {
    over = false;
    if (!take) return;
    e.preventDefault();
    dropOn(here.subject, takenPages(e), (n) => session.library?.pages.get(n));
  }}
>
  <Head {title} {about} {below} {compact} {picture} {end} {actions} {children} />
  {#if over}<p class="drop" aria-hidden="true">{label}</p>{/if}
</div>

<style>
  .viewhead {
    position: relative;
    min-width: 0;
  }
  .over {
    outline: 1px dashed var(--accent);
    outline-offset: 4px;
  }
  .drop {
    position: absolute;
    inset: -4px;
    margin: 0;
    display: grid;
    place-items: center;
    background: color-mix(in srgb, var(--bg) 82%, var(--accent));
    color: var(--accent);
    font-weight: 600;
    pointer-events: none;
  }
</style>
