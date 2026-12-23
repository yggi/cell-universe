# 201 · Open changes, kept on a page or as a layer

**Date:** 2026-12-23 · **Status:** accepted, built (the owner, 2026-12-23: one element for changes, "a flexible, reusable 'page-changed' mechanism with UI components", "one global 'ephemeral changes' list", kept "as a (setup) layer" like "cherry-picking changes for a git commit"; the proposal's questions answered, "format change accepted, go ahead") · Builds on [168](168-setups-in-layers-with-absences-and-ranges.md), [185](185-one-stage-for-every-page-that-plays.md) and [189](189-the-stage-as-a-graph.md)

## Context

Five pages kept and reverted their changes five ways: a stage, a score's notes, a pattern's steps, a mix and a cells text.
The tree marked only a stage's, from a list of its own (`unsaved.svelte.ts`).
What was changed across pages could be seen nowhere at once, kept only page by page, and never together as a setup.

## Decision

1. **A page says its draft, nothing more**: what it saved, what it holds now, how to set the one and write the other (`src/app/drafts.svelte.ts`, `drafts.say(key, draft)`); a page may have several (its stage, its notes).
2. **Changes are read, never kept**: `src/core/changes/` finds each change at its path from the two (`diff`), and keeps (`apply`) or reverts (`unapply`) only the picked, as `git add -p` does; a performance's said by `performanceChangeLabel`.
3. **One element draws a page's**: `src/ui/changes/ChangesBar`, fed from its draft; the tree marks a page with any draft open.
4. **One list draws every page's** ([open-changes.png](201/open-changes.png)): ticked, then kept each on its page or as a layer, or reverted; kept in the browser until kept or reverted.
5. **The tree's ▶ plays a page as saved**, on its own voices, whatever is open on it.
6. **The current setup's stage is every stage playing now**, a tree each joined at the mix ([global-stage.png](201/global-stage.png)); two stages on one device's voice are said, and drawn as a second edge into it in both.
7. **A layer keeps changes as overrides** ([layer.png](201/layer.png)), format 14: a setup's `changes:` by page and path and `stage:` the pages it arms; the pages themselves stay as saved; what its stage needs (devices, paths) is read from it, never written, and matched as a setup is; a change whose page moved under it is a conflict, its value still winning.
8. **A text score keeps its text with processors** once cells writes a processor over a voice ([yggi/cells#1286](https://github.com/yggi/cells/issues/1286)).

The shape: [engine.png](201/engine.png).

## Why not the others

- **Each page its own Keep and Revert**: five ways for one act, and no list across them.
- **A layer as copies of the pages it changes**: more pages, and unloading it would leave them; overrides go with it.
- **Changes kept as an edit history**: what moved is the difference between two states, read whenever asked; a history would be a second truth beside them.

## Consequences

- `unsaved.svelte.ts` is gone: the tree reads the drafts.
- A draft holds plain data: a page's changes are what its frontmatter would say.
- Built: step 1 (drafts, `core/changes`, every page's bar fed from them); step 2 (`OpenChanges` in `src/ui/changes/`, opened from the bar's count, `OpenChangesPane.svelte`; drafts, a step edit, a cells text and a mix kept in this browser till kept or reverted, a closed page's listed to be opened); step 3 (the tree's ▶ on a score plays it as saved, under its stage's Play as saved key, `hearing.svelte.ts`, and says its tree on the current setup's stage as it plays, though no stage of it is open: `src/app/stage/saved-stage.ts`, whose voice an open stage draws too, #466); every editor's edit an open change of its page, held in this browser till kept or reverted: a recording's recipe (`SampleEditor`), a pack's slots (`Composer`), a template's controls (`TemplatePage`); what a device holds, edited live, listed alone, kept and reverted in its editor, the list sending nothing to a device (a draft with no `set`: the Circuit Tracks' working memory, a microcell engine's program; the owner's choice, #466); step 4 (the current setup's stage, `ComputerStage.svelte`, joins what plays now, `stage-now.svelte.ts` and core `stageNowOf`; a score plays on once its page is closed; two trees on one device meet on its node); step 5 (format 14's `changes:` and `stage:`, read, folded by key and written by `src/core/setups/`; `overlaid` in `src/core/changes/` reads a layer's values over a page's stage or mix while its setup is loaded; Keep as a layer in the open changes saves a setup on the one loaded and loads it, `setups.keepLayer`; a stage under it says so, each conflict with Take the page's, `setups.takePage`; a setup's Overview lists what it changes, each armed play with Play under it and its needs, core `needsOf` over its pages with the layer's values laid on, `savedNeedsOf`, `SetupLayer.svelte`).
- A layer keeps a play's stage and a mix alone: notes, steps and a cells text are kept on their pages.
- Step 6 built from cells v0.41.0 (cells#1286, its decision 148): a score of cells whose parts go through processors of events plays its own text still, each processor written on its voice's line as `through`, the play's transposition first and a voice's last (`throughsOf` in `perform.svelte.ts`); their texts handed to cells as pages under `#through/` (`throughPage`, `pagesResolver` in `src/core/cells/cells.ts`). A part of drums, a part split over its voices, a group, a sequencer of steps or a processor run here still plays from its notes, and says why.
