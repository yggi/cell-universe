// A pointer followed from its press to its release (decision 107): captured by the element pressed, each move told,
// and the end told once whether it was let go or cancelled, the listeners gone after.

export function follow(e: PointerEvent, { move, end }: { move?: (ev: PointerEvent) => void; end?: (ev: PointerEvent) => void }): () => void {
  const el = e.currentTarget as HTMLElement;
  el.setPointerCapture(e.pointerId);
  const id = e.pointerId;
  const onMove = (ev: PointerEvent) => ev.pointerId === id && move?.(ev);
  const onEnd = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return;
    stop();
    end?.(ev);
  };
  function stop() {
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerup', onEnd);
    el.removeEventListener('pointercancel', onEnd);
  }
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onEnd);
  el.addEventListener('pointercancel', onEnd);
  return stop;
}
