# 041 · A cells page's text is edited here, cells reading each change; a remote one is made the person's first

**Date:** 2026-12-06 · **Status:** accepted (the owner, 2026-12-06: "go ahead with 37, 3 and 4, editing the text", choosing step 2 of the three in [repositories.md](../repositories.md#the-cells-repository-the-first)).

## Context

Decision 003 kept writing and playing pieces in Cell studio, a studio here being a later decision; decision 039 read, filed, heard and rendered the person's cells pages here, changing none.
Decision 040 made cells' seed and examples a repository, read-only, a page the person wants to change made theirs by copying.
repositories.md named three steps for editing: Cell studio opening a library page; the text edited here, cells reading it; Cell studio's views drawn here through cell-ui.

## Decision

1. **The person's cells page is edited here as text**: its cells block in a text field on its page, the frontmatter and the prose around it kept line for line (`src/core/cells/block.ts`).
2. **cells says what it finds on each change**, a quarter second after the last keystroke: the page read as cells reads it, then compiled with the person's fragments as cells' layer (a fragment in cells' host, as Hear plays it), each diagnostic with its severity and, where cells places it in the text, its line (`checkCells`, in the worker of decision 039).
3. **Hear plays the text as it stands**, saved or not; Render takes the saved page, so a recording's `source` is a page that holds what it was rendered from.
4. **Save writes the page** (Ctrl S), with an Undo that writes it back (decision 023); Revert drops the edit.
5. **A page of a remote repository is shown, not edited**: Make it mine copies it home under `cells/` (a fragment under its folder, `cells/bass/`), its `source` the page it came from, a fragment with a fresh `id` (`root_bass_mine`), since cells refuses a layer that files a seed's id; then it is the person's to edit.
6. **The language is only cells'**: nothing here parses, completes or colours it; a diagnostic is cells' own message.

## Why

- **The least step that edits**: a text field and cells' own diagnostics bring no second implementation of the language and no studio, and the person can change a line without leaving the library.
- **Diagnostics on each change**: cells' compiler is fast and in a worker, so a mistake is named as it is made, with no frame lost (measured below).
- **Make it mine before an edit**: the seed is cells' (decision 008), and a copy home is how a read-only page is changed everywhere else (decisions 019 and 040).

## Why not the others

- **Cell studio opening a library page** (step 1): a round trip through another app for a one-line change, and a way back for the text that neither app has yet.
- **Cell studio's views here** (step 3): its graph and wheels aren't in cell-ui yet; it stays the next step, on this one.
- **An editor that knows the language** (highlighting, completion): it would be a second reading of cells, which decision 003 rules out; cells could offer one as a module, and a frontend would take it at a tag.

## Consequences

- Decision 003's "writing and playing pieces stays in Cell studio" now reads: a page's text is written here, cells reading it, and heard here; Cell studio keeps the graph, the wheels and live play.
- `node tools/repositories/cells-e2e.mjs` runs it in headless Chromium: a seed fragment made the person's, a mistake named on its line, then nothing, saved, undone; no long task over 50 ms while it is edited (2026-12-06: none at all).
