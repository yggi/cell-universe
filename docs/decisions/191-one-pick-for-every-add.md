# 191 · One pick for every add

**Date:** 2026-12-21 · **Status:** accepted, step 1 built (the owner, 2026-12-21: "**One** universal '+' button for the whole play, with a smart select modal → generalized and reusable, scope-able select modal for all the + buttons, selection-dropdowns, etc everywhere, no plain drop-downs for dynamic lists of pages → improved relational/query engine architecture and ui elements"; the play's "+" "beside the lens"; hearing a candidate on "an ephemeral stage for the picker"; "we can be liberal, a hard exclude for things that do not fit at all ... things that 'technically' fit can all be available (e.g. using a lead as bass). we are smart about ordering/presenting candidates. recently open, matches between part name, role name, instrument name, matching tags between part in cells and tags on the instrument"; repositories fetched on open "accepted"; the mobile layout "ok, lets try that"; "go ahead with the pick") · Builds on [023](023-the-library-is-worked-in-place.md) (the palette), [034](034-the-shell-asks-providers-answer.md), [035](035-a-view-is-a-query-and-a-table.md) and [190](190-the-stage-as-a-rack-and-a-ministage.md)

## Context

A play is built from a dozen "+" and selects, each listing one kind of page in one place, by title. About 45 of the app's 75 selects list pages, voices or ports that change: none of them searches, none says what fits, and the palette (Ctrl K) is a third way to find the same things.

## Decision

1. **One window, Pick**, for every add and every choice from a list that changes: a scope chip first (where what is picked goes: "The play", "Channel 2 › Events", "Everywhere"; its ✕ widens it a step), then words and a query in one field, the query's conditions and the facets ticked as chips; facets counted over what is found (its kind, where it fits, where it comes from, its tags); groups, suggested first, then by kind; each row saying where it would go; a preview that hears it. Pictures: [the play's "+"](191/play-plus.png), [a field's "+"](191/field-plus.png), [a dropdown replaced](191/pick-button.png), [Ctrl K](191/palette.png), [the engine](191/engine.png).
2. **The play's one "+"** beside the lens (Table | Graph), scoped to the play; a field's "+" opens the same window scoped to its slot.
3. **Find in core** (`src/core/find/`, step 1): candidates from every source said alike; an index built once per change of them; `find(index, ask, scope, uses)` with the words, a query in the library's own syntax read by `parseQuery` and tested by `holdsWhere` (one parser, one evaluator), facets, ranking and groups.
4. **Liberal fits**: a scope leaves out only what cannot go at all (an audio processor in a slot of events, a processor already on that chain, a part's own voice again); everything else is offered and ranked: tags shared with the part, the part's role (bass, lead, pad, drums, from its range) and its name's words in the candidate's title or tags, drums for drums, and recent use in that kind of place.
5. **Recent use kept per browser**, newest first, at most 200: no format change.
6. **Hearing a candidate** on an ephemeral stage: a copy of the play with it put in the chosen slot (`putInSlot`), played under a key of its own, rebuilt as the selection moves, never kept; Enter puts it in the real play.
7. **The UI in `src/ui/pick/`** (Pick, PickButton), importing nothing but Svelte, cell-ui and itself, to be lifted into cell-ui on the owner's word, the palette and Chooser folded into it.

## Why

- One way to find and add, learned once, instead of a list per place; a query the library already speaks needs no second language.
- Hiding what technically fits takes choices away (a lead as a bass); ranking hints without hiding.
- An index per change and a linear pass per keystroke keep 5,000 candidates within the palette's 8 ms (cell-ui's decision 013).

## Consequences

- Built (step 1): `src/core/find/` (`candidates.ts`, `scope.ts` with `playScope` over the play's slots and `partWords`, `recent.ts`, `find.ts`); `holdsWhere` exported from `core/library/query.ts`. Its tests time a keystroke over 5,000 candidates.
- Steps left: 2 Pick and PickButton in `src/ui/pick/`, the app's sources gathered into candidates; 3 the stage's "+" (the play's beside the lens, a field's scoped, "+ part" folded in); 4 every dynamic dropdown to a PickButton, area by area; 5 Ctrl K on Pick, then the lift into cell-ui.
- Pieces in a cells repository not yet in the library are fetched as the window opens ("more from repositories"); offline it says so.
- A part's role is read from its range and drums, as `suggestionsFor` reads it; a part of cells' may give its own tags.
