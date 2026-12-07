// A popup kept on the screen: shifted sideways when it would cross the viewport's edge (a menu anchored to a button that
// wrapped to a line's start), and held to the viewport's width and, where it would run off the bottom, the height below it. A Svelte action, measured as it
// opens and again when the window changes size.

/** The space kept between a popup and the viewport's edge, in px. */
const MARGIN = 8;

export function inView(node: HTMLElement): { destroy(): void } {
  const place = () => {
    node.style.translate = '';
    node.style.maxHeight = '';
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    node.style.maxWidth = `${vw - 2 * MARGIN}px`;
    const r = node.getBoundingClientRect();
    let dx = 0;
    if (r.right > vw - MARGIN) dx = vw - MARGIN - r.right;
    if (r.left + dx < MARGIN) dx = MARGIN - r.left;
    if (dx) node.style.translate = `${Math.round(dx)}px 0`;
    if (r.bottom > vh - MARGIN) {
      node.style.maxHeight = `${Math.max(120, vh - Math.max(r.top, 0) - MARGIN)}px`;
      node.style.overflowY = 'auto';
    }
  };
  place();
  addEventListener('resize', place);
  return { destroy: () => removeEventListener('resize', place) };
}
