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

  /**
   * `below`: the label on a line of its own under the title and the actions, for a page's longer line of facts.
   * `compact` (decision 134): one row, the title, the label cut where the row runs out, `end` (how it stands) and the
   * actions, their names folded into their icons where the row is narrow; on a phone the label takes a row of its own.
   */
  let {
    title,
    about,
    below = false,
    compact = false,
    picture,
    end,
    children,
  }: { title: string; about?: string; below?: boolean; compact?: boolean; picture?: Snippet; end?: Snippet; children?: Snippet } = $props();
  const take = $derived(takesHere(here.subject)[0]);
  const label = $derived(take ? (take.label as (s: typeof here.subject) => string)(here.subject) : '');
  let over = $state(false);
</script>

<header
  class="viewhead"
  class:compact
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
  {#if picture}<span class="picture">{@render picture()}</span>{/if}
  <h1 title={compact ? title : undefined}>{title}</h1>
  {#if children}<p class="label" class:below>{@render children()}</p>{/if}
  {#if end}<span class="end">{@render end()}</span>{/if}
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
  /* one row (decision 134): what doesn't fit of the label fades out; the actions keep their icons */
  .compact {
    container: viewhead / inline-size;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem 0.7rem;
    margin-bottom: 0.35rem;
  }
  .picture {
    order: -2;
    display: flex;
    flex-shrink: 0;
  }
  .compact h1 {
    flex: 0 1 auto;
    min-width: min(9rem, 30%);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .compact > .label {
    flex: 1 1 0;
    min-width: 0;
    flex-wrap: nowrap;
    overflow: hidden;
    white-space: nowrap;
    mask-image: linear-gradient(to right, #000 calc(100% - 1.5rem), transparent);
  }
  .end {
    flex-shrink: 0;
    max-width: 16rem;
    overflow: hidden;
  }
  .compact .act {
    flex-shrink: 0;
  }
  /* where the row runs out of room, the label takes a slim row of its own under it, still cut where it runs out */
  @container viewhead (max-width: 56rem) {
    .compact > .label {
      order: 1;
      flex-basis: 100%;
      font-size: 0.92em;
    }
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
