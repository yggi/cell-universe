<script lang="ts">
  // A sheet that never scrolls (cell-universe decisions 082, 090 and 092, staged for cell-ui's ui layer, decision 061):
  // the sample editor's and the sample recorder's one layout. From the top: its tools, the stage (its pictures, taking
  // whatever the rest leaves), a strip (the slices), a panel (tabs, fixed in height), what needs saying, and its foot
  // (what plays on the left, what keeps on the right), always in view. The stage carries the hairline while it is live
  // and a red edge while it records. Given a `share`, the stage is that tall and the strip takes what is left instead
  // (the editor's slice cards, decision 120).
  import type { Snippet } from 'svelte';
  import Hairline from './Hairline.svelte';

  let {
    live = 'rest',
    label,
    tools,
    stage,
    strip,
    panel,
    children,
    transport,
    actions,
    share,
  }: {
    /** How the stage stands: at rest, live (armed, playing) or recording. */
    live?: 'rest' | 'live' | 'recording';
    label?: string;
    tools?: Snippet;
    stage: Snippet;
    strip?: Snippet;
    panel?: Snippet;
    /** What needs saying, between the panel and the foot: a problem, a refusal. */
    children?: Snippet;
    /** The foot's left: what plays. */
    transport?: Snippet;
    /** The foot's right: what keeps. */
    actions?: Snippet;
    /** The stage's height (a CSS length), the strip then taking what is left. */
    share?: string | undefined;
  } = $props();
</script>

<div class="bench" class:shared={!!share} data-live={live} role="region" aria-label={label}>
  {#if tools}<div class="tools cell-ui-row nowrap">{@render tools()}</div>{/if}
  <div class="stage" style:height={share}>
    {@render stage()}
    {#if live === 'live'}<Hairline intensity="bright" edge="top" />{:else if live === 'recording'}<Hairline verdict="warn" edge="top" />{/if}
  </div>
  {#if strip}<div class="strip">{@render strip()}</div>{/if}
  {#if panel}<div class="panel">{@render panel()}</div>{/if}
  {@render children?.()}
  {#if transport || actions}
    <footer class="foot">
      <div class="transport">{@render transport?.()}</div>
      <div class="actions">{@render actions?.()}</div>
    </footer>
  {/if}
</div>

<style>
  .bench {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    padding: 0.6rem 1rem 0;
  }
  .tools {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    flex: none;
    min-width: 0;
  }
  .stage {
    position: relative;
    flex: 1;
    min-height: 7rem;
    display: flex;
    gap: 0.5rem;
  }
  .stage > :global(:not(.hairline)) {
    flex: 1;
    min-width: 0;
  }
  .strip {
    flex: none;
    min-width: 0;
  }
  .shared .stage {
    flex: none;
  }
  .shared .strip {
    flex: 1;
    min-height: 0;
    padding-bottom: calc(0.6rem + env(safe-area-inset-bottom));
  }
  .panel {
    flex: none;
    min-width: 0;
  }
  .foot {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    align-items: center;
    justify-content: space-between;
    margin: 0 -1rem;
    padding: 0.6rem 1rem calc(0.6rem + env(safe-area-inset-bottom));
    border-top: 1px solid var(--cell-ui-line);
    background: var(--cell-ui-raise);
  }
  .transport,
  .actions {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    min-width: 0;
  }
  .transport {
    flex: 1 1 18rem;
  }
  .actions {
    flex: 0 1 auto;
    flex-wrap: wrap;
    justify-content: flex-end;
  }
  @media (max-width: 640px) {
    .bench {
      padding: 0.5rem 0.6rem 0;
      gap: 0.45rem;
    }
    .tools {
      gap: 0.15rem;
    }
    /* on a phone, what plays and what keeps flow as one row that wraps, each part ordering itself */
    .transport,
    .actions {
      display: contents;
    }
    .foot {
      justify-content: flex-start;
      margin: 0 -0.6rem;
      padding-left: 0.6rem;
      padding-right: 0.6rem;
      gap: 0.45rem;
    }
  }
</style>
