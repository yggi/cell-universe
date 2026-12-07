# 023 · The library is worked in place: a tree, tags, pages made and undone, told as toasts

**Date:** 2026-12-05 · **Status:** proposed (asked for in the owner's words, 2026-12-05: "tags, tree view component, notifications. Waveform-Icons for samples. good and thorough basics, fast navigation patterns, clear and consistent ui, clean architecture and routing (CRUD, etc).")

Amended by [074](074-the-side-pane-is-four-tabs-of-the-bars-icons.md) (2026-12-07): the notices kept are in the side pane's log tab, its icon counting the new ones, rather than under a bell.

## Context

The app showed the library and wrote to it only through imports, crates, packs and edits ([decision 017](017-three-panes-and-a-dark-instrument.md)).
A page could not be renamed, tagged, copied or deleted from the app; what the app did was a line in the bar that faded; the tree was nested `details` with no keyboard of its own.

## Decision

- **A page changed as a whole is core's** (`src/core/library/pages.ts`): a frontmatter key set by rewriting only its lines (`withKey`, so the rest reads back as written, decision 005), a title, tags kept lower case with their words joined by `-`, a new note under `notes/`, a copy beside the page, the files a page is kept in, and what links to it.
- **A copy shares no file**: a page with an attachment is copied by importing the file again, so two pages never name one file.
- **A delete takes the page and its attachment, and keeps their bytes for an Undo** on the toast that says so; when other pages link to it, it asks first, naming them (decision 022: a loss is told before it happens).
- **Tags are edited where they show** (the context's chips, Enter to add, the library's tags offered) and browsed in their own view, `#/tags` and `#/tags/<tag>`, where a tag is renamed or taken off every page.
- **What the app did is a toast**: a result for five seconds, a warning for nine, an error until dismissed, held while pointed at; the last forty are kept under the bell in the bar. The bar's line shows only what is running. A task that says nothing new is quiet.
- **The tree is one component** (`src/ui/TreeView.svelte` since decision 061) as the WAI-ARIA tree pattern has it: one tab stop, the arrows, Home and End, type-ahead; its rows and what is open are the caller's.
- **Everything is a keystroke away**: Ctrl or ⌘ K opens a palette of the pages opened last, the actions (a note, a crate, an import, a sync, the theme) and the views, narrowed by every word typed; `?` shows the keys; F2 renames the open page.
- **A recording is drawn as its waveform** wherever it is listed: 24 columns, read once it is on screen, kept by its hash in this browser (`src/app/waveicons.svelte.ts`).

## Consequences

- Nothing here changes the library's format: a title and tags were already frontmatter (docs/format.md).
- A delete reaches the mirror at its next sync, as any change at home does (decision 015); the Undo lasts as long as its toast.
