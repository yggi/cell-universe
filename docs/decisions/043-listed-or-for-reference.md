# 043 · A page is listed or for reference, a view is a query with a smart default, and a long list is grouped and drawn near the screen

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06, on whether a repository's pages stand in the kinds' views: "a per-repository setting handled by the adapter"; "are their items 'global' or 'for reference'?"; "there are no special 'global' lists, just a bunch of (customizable) queries with smart defaults"; then "write it up and build step 1").

## Context

Decision 040's cells repository brought 365 pages that the kinds' views left out, by a choice made in code; the owner asked for the choice to be the adapter's and the person's.
Decision 035 already made every view a query and every list one table, and the EP-133's factory samples, imported, are hundreds of recordings in one view.

## Decision

The concept is [lists.md](../lists.md); step 1, which changes none of the library's files:

1. **`listed`, a derived field** (`src/core/library/listed.ts`): a page at home is listed; a remote repository's page is listed where the person may write it (decision 040's `mayWrite`), its adapter's data lists its kind (`Adapter.lists`; cells lists none), or a crate of the person's holds it; otherwise it is for reference.
2. **A query reads every page known**, the home's and its repositories', and tests `listed` and `place` (`home`, or the repository's page) as fields.
3. **A kind's view runs `<kind>s where listed group by folder`** (`kindQuery`), shows the query, and offers the pages for reference with a count; "Save as a view" starts from the same text.
4. **`group by <field>`** in the query language: groups by their value as a person reads it, the pages in the query's order within each, the field's column left out of the table.
5. **A long table is drawn near the screen**: past 100 rows only those within 20 rows of the screen, spacers for the rest; past 200 rows its groups open folded.
6. **The tree shows a head's or a folder's first 30 pages**, then a row that opens the view.

Step 2, a repository page's own `lists:` and the default views as pages, changes the library's files and waits for the owner.

## Why

- **One rule from permissions**: writing is already the least of three (decision 040), and "what you may write is yours" is the split the owner named for cells, own and seed, without a setting.
- **A crate as the choice**: a crate is pages by the owner's choosing (decision 026), so a favourite needs no new key.
- **Queries, not special lists**: SilverBullet's way (decision 035); a default is text the person can read, copy and change.
- **Grouped and drawn near the screen**: thousands of rows are a layout of thousands of elements; the tree drawing 2000 rows cost a 442 ms task when Recordings opened, the table and the tree bounded cost under 70.

## Why not the others

- **A key on every page** (`listed: true`): a remote page can't carry it, and a home page would need it written on import.
- **Paging** (100 at a time): the filter and the sort would see only a page, and a person scrolls a sample library rather than turning pages.
- **A tree drawn near the screen too**: its rows open and close at any depth; a cut with a row that opens the view is simpler and points at the table, which handles thousands.

## Consequences

- `node tools/lists/e2e.mjs`: 2030 recordings (2000 in one folder), the view opened with no long task over 100 ms (the shell's first draw of a view is 0 to 65 ms with 30 recordings, 2026-12-06), at most 120 rows drawn, scrolled to the 2000th with none over 50 ms; cells added, its 302 scores for reference, none listed (2026-12-06: passes, 41 rows drawn, the view's open 51 to 64 ms).
- A saved view's `scores` now reads a repository's scores too; `scores where listed` is the kind's view.
- Sorting compares text with one collator made once, not one per comparison.
