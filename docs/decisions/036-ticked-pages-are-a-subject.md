# 036 · Ticked pages are a subject: one selection, its actions declared by providers

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "very good, go ahead as proposed", the plan's step 3 after decisions 034 and 035).

## Context

After decision 035 one table drew every list of pages, but what could be done to ticked pages was still a bar written by hand, twice: in the table (crate, bundle, tag, delete) and in a crate's members (take out, bundle, another crate), each with its own state; decision 033's batch pass read the table's ticks through a prop.
Nothing else could offer an action for ticked pages, and the palette did not know they were ticked.

## Decision

**One selection** (`src/app/selection.svelte.ts`): the names ticked, in the order ticked, the pages the library still has; cleared when the view or the page changes.
A table's ticks (with shift for a range) and a crate's members' ticks both write it.

**A subject of its own**: `{ type: 'pages', pages, in }`, `in` the page they were ticked in when it holds them (a crate); `here.selected` is the nearest subject while anything is ticked.

**Its actions are declared** (`src/app/contrib/selection.ts`): take out (primary, only `in` a crate), put in a crate, put in a bundle, tag, suggest tags (in the recordings view, when one is measurable; decision 033's batch pass then takes the ticked), delete (behind ⋯, dangerous).
`SelectionBar.svelte` shows the count, `ActionBar` for the subject and Clear, wherever ticks are made; the palette lists them first, under Ticked.

## Why not the others

- **A selection per table**: two tables would each need a bar and the palette would need to know which is meant; the person ticks in one place at a time.
- **A selection that survives a change of view**: ticks out of sight are acted on unseen; the bar stands only where its rows do.
- **The selection's actions as page actions run for each**: a crate made of ten pages is one crate, a delete of ten one question and one Undo.

## Consequences

- Next, in order: a driver as a provider (renderers chosen by `when`, its sections, actions and relation rule); drops declared as what a target takes.
- `src/app/contrib/contrib.test.ts` holds where each action for ticked pages stands; nothing about the library's files changes; nothing is written to a device (decision 004).
