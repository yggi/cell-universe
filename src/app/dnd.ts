// What is dragged inside the app, one vocabulary for every view (decision 026): a page by its name (pages, one a line,
// when ticked ones are dragged together, decision 038), a crate's member by
// its place, a bundle's slot by its list and place. A drop takes only the kinds it names, so a drag from elsewhere (a
// file, a link) passes through.
export const DRAG = {
  page: 'text/x-cell-universe-page',
  member: 'text/x-cell-universe-member',
  slot: 'text/x-cell-universe-slot',
} as const;
export type DragKind = keyof typeof DRAG;

/** A drag started with what it carries; text/plain gets the page's name too, so a drop outside reads something. */
export function carry(e: DragEvent, what: { readonly [K in DragKind]?: string }): void {
  const t = e.dataTransfer;
  if (!t) return;
  t.effectAllowed = 'copyMove';
  for (const [k, v] of Object.entries(what)) if (v !== undefined) t.setData(DRAG[k as DragKind], v);
  if (what.page) t.setData('text/plain', what.page);
}

/** Whether a drag carries one of these kinds: called on dragover, where only the types can be read. */
export const carries = (e: DragEvent, ...kinds: readonly DragKind[]): boolean => kinds.some((k) => !!e.dataTransfer?.types.includes(DRAG[k]));

/** The pages a drop carries, by name: one, or every ticked page when a ticked row was dragged (decision 038). */
export const takenPages = (e: DragEvent): string[] => (taken(e, 'page') ?? '').split('\n').filter(Boolean);

/** What a drop carries of one kind, or undefined. */
export const taken = (e: DragEvent, kind: DragKind): string | undefined => e.dataTransfer?.getData(DRAG[kind]) || undefined;
