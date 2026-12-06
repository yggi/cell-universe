# 038 · Drops are declared as what a subject takes

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "widgets offering and taking and the site itself emerging from these associations"; the plan's step 5 after decisions 034 to 037).

## Context

After decision 037 everything shown for a subject was declared except what it took when pages were dropped on it: the tree decided by hand which rows took a drop (a crate, an editable bundle) and what a drop on each did, and nothing else could be a target.
Dragging moved one page at a time, though pages could be ticked together (decision 036).

## Decision

**A take is declared** (`Take` in `src/app/contrib/types.ts`, `src/app/contrib/takes.ts`): `on` a subject, `when` it takes drops at all (asked while dragging, when only the drag's types can be read), whether it `takes` these pages (asked at the drop), a `label` said while dragging over it, and what it does: a crate takes pages as members, a bundle one may edit puts them in the slots that take them, a tag puts itself on them; nothing takes itself.
The shell asks `takesHere(subject)` and `dropOn(subject, names)`, which runs the first take that takes them.

**Targets are wherever a subject is drawn**: a row of the tree (a page or a tag) and a view's head (`ViewHead`: dropped on a crate's head, pages join it; on a tag's, they are tagged), which says what a drop would do while a drag is over it.

**A drag carries the ticked pages** when the row dragged is ticked (one name a line, `takenPages`), from the tree and from a table; a crate's members take them all at the place dropped.

**A drop at a place stays its view's own**: a crate's order, a bundle's slot, the composer's slots read where they were dropped, which a subject cannot say.

## Why not the others

- **Offers declared beside takes**: what can be dragged is one vocabulary already (decision 026: a page by name, a member by place, a slot by list and place); declaring it again per provider would say the same thing twice.
- **Every take that fits runs**: a page dropped on a bundle should not also be tagged; the first that takes the pages is the one the person meant, and the label says which.

## Consequences

- With decisions 034 to 038 the app asks providers for its actions, sections, columns, blocks and takes; `TreeView`, `Resizer`, `ActionBar`, `PageTable` and the registry are ready to lift to cell-ui.
- `src/app/contrib/contrib.test.ts` holds which subject takes what; nothing about the library's files changes; nothing is written to a device (decision 004).
