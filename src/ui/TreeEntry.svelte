<script lang="ts">
  // A tree's row as it reads (cell-universe decision 096, staged for cell-ui's ui layer, decision 061): an icon that may
  // say how its thing stands, a title and under it a subtitle, a mark when it wants a look or warns, a count or a
  // measure, and a quick action at its end that acts without choosing the row. It folds as `TreeView` folds the row it
  // is drawn in; the action shows while the row is pointed at, focused or chosen, or always where it is `pinned`.
  // What just happened to its thing (a `moment`, cell-universe decision 175) stands it on a bright hairline a while.
  import type { Snippet } from 'svelte';
  import Hairline from './Hairline.svelte';

  let {
    title,
    subtitle,
    alert,
    tone = 'normal',
    count,
    measure,
    strong = false,
    pinned = false,
    icon,
    action,
    moment,
  }: {
    title: string;
    subtitle?: string | undefined;
    /** What the mark says, as its title: the row wants a look (`look`) or warns (`warn`). */
    alert?: string | undefined;
    /** How the row stands: `quiet` dims it, `look` and `warn` colour its mark and subtitle. */
    tone?: 'normal' | 'quiet' | 'look' | 'warn';
    count?: number | string | undefined;
    /** A length, a size: said in the mono face before the count's place. */
    measure?: string | undefined;
    /** A head's weight. */
    strong?: boolean;
    /** The action shown always, not only while the row is pointed at (what plays, what runs). */
    pinned?: boolean;
    icon?: Snippet;
    action?: Snippet;
    /** What just happened to it, in words: its title while said. */
    moment?: string | undefined;
  } = $props();
</script>

<span class="entry {tone}" class:strong class:two={!!subtitle} class:moment={!!moment} title={moment}>
  {#if moment}<Hairline intensity="bright" />{/if}
  {#if icon}<span class="icon">{@render icon()}</span>{/if}
  <span class="words">
    <span class="title">{title}</span>
    {#if subtitle}<span class="subtitle">{subtitle}</span>{/if}
  </span>
  {#if alert && (tone === 'look' || tone === 'warn')}<span class="mark" title={alert} role="img" aria-label={alert}>!</span>{/if}
  {#if measure}<span class="measure">{measure}</span>{/if}
  {#if count !== undefined}<span class="count">{count}</span>{/if}
  {#if action}
    <!-- a quick action acts without choosing the row, nor moving the tree's focus -->
    <span class="action" class:pinned role="presentation" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.stopPropagation()}>{@render action()}</span>
  {/if}
</span>

<style>
  .entry {
    position: relative;
    flex: 1;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
    min-height: inherit;
  }
  .entry.two {
    padding: 0.2rem 0;
  }
  .icon {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
  .icon:empty,
  .action:empty {
    display: none !important;
  }
  .words {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.25;
  }
  .title,
  .subtitle {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .strong .title {
    font-weight: 700;
    font-size: 0.85rem;
  }
  .subtitle {
    font: 0.7rem var(--cell-ui-sans);
    color: var(--cell-ui-faint);
  }
  .quiet .title {
    color: var(--cell-ui-soft);
  }
  .quiet .icon {
    opacity: 0.7;
  }
  .look .subtitle {
    color: var(--cell-ui-look);
  }
  .warn .subtitle {
    color: var(--cell-ui-danger);
  }
  .mark {
    flex: none;
    display: inline-grid;
    place-items: center;
    width: 1.05rem;
    height: 1.05rem;
    border-radius: 50%;
    font: 800 0.68rem/1 var(--cell-ui-mono);
    color: var(--cell-ui-accent-ink);
    background: var(--cell-ui-look);
  }
  .warn .mark {
    background: var(--cell-ui-danger);
    animation: blink 1.2s steps(2, jump-none) infinite;
  }
  @keyframes blink {
    to {
      opacity: 0.45;
    }
  }
  .measure,
  .count {
    flex: none;
    font: 500 0.72rem var(--cell-ui-mono);
    color: var(--cell-ui-faint);
  }
  .action {
    flex: none;
    display: none;
    align-items: center;
    gap: 0.25rem;
  }
  .action.pinned,
  :global([role='treeitem']:is(:hover, :focus-visible, [aria-selected='true'])) .action {
    display: inline-flex;
  }
  /* where the action shows, the count gives way to it */
  :global([role='treeitem']:is(:hover, :focus-visible, [aria-selected='true'])) .count:has(+ .action:not(:empty)),
  .count:has(+ .action.pinned:not(:empty)) {
    display: none;
  }
  @media (pointer: coarse) {
    .action {
      display: inline-flex;
    }
    .count:has(+ .action:not(:empty)) {
      display: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .warn .mark {
      animation: none;
    }
  }
</style>
