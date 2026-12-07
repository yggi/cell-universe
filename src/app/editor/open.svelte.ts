// The editor asked to open (decision 093): the recorder's Edit keeps a slice and hands it over here, its page named; the
// sample editor on that page opens its sheet, and the ask is let go once the person closes it. The border between the
// two: the recorder keeps, the editor changes what was kept.

class EditorAsk {
  /** The page whose editor should open, or none. */
  page = $state<string | null>(null);
}

export const editorAsk = new EditorAsk();
