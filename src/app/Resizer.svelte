<script lang="ts">
  // A pane's edge, dragged to size it (a WAI-ARIA window splitter): a pointer drags it, the arrows move it 16 px
  // (Shift 64), Home and End take it to its least and most, a double click or Enter puts it back.
  import type { PaneWidth } from './layout.svelte';

  /** `column`: the shell's grid column whose start is the edge. */
  let { width, side, column, label }: { width: PaneWidth; side: 'left' | 'right'; column: number; label: string } = $props();
  let dragging = $state(false);

  function down(e: PointerEvent): void {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const x0 = e.clientX;
    const w0 = width.current;
    dragging = true;
    const move = (m: PointerEvent) => width.set(w0 + (side === 'left' ? m.clientX - x0 : x0 - m.clientX));
    const up = () => {
      dragging = false;
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  function keys(e: KeyboardEvent): void {
    const step = e.shiftKey ? 64 : 16;
    const grow = side === 'left' ? 'ArrowRight' : 'ArrowLeft';
    const shrink = side === 'left' ? 'ArrowLeft' : 'ArrowRight';
    if (e.key === grow) width.set(width.current + step);
    else if (e.key === shrink) width.set(width.current - step);
    else if (e.key === 'Home') width.set(width.min);
    else if (e.key === 'End') width.set(width.max);
    else if (e.key === 'Enter') width.reset();
    else return;
    e.preventDefault();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class="resizer {side}"
  style:grid-column={column}
  class:dragging
  role="separator"
  aria-orientation="vertical"
  aria-label={label}
  aria-valuenow={width.current}
  aria-valuemin={width.min}
  aria-valuemax={width.max}
  tabindex="0"
  title="Drag to size; double click to reset"
  onpointerdown={down}
  ondblclick={() => width.reset()}
  onkeydown={keys}
></div>

<style>
  .resizer {
    grid-row: 2;
    justify-self: start;
    position: relative;
    width: 9px;
    margin-left: -5px;
    z-index: 5;
    cursor: col-resize;
    touch-action: none;
  }
  .resizer::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 4px;
    width: 2px;
    background: transparent;
    transition: background 120ms;
  }
  .resizer:hover::after,
  .resizer:focus-visible::after,
  .resizer.dragging::after {
    background: var(--accent);
  }
  .resizer:focus-visible {
    outline: none;
  }
  @media (pointer: coarse) {
    .resizer {
      width: 21px;
      margin-left: -11px;
    }
    .resizer::after {
      left: 10px;
    }
  }
</style>
