// Keys an app answers where the person is not typing: one test of "typing" for every shortcut (cell-universe's palette,
// its actions' keys, its tree's `/`), so a key never runs while a field, a list or an editable block has the focus.

/** Whether a key went to a place that takes text: a field, a text area, a list, or anything editable. */
export const typing = (t: EventTarget | null): boolean =>
  t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t instanceof HTMLElement && t.isContentEditable);
