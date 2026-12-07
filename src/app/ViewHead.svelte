<script lang="ts">
  // A view's head (decision 034): its title, its label beside it, the actions for where the person is at its end, and
  // what the view is in a line under them. Every view has this one head. Pages dragged onto it are taken by what is
  // here, as its providers declare (decision 038): onto a crate's head they join it, onto a tag's they are tagged.
  import type { Snippet } from 'svelte';
  import ActionBar from './ActionBar.svelte';
  import { dropOn, takesHere } from './contrib';
  import { carries, takenPages } from './dnd';
  import { here } from './here.svelte';
  import { session } from './session.svelte';

  /** `below`: the label on a line of its own under the title and the actions, for a page's longer line of facts. */
  let { title, about, below = false, children }: { title: string; about?: string; below?: boolean; children?: Snippet } = $props();
  const take = $derived(takesHere(here.subject)[0]);
  const label = $derived(take ? (take.label as (s: typeof here.subject) => string)(here.subject) : '');
  let over = $state(false);
</script>

<header
  class="viewhead"
  class:over
  role="group"
  aria-label={title}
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
  <h1>{title}</h1>
  {#if children}<p class="label" class:below>{@render children()}</p>{/if}
  <div class="act"><ActionBar /></div>
  {#if about}<p class="about" tabindex="-1" title={about}>{about}</p>{/if}
  {#if over}<p class="drop" aria-hidden="true">{label}</p>{/if}
</header>

<style>
  .viewhead {
    position: relative;
  }
  .label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .below {
    order: 1;
    flex-basis: 100%;
  }
  .act {
    margin-left: auto;
    align-self: center;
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
