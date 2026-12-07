# 062 · One history of the library's changes

**Date:** 2026-12-06 · **Status:** accepted (the owner, 2026-12-06: "go ahead with the agent plan. check the overall undo architecture while you are at it. is it coherent, one shared system?").

## Context

Asked whether Undo was one system, the code answered no.
An `editPage` helper wrote a page's text with an Undo that wrote back what it read; five more Undos were written by hand, each its own way (deletes, a move, a repository removed, a cells page's text, the mixer's presets and scenes); and many changes had none: a note or a crate made, a page copied, every import, a bounce, a chop, a rendering, a tag renamed, a repository added, a pack saved, a take kept.
Each Undo lived only on its toast for about 9 s, wrote back without looking at what had changed since, and couldn't be reached by a key, a list or the agent, whose writing tools (decision 057's next step) needed one.

## Decision

1. **Every change to the library goes through `change`** (`src/app/changes.svelte.ts`): a plan says what it writes and removes and what the toast says; the history reads what each path held before (a page's text, another file's bytes, or nothing), does it through the session, and keeps it with each path's digest as it left it.
2. **One history, the newest first**: the last 50 changes, or fewer when what they hold passes 64 MB, the newest always kept (`keptOf` in `src/core/library/changes.ts`); this visit's, not written anywhere.
3. **An undo puts back what was there before**, its files and what else it says (a mirror connected again); where a file it touched was changed since, the person is asked first and the agent refused.
4. **Undone from anywhere**: the toast's Undo, Ctrl Z (⌘ Z) outside a field, the palette's "Undo", each change in the bell's list, and the agent's `undo_change`.
5. **A device's change is in the same history**: the mixer's preset sent or scene recalled keeps its own way back, sending what was heard before (decision 056).
6. **Who made it is kept**: the person's or the agent's, the agent's marked in the bell and its toasts; the agent undoes only its own.
7. **One at a time** (2026-12-07): a change's reading and its writing run in one turn of the history's queue (`changes.one`), the agent's calls, the person's clicks and an undo alike, so two at once never both read a file before either writes it; a new page's name is chosen in that turn.
8. **Not in it**: the views' pages the app writes for itself (decision 044), a device's snapshot (decision 004's way back), a sync's writes, and a mirror's page written as it connects; and no redo.

## Why

- **Before-images, not hand-written inverses**: an undo can't drift from what its change did, and a new change gets one by being one.
- **Digests of what a change left** tell an undo that would lose later work from one that loses nothing, without keeping the later work.
- **Bounds by count and size**: an import of a hundred recordings is undone whole, and a session of them doesn't fill the tab.
- **The agent refused, the person asked**: the person sees what is lost and chooses; the agent can't, and its own later changes are the likelier cause.

## Why not the others

- **Undo by SilverBullet's revisions or the space's git**: there only where the backend is (decision 060), per file, not per change.
- **A history kept in the library**: a second copy of every attachment a change touched, synced to every machine.
- **Redo**: a change undone is made again by doing it again; a redo stack would need every change's after-image kept too.

## Consequences

- `src/core/library/changes.test.ts` holds the plan's pure parts: the paths touched, the undo's writes and removals, what changed since, what is kept.
- `node tools/mcp/e2e.mjs` (about 25 s, by hand; 2026-12-06: passes): the agent writes a note, tags it twice, is refused undoing the first, undoes the second, makes a crate the person's Ctrl Z takes away, and the bell lists them as the agent's.
- `node tools/settings/e2e.mjs`: a library's first setting undone now takes its `settings.md` away, where it left an empty page.
- A take saved as it ends is kept in the history with no toast of its own; its row's Drop stays its way out.
- A change made before the tab reloaded can't be undone here: the history is the visit's.
