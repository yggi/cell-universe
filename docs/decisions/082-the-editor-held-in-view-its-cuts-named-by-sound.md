# 082 · The sample editor held in view, its cuts named by their sound

**Date:** 2026-12-07 · **Status:** proposed, its cuts and dead bands superseded by [100](100-marks-sections-and-rails.md), its tabs and foot by [120](120-each-slice-a-card-of-its-own.md) (the owner, 2026-12-07: "the modal should not scroll, hero actions (save etc) should be always visible; clearly show what has changed and would be saved; context info in the waveform viewer, marker timestamps on the drag handles, slice length and other per-slice info; combined trim/chop mode, chop markers can be added and widened to a 'deadband' block, smart name-per chop-section, suggested tags etc as a legend below; advanced practical workflows, e.g. chop and normalize each slice; keep it tight and organized, deeper functionality on tabbed sub views, drop-downs, popups; touch and mouse, prepare for control via midi") · Amends [019](019-edits-on-a-clone.md)'s chop, [075](075-an-effect-in-a-recipe-and-a-file-overwritten.md)'s sheet and [079](079-a-picture-small-on-its-page-and-large-on-a-tap.md)'s sheet

## Context

The editor's sheet (decision 079) stacked the tools, two pictures, the transport, the fields, the effect and the keeping, so on a laptop New and Overwrite were a scroll away and on a phone two.
What an edit changed was told only by the Reset button's presence and a few words on the page; what saving made was a sentence under the buttons.
Trim and Chop were two modes, a cut only a line, the slices numbered `<title> 1`, `<title> 2` and nothing said of each, and the picture showed no time on its handles.

## Decision

1. **The sheet does not scroll** (`Expand`'s `fill`): the tools along its top, the pictures taking what is left, the slices' legend when there are cuts, one panel of four tabs (Edit, Slices, Effect, Changes) a fixed height that scrolls inside itself, and the keeping at its foot, always in view: Play, Original and Stop, what the edit does, Recipe or Bounce (its rate and depth in a small menu), the title, New and Overwrite.
2. **What changed is shown where it is and in one list**: the sheet's head says how many changes and slices, a dot marks each changed field, and the Changes tab lists each edit before and after in words (`recipeChanges`), each put back alone, with what New and Overwrite would make, every slice's title and tags named.
3. **Trim and chop are one**: the trim's grips and the cuts are on the picture together; a cut is placed by C, a double click, Cut or Place and a tap, and its foot's grip widens it into a dead band, a stretch left out of every slice (`Cut = number | [from, to]`, `slices`), its edges then dragged and its body moved.
4. **The picture says its numbers**: each handle's time at its foot, a dead band's width in it, and along the top each slice's number, title and length, tapped to hear it.
5. **Each slice is measured and named by its sound** (`src/core/audio/slicing.ts`): its length, peak and the tags decision 033 suggests, its title `<title> <n> <word>` where its sound gives a word (kick, snare, hat, a note, hit); the legend under the pictures holds each one's title to change, its tags to tick (what it is ticked first), and whether it is kept; a chop writes each slice's title and ticked tags on its page.
6. **Practical steps are one press**: cuts at hits (by a sensitivity) or in 2 to 16 equal slices, snapped to zero crossings, each slice's silence left out as dead bands, each slice normalised or de-clicked (2 ms in, 8 ms out) on its own, and a Chop menu of these together.
7. **The editor's commands are named** (`src/app/editor/commands.ts`): each an id, a label and its keys, run by the keyboard while the sheet is open and by `runEditorCommand` for a MIDI binding to come, a value 0 to 1 for a knob's, a pad's note a slice from 36 up.

## Why

- **The keeping is what the sheet is for**: a person edits to keep something, so the buttons that keep it never leave the screen, and the pictures, not the controls, grow with it.
- **Nothing kept unseen**: a save writes pages; the person reads what they will be before they are.
- **A dead band is how a loop is chopped by hand**: the breath, the tail or the click between two hits belongs to neither.
- **A name from the sound is a better first guess than a number**, and the person changes it in place.
- **Named commands first**: a MIDI binding needs something to bind to, and the keyboard proves each one works.

## Why not the others

- **A longer sheet with a sticky foot**: the pictures would still be pushed off a phone, and the fields still a scroll away.
- **Cuts as a list of ranges in the format**: a chop is a set of pages, each with its own recipe; the cuts are the editor's, never kept.
- **Tags put on every slice without asking**: decision 033 holds; a suggestion is ticked, not written.
- **MIDI bound now**: which control plays a slice is the person's map, as the drums' is (decision 070); it waits on how a learned control reaches the app's views.

## Consequences

- `src/core/audio/slicing.test.ts`, `src/core/library/recipe-changes.test.ts` and `editing.test.ts` hold the cuts, the dead bands, each slice's measures and title, and the changes in words.
- `node tools/editor/e2e.mjs` checks the sheet does not scroll with New in view and its head's count, places two cuts by Place, sees three slices measured in the legend and titled from the recording, widens a cut into a dead band by its foot, and chops by its titles; `tools/page/e2e.mjs` and `tools/record/e2e.mjs` choose the picture under the waveform from its menu.
- A MIDI binding to the editor's commands is to come.
