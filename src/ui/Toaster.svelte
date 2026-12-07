<script lang="ts">
  // The toasts (cell-universe decision 023): bottom right, the newest at the bottom, read by a screen reader as they
  // come; an error stays until dismissed, the rest leave on their own and wait while hovered or focused.
  import Glyph from './Glyph.svelte';
  import type { Notices } from './notices.svelte';

  let { notices, label = 'Notifications', dismiss = 'Dismiss' }: { notices: Notices; label?: string; dismiss?: string } = $props();

  const GLYPH = { ok: 'check', info: 'info', warn: 'info', error: 'close' } as const;
</script>

<section class="toaster" aria-label={label}>
  <ol aria-live="polite" aria-relevant="additions">
    {#each notices.showing as n (n.id)}
      <li
        class="toast {n.tone}"
        role={n.tone === 'error' ? 'alert' : 'status'}
        onmouseenter={() => notices.hold(n.id, true)}
        onmouseleave={() => notices.hold(n.id, false)}
        onfocusin={() => notices.hold(n.id, true)}
        onfocusout={() => notices.hold(n.id, false)}
      >
        <span class="glyph" aria-hidden="true"><Glyph shape={GLYPH[n.tone]} size="0.8em" /></span>
        <p>
          {n.text}{#if n.times}<span class="times"> ×{n.times}</span>{/if}
        </p>
        {#if n.action}<button class="act" onclick={() => notices.act(n)}>{n.action.label}</button>{/if}
        <button class="ghost x" aria-label={dismiss} onclick={() => notices.dismiss(n.id)}><Glyph shape="close" /></button>
      </li>
    {/each}
  </ol>
</section>

<style>
  .times {
    opacity: 0.7;
    font-variant-numeric: tabular-nums;
  }
  .toaster {
    position: fixed;
    right: max(16px, env(safe-area-inset-right));
    bottom: max(16px, env(safe-area-inset-bottom));
    z-index: 50;
    width: min(26rem, calc(100vw - 32px));
    pointer-events: none;
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .toast {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.55rem 0.4rem 0.55rem 0.75rem;
    background: var(--cell-ui-raise);
    border: 1px solid var(--cell-ui-line-strong);
    border-left: 3px solid var(--tone);
    border-radius: var(--cell-ui-radius);
    box-shadow: var(--cell-ui-shadow);
    animation: rise 160ms ease-out;
    --tone: var(--cell-ui-ok);
  }
  .info {
    --tone: var(--cell-ui-soft);
  }
  .warn {
    --tone: var(--cell-ui-accent);
  }
  .error {
    --tone: var(--cell-ui-danger);
  }
  .glyph {
    flex: none;
    width: 1.3rem;
    height: 1.3rem;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--tone);
    color: var(--cell-ui-field);
    font: 800 0.72rem var(--cell-ui-mono);
  }
  p {
    flex: 1;
    margin: 0;
    font-size: 0.875rem;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .act {
    flex: none;
    min-height: 30px;
    font-weight: 700;
    color: var(--cell-ui-accent);
  }
  .x {
    flex: none;
    min-width: 30px;
    min-height: 30px;
    padding: 0;
    color: var(--cell-ui-faint);
  }
  @keyframes rise {
    from {
      transform: translateY(8px);
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .toast {
      animation: none;
    }
  }
  @media (pointer: coarse) {
    .act,
    .x {
      min-height: 44px;
      min-width: 44px;
    }
  }
</style>
