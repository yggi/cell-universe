# 026 · Crates and bundles organised in place, a bundle by its layout, every question the app's own

**Date:** 2026-12-05 · **Status:** proposed (asked for in the owner's words, 2026-12-05: "focus on library organization, adding and organizing samples and other items in crates and bundles. bundle layouts and (sub) views for crates and bundles, ordering, name and property editing. in-app Dialogs.")

## Context

A crate's members were listed with arrows to move them, and filled one page at a time from each page's context; a bundle's slots were a read-only grid, edited only as a Circuit Tracks pack in the composer ([decision 017](017-three-panes-and-a-dark-instrument.md), cell-universe#4).
A page's name (its path) could not change, its frontmatter could only be read, and the app asked its questions with the browser's `prompt` and `confirm`.

## Decision

- **A bundle is laid out by its layout** (`src/core/library/organize.ts`): a named one fixes its lists and what each slot takes (the Circuit Tracks pack's 64 samples, 128 patches, 64 projects, decision 009); a bundle with no layout is a **plain bundle**, lists of the person's own naming that take any page but a device or a snapshot and grow as they fill.
  A plain bundle is a bundle the format already reads (docs/format.md: `slots` is a map of lists, `layout` optional), so the format does not change; a new one is kept under `bundles/`.
- **A bundle's view** shows one list at a time as tiles or rows: an empty slot filled from a picker of what it takes, a page dropped from the tree on a slot, a slot dragged on another to move or swap; a plain bundle's lists added, renamed, closed up and taken away.
- **A crate's view** shows its members as a list or as tiles, narrowed to a kind: dragged into a new order, or moved with Alt and the arrows; put in order once by title, kind, length, newest or turned round (the order is the crate's, so a sort writes it), or kept in one as pages join (`order:` on its page, let go when the order is changed by hand); pages added from a picker or dropped from the tree; ticked ones taken out or put in a bundle or another crate.
- **Many pages at once**: a kind's table ticks rows (Shift for a range) to put them in a crate or a bundle, tag them, or delete them with one Undo; the tree takes a page dropped on a crate or a bundle.
- **A page's name moves** (its path: a folder, a file name), its attachment with it, and every link to it is rewritten in the pages that hold one; refused when the name or the file's new place is taken; Undo moves it back.
- **A page's own properties are edited in place**: a key the format gives meaning to is shown and changed only by its own control; any other key is edited, added and taken out, keeping its type.
- **Every question is the app's own dialog** (`src/app/dialogs.svelte.ts`): a question that says what will happen and lists what it touches, a name checked as it is typed, a choice, pages picked; Escape is always "no", and the button of a loss is red (decision 022).

## Consequences

- A sort or a drag rewrites the crate's or the bundle's frontmatter as a whole, as a crate edit always has; its prose is kept.
- A move touches every page that links to the moved one; the mirror takes them at its next sync (decision 015).
- More layouts (an EP-133 project's pads, a setup) join `LAYOUTS` when a driver's facts name them.
