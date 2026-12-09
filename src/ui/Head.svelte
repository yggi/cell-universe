<script lang="ts">
  // A head (cell-universe decisions 034 and 134): a title, a label of what it is beside it, how it stands and what it
  // can do at its end, and a line on what it is under them. `compact`, one row: the title cut before it wraps, the label
  // faded where it runs out, a picture at its start; narrower than 56rem, the label takes a slim row of its own under it.
  // It is a container (`cell-ui-head`), so what sits in it (an action bar) can fold itself to its room. A view's head
  // and a page's are this; what the app does on it (pages dropped, its actions) is the app's.
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  let {
    title,
    about,
    below = false,
    compact = false,
    picture,
    end,
    actions,
    children,
    class: cls = '',
    ...rest
  }: {
    title: string;
    /** A line on what it is, under the rest, cut to a line until hovered or focused. */
    about?: string | undefined;
    /** The label on a line of its own under the title and the actions. */
    below?: boolean;
    compact?: boolean;
    picture?: Snippet | undefined;
    /** How it stands, before the actions. */
    end?: Snippet | undefined;
    actions?: Snippet | undefined;
    /** Its label. */
    children?: Snippet | undefined;
    class?: string;
  } & HTMLAttributes<HTMLElement> = $props();
</script>

<header class="cell-ui-head {cls}" class:compact role="group" aria-label={title} {...rest}>
  {#if picture}<span class="picture">{@render picture()}</span>{/if}
  <h1 title={compact ? title : undefined}>{title}</h1>
  {#if children}<p class="label" class:below>{@render children()}</p>{/if}
  {#if end}<span class="end">{@render end()}</span>{/if}
  {#if actions}<div class="act">{@render actions()}</div>{/if}
  {#if about}<p class="about" tabindex="-1" title={about}>{about}</p>{/if}
</header>

<style>
  .cell-ui-head {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.15rem 0.9rem;
    margin-bottom: 0.9rem;
    min-width: 0;
  }
  h1 {
    order: -1;
    margin: 0;
    font-size: clamp(1.15rem, 1.5vw, 1.4rem);
    font-weight: 800;
    letter-spacing: -0.01em;
    line-height: 1.25;
    overflow-wrap: anywhere;
    color: var(--cell-ui-text);
  }
  .label {
    margin: 0;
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
  .about {
    flex-basis: 100%;
    order: 2;
    margin: 0;
    max-width: 52rem;
    color: var(--cell-ui-soft);
    font-size: 0.85rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .about:hover,
  .about:focus {
    white-space: normal;
  }
  /* one row: what doesn't fit of the label fades out; the actions fold to their room */
  .compact {
    container: cell-ui-head / inline-size;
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
  @container cell-ui-head (max-width: 56rem) {
    .compact > .label {
      order: 1;
      flex-basis: 100%;
      font-size: 0.92em;
    }
  }
</style>
