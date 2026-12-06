# 044 · The kinds' views are pages of the person's, and a repository's page says which of its kinds are listed

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06, on step 2 of decision 043, cell-universe#41: "go ahead with step two as suggested").

## Context

Decision 043 made a page listed or for reference and each kind's view a query with a smart default, without touching the library's files.
Two choices were left in code: which of a read-only repository's kinds are listed (its adapter's data alone), and what a kind's view runs (`kindQuery`, the same for everyone).
The owner asked for both to be the person's: "a per-repository setting … for each kind the repository provides", and "a bunch of (customizable) queries with smart defaults … the SilverBullet approach".

## Decision

1. **A repository's page may carry `lists`**, the kinds of its pages that stand in the lists though the person only reads them (`lists: [instrument]`); it overrides its adapter's default, `lists: []` lists none, and a kind the format lacks is a problem by line.
   The repository's page offers one box per kind it holds, "Show in scores", written with an Undo; a kind it lists but holds none of is said.
2. **Each kind's view runs the first `query` of its page, `views/<view>.md`** (`views/scores.md`, `views/data.md` for Data & notes), a note like any other.
   The app writes the 8 views' pages with their defaults on a library's first opening with none in `views/`, and never again once the person has any, so a page deleted is not written back: its view runs its default.
   A view whose page's query doesn't read runs its default and says why.
3. **The query above a view's table opens its page** (written first where it is gone), as does "Edit this view"; "Save as a view" starts from what the view runs.
4. **A note's `query` block is changed in the app**: "Change…" beside it asks for the query in a dialog, checks it, and writes it into the page with an Undo; a repository's pages are read-only and offer none.
5. **"And N for reference" runs the view's query with every page taken as listed**, so it works on a query the person wrote; it is offered only where the query asks `listed`.

## Why

- **The repository's page is where its grant already lives** (`access`, `editable`, decision 040): what it lists is one more line of the same kind, synced and readable in SilverBullet.
- **Views as notes**: a note with a `query` block is already a saved view (decision 035), so the default views are the same thing, written for the person; SilverBullet shows and edits them as its own.
- **Written once**: rewriting a deleted view on each opening would overrule the person; the default in code is the floor a view falls back to.
- **`views/` by view, not by kind**: Data & notes is two kinds, and a view's page names what the person sees.

## Why not the others

- **A setting kept in the browser**: it would not travel with the library or its mirror, and a library is its files (decision 005).
- **Views' pages written only when the person first edits one**: a person reading the library in SilverBullet would never find them.
- **A text editor for notes in the app**: wider than a view needs; a query in a dialog, checked as it is typed, is the one edit a view asks for.

## Consequences

- `node tools/lists/e2e.mjs` adds: a fresh library given its 8 views' pages, one deleted and not written back; "Show in scores" ticked on cells' page writes `lists: [score]`, its 302 scores stand in the view, the Undo takes them back; the recordings' view's query changed on its page to `recordings where listed and folder = recordings/takes order by title desc`, the view showing the 30 takes, `take 29` first (2026-12-06: passes).
- The app's start with 2030 recordings: 2 long tasks, the longest 78 to 90 ms, as on `main` before this (70 to 89 ms, 2 tasks, 2026-12-06): reading the views adds none.
- A library opened by this app gains `views/`; a mirror syncs it like any folder.
- The tree's kind heads still follow `listed`, not the views' queries: a head is where a kind's pages are, a view what the person asks of them.
