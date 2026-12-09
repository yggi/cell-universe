// Two fingers on a take's pictures zoom them about the point between them and pan as that point moves (decision 075);
// one finger pans as cell-ui's own drag does. The pictures' view is the app's (`bind:view`), so this sets it. While two
// fingers are down, and until the last is lifted, the moves are kept from the picture's own drag, so the two never
// fight. Belongs in cell-ui's zoom (yggi/cell-ui), where it can move once there.

export interface PinchOptions {
  /** The view shown, seconds. */
  readonly view: () => readonly [number, number];
  readonly set: (view: [number, number]) => void;
  /** The take's length, s. */
  readonly duration: () => number;
  /** The narrowest view, s. */
  readonly narrowest: () => number;
}

/** The view a pinch makes: `from` the view and the fingers when it began, `to` where they are now (clientX each), over a box. */
export function pinched(
  view: readonly [number, number],
  from: readonly [number, number],
  to: readonly [number, number],
  box: { readonly left: number; readonly width: number },
  duration: number,
  narrowest: number,
): [number, number] {
  const span = view[1] - view[0];
  const d0 = Math.max(1, Math.abs(from[0] - from[1]));
  const d1 = Math.max(1, Math.abs(to[0] - to[1]));
  const f0 = ((from[0] + from[1]) / 2 - box.left) / box.width;
  const f1 = ((to[0] + to[1]) / 2 - box.left) / box.width;
  const at = view[0] + f0 * span;
  const next = Math.min(duration, Math.max(narrowest, (span * d0) / d1));
  const start = Math.min(Math.max(0, at - f1 * next), Math.max(0, duration - next));
  return [start, start + next];
}

/** A Svelte action: pinch to zoom on the element's pictures. */
export function pinch(el: HTMLElement, o: PinchOptions) {
  let opts = o;
  // it zooms itself: the page's refusal of a pinch passes it by (decision 134)
  el.dataset.zoomable = '';
  const fingers = new Map<number, number>();
  let began: { view: readonly [number, number]; at: [number, number] } | undefined;
  /** A pinch happened since the first finger went down: the picture's drag sits out until all are up. */
  let held = false;

  const two = (): [number, number] => {
    const [a, b] = [...fingers.values()];
    return [a!, b!];
  };
  const down = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    fingers.set(e.pointerId, e.clientX);
    if (fingers.size === 2) {
      began = { view: opts.view(), at: two() };
      held = true;
      e.stopPropagation();
    } else if (fingers.size > 2) e.stopPropagation();
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType !== 'touch' || !fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, e.clientX);
    if (!held) return;
    e.stopPropagation();
    if (!began || fingers.size < 2) return;
    const r = el.getBoundingClientRect();
    opts.set(pinched(began.view, began.at, two(), { left: r.left, width: r.width }, opts.duration(), opts.narrowest()));
  };
  const up = (e: PointerEvent) => {
    if (e.pointerType !== 'touch' || !fingers.delete(e.pointerId)) return;
    if (fingers.size < 2) began = undefined;
    if (fingers.size === 0) held = false;
    else if (held) e.stopPropagation();
  };
  el.addEventListener('pointerdown', down, true);
  el.addEventListener('pointermove', move, true);
  el.addEventListener('pointerup', up, true);
  el.addEventListener('pointercancel', up, true);
  return {
    update(next: PinchOptions) {
      opts = next;
    },
    destroy() {
      el.removeEventListener('pointerdown', down, true);
      el.removeEventListener('pointermove', move, true);
      el.removeEventListener('pointerup', up, true);
      el.removeEventListener('pointercancel', up, true);
    },
  };
}
