// The app is not zoomed as a page (decision 134): a pinch, a trackpad's pinch (a wheel with Ctrl) and Safari's gestures
// are refused everywhere but on what zooms itself, an element marked `data-zoomable` (a take's waveform and its graphs,
// the atlas, a setup's graph), which takes them as its own. theme.css's `touch-action: pan-x pan-y` does the same where a
// browser honours it; this is for the ones that don't (Safari's `gesture*` events, a desktop's trackpad). The keyboard's
// Ctrl + and − are left to the person.

/** Whether an event lands on something that zooms itself. */
const zoomable = (e: Event) => e.target instanceof Element && !!e.target.closest('[data-zoomable]');

export function refuseZoom(): void {
  const refuse = (e: Event) => {
    if (!zoomable(e)) e.preventDefault();
  };
  for (const kind of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(kind, refuse, { passive: false });
  addEventListener('wheel', (e) => e.ctrlKey && refuse(e), { passive: false, capture: true });
  document.addEventListener('touchmove', (e) => e.touches.length > 1 && refuse(e), { passive: false });
}
