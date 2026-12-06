# 035 · A view is a query and a table: columns declared by providers, saved views as notes with a query block

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "very good, go ahead as proposed", the plan's step 2 after decision 034).

## Context

After decision 034 the actions and sections were declared, but every list of pages was still drawn by hand: a kind's table kept its columns per kind in its own file, a tag's pages were a list of their own, and a set of pages the person wanted again (the short recordings, the packs that hold something) could not be kept.
SilverBullet keeps such lists as queries in a page's body (a fenced `query` block), shown live as a table, read from its index and never written back.

## Decision

**Queries are read in core** (`src/core/library/query.ts`, pure), in SilverBullet's shape: a source (`page`, or a kind, singular or plural; `notes` for prose), `where` with `and`, `or` (`and` binds tighter), `not` and `= != < <= > >= has ~` or a bare field, `order by` fields with `desc`, `limit`, `select`.
A field is what the caller declares, else a key of the page, else of its frontmatter; `=` on a list asks whether it holds the value; strings compare without case; a problem is a sentence, never a throw.

**Columns are declared by providers** (`Column` in `src/app/contrib/types.ts`, `src/app/contrib/columns.ts`): an id that is also a query's field (`length`, `held`, `folder`), a label, a value, how it is drawn (`as: 'tags'` or `'kind'`), the kinds whose tables show it by default (`mixed` for a table of more than one) and an order.
The shell asks `columnsFor(kinds, select)` and `FIELDS`; a selected field no provider declares is read as it is.

**One table** (`PageTable.svelte`): the rows a query gave, the columns asked for, sorted by any through `runQuery`, filtered, ticked with shift for ranges, a recording heard from its row, a row carried by dragging; a column empty for every row is left out.
A kind's view is the query `<kind>` and this table; a tag's pages are `page where tags = "<tag>"` and this table.

**Saved views are notes**: a `query` block in a page's body is drawn as this table where the block stands (`QueryBlock.svelte`, `bodyParts`), its text above it; "New view…" asks a query (checked as typed) and a title and makes a note holding the block, and "Save as a view…" on a kind's view starts from that kind.
Nothing about the library's files changes: the query is prose in a body, as SilverBullet keeps it.

## Why not the others

- **Saved views in a file of their own (`views.json`)**: the library's files are pages (decision 005); a note with a block is read by SilverBullet as a query too.
- **SilverBullet's Lua-flavoured query language (`from index.tag "page" where …`)**: it would need its runtime; the older `query` block's words read as the person says them, and a later reader can map one to the other.
- **Columns per view, as before**: a new kind of value (a measured feature, a driver's field) would need every table touched; a declaration reaches each table and each query at once.

## Consequences

- Next, in order: a selection as a subject (the bulk bars in `PageTable` and `CrateView` become actions on `pages`; decision 033's batch pass is one of them); a driver as a provider; drops declared as what a target takes.
- A crate's members keep their own ordered list (their order is the crate's); a measured feature can become a column and so a field when its index is kept.
- `src/core/library/query.test.ts` holds the language, `src/app/contrib/contrib.test.ts` the columns; nothing is written to a device (decision 004).
