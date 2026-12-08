<script lang="ts" module>
  /** The one popover open: opening another closes it, as a menu bar's do. */
  let current = $state<symbol | undefined>(undefined);
</script>

<script lang="ts">
  // A small menu hung from a button (cell-universe decision 092, staged for cell-ui's ui layer, decision 061): over what
  // is near it, above or below its button, one open at a time, closed by a tap elsewhere or Escape (which then leaves
  // the sheet around it open). Its button is the caller's to fill; its body too.
  import type { Snippet } from 'svelte';

  let {
    label,
    open = $bindable(false),
    place = 'down',
    width = '21rem',
    title,
    pressed,
    class: cls = 'ghost',
    button,
    children,
  }: {
    /** What the menu is: its button's name and the menu's. */
    label: string;
    open?: boolean;
    place?: 'up' | 'down';
    width?: string;
    title?: string;
    /** For a button that is also a switch's state. */
    pressed?: boolean;
    class?: string;
    button: Snippet;
    children: Snippet;
  } = $props();

  const me = Symbol();
  let box = $state<HTMLDivElement>();
  $effect(() => {
    if (open) current = me;
  });
  $effect(() => {
    if (current !== me) open = false;
  });
  $effect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box?.contains(e.target as Node) && (open = false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      open = false;
      box?.querySelector<HTMLElement>('.trigger')?.focus();
    };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc, true);
    // focus into what opened, on what is chosen there where something is
    requestAnimationFrame(() => box?.querySelector<HTMLElement>('.menu [aria-checked="true"], .menu :is(button, input, select, textarea):not(:disabled)')?.focus());
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', esc, true);
    };
  });
</script>

<div class="pop" bind:this={box}>
  <button type="button" class="trigger {cls}" aria-label={label} aria-expanded={open} aria-pressed={pressed} aria-haspopup="dialog" {title} onclick={() => (open = !open)}>
    {@render button()}
  </button>
  {#if open}
    <div class="menu {place}" role="dialog" aria-label={label} style:--width={width}>{@render children()}</div>
  {/if}
</div>

<style>
  .pop {
    position: relative;
    display: inline-flex;
  }
  .trigger {
    gap: 0.35rem;
  }
  .menu {
    position: absolute;
    right: 0;
    z-index: 5;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    width: var(--width);
    max-width: calc(100vw - 2rem);
    padding: 0.75rem;
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-panel);
    box-shadow: var(--cell-ui-shadow);
  }
  .down {
    top: calc(100% + 6px);
  }
  .up {
    bottom: calc(100% + 6px);
  }
  /* on a phone, across the screen whatever button it hangs from */
  @media (max-width: 640px) {
    .menu.down {
      position: fixed;
      top: 7.5rem;
      left: 16px;
      right: 16px;
      width: auto;
      max-width: none;
    }
  }
</style>
