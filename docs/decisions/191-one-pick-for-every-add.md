# 191 · One pick for every add

**Date:** 2026-12-21 · **Status:** accepted, built (steps 1 to 5) (the owner, 2026-12-21: "**One** universal '+' button for the whole play, with a smart select modal → generalized and reusable, scope-able select modal for all the + buttons, selection-dropdowns, etc everywhere, no plain drop-downs for dynamic lists of pages → improved relational/query engine architecture and ui elements"; the play's "+" "beside the lens"; hearing a candidate on "an ephemeral stage for the picker"; "we can be liberal, a hard exclude for things that do not fit at all ... things that 'technically' fit can all be available (e.g. using a lead as bass). we are smart about ordering/presenting candidates. recently open, matches between part name, role name, instrument name, matching tags between part in cells and tags on the instrument"; repositories fetched on open "accepted"; the mobile layout "ok, lets try that"; "go ahead with the pick") · Builds on [023](023-the-library-is-worked-in-place.md) (the palette), [034](034-the-shell-asks-providers-answer.md), [035](035-a-view-is-a-query-and-a-table.md) and [190](190-the-stage-as-a-rack-and-a-ministage.md)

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
- Built (step 2): `src/ui/pick/` (`Pick`, `PickButton`, its own shapes in `types.ts`, held by `tools/ui.test.ts`); what was picked kept in this browser (`src/app/pick.svelte.ts`, `pick.uses`).
- Built (step 3): [the play's "+"](191/built-play-plus.png) beside the lens ([on a phone](191/built-phone.png)), and every "+" of the stage's rows (every part's and a part's events, a part's sound, a live part's events, an audio part's sound, the master, "+ part") opening Pick scoped to its slot; what is picked added by `addInSlot` (`core/perform/use-in-play.ts`: a voice as one more layer, a processor last on its chain, a recording or the input as an audio part, an output); a candidate heard on a copy of the play under a key of its own. The graph's "+" on a wire keeps its list.
- Built (step 4, first round): the stage's and its pages' dynamic dropdowns are PickButtons (`listPick` in `src/app/pick.svelte.ts` lays a list of pages out as a scope of one place): what an instrument's audition and a processor's input play over, the accompaniment, the play an instrument is used in, an audio part's source, an output, the setup performed with, a kept performance, the main chain's processor, the graph's "+" on a wire. Fixed short lists (a slot's place, a transposition, a note's length) stay selects.
- Built (step 4, second round): the setups' and devices' lists of pages open Pick through `PickList` (`src/app/PickList.svelte`, a select's props over `listPick`): who leads the clock (a setup's and the app's), a route's ends, a part's preset, a range's device and presets, what must be absent, the setup a setup is a layer on, the setup checked, the soundcheck's voice, the pack composed from, a microcell's kept preset. A pick button never sits inside a `<label>`, whose click would open it again. A device's own fixed lists (its pads, its CCs, its ports and audio devices) stay selects.
- A play that does not loop and has no notes laid on its own clock (every part on a shell of its own behind its chain) now sounds its whole lap; it ended after 0.3 s (`player.ts`).
- Built (step 5): [Ctrl K on Pick](191/built-ctrl-k.png) (`src/app/GoTo.svelte`, the palette folded into it): the actions, views, tags and every page found as every add is, going to it each row's first place (a slot's `lead`), and where a stage is shown (`pickHere`, the last one shown) its play's places after it, Tab to one; what the stage offers that is no page (a device's voice, an output) goes only into the play. The play's "+" widened to Everywhere goes to the page too.
- Left: the lift of `src/ui/pick/` into cell-ui, on the owner's word. A score laid over the play (accompanying) is not offered on the stage yet: the stage has no place for it.
- Pieces in a cells repository not yet in the library are fetched as the window opens ("more from repositories"); offline it says so.
- A part's role is read from its range and drums, as `suggestionsFor` reads it; a part of cells' may give its own tags.
