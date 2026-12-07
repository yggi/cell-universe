# 075 · An effect in a recipe, and a file overwritten

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "enable saving the effect in a recipe. improve the sample editing/saving. one toggle for bump/recipe. one (green) button with name field 'new'. one button 'overwrite' (yellow when recipe, red when bump) … trimming etc. as destructive file overwrite, with safeguard (toggle first, then push the dangerous red button and confirm the final (disable-able) warning) also: finger panning and zoom in the sample waveform, touch handles for the trim markers"; questions.md's "Where a recipe keeps an effect", answered).

## Context

Since decision 071 a recording can be a voice of a cells piece, so an effect over it is cells' (decision 052); a recipe had nowhere to keep one, and the recipe's reader refuses a key it doesn't know, so a version 4 reader would misread a page that kept one.
The editor saved an edit four ways (a new recording, a bounce, a resample, the original's recipe overwritten after a question), each its own button, and never replaced a file: trimming a long take for good meant a bounce beside it and the original deleted by hand.
On a phone the waveform panned with one finger but did not zoom, and the trim's edges were thin lines a finger finds by luck.

## Decision

1. **A recipe keeps an effect, format version 5** (`Recipe.effect`, `EFFECTS`, `src/core/format/library.ts`): `effect` a map of cells' voice parameters by name (`lpf`, `lpq`, `hpf`, `distort`, `crush`, `delay`, `delaytime`, `delayfeedback`, `room`), each a number in the range the reader takes; an unknown one or one out of range a problem; in a library before version 5 a problem that says to upgrade. `migrateLibrary` writes versions 2 to 4 as 5 by the library page's `format` alone. A recipe's key (`recipeKey`) holds the effect in a fixed order, so a rendition's cache and a duplicate follow it.
2. **Cells renders it** (`effectPiece`, `effectTrimmed`, `partedRecipe`, `src/core/cells/effect.ts`; `throughEffect`, `src/web/effect.ts`): the recipe's edits (trim, reverse, fades) at the recording's own rate as 32-bit float, played once by one voice, `&rec s=sound(edit) oneshot=1 <the effect's parameters>`, the voice the whole mix, rendered in cells' worker at that rate with 4 s of tail (`EFFECT_TAIL`), the tail's silence cut (below about −80 dB, never shorter than the sound); then `normalise` and `gain`, and any rate or depth, as before. A rendition, a bounce and the editor's preview take this way; a rendition with an effect is cached by cells' tag too.
3. **The editor keeps an edit by one switch and two buttons** (`src/app/SampleEditor.svelte`): **Recipe** or **Bounce**; a title and a green **New** (a recipe beside it, a bounce into a file beside it at the rate and depth the switch shows, or, with cuts, a recording per slice: in Recipe each its own recipe over the same file, in Bounce each a file of its own, `chopBounced`, the effect over each slice); and **Overwrite**, amber for the recipe (the page's recipe replaced, its file as it was) and red for the bounce. The effect is drafted beside the other edits, a parameter switched on and dragged, a frequency by octaves.
4. **A file overwritten is asked once more, which the person may turn off** (`overwriteFile`, `src/app/edits.svelte.ts`; `overwrittenPage`, `src/core/library/editing.ts`): the red Overwrite asks first with a box, "Don't ask again" (`askOptOut`, `src/ui/dialogs.svelte.ts`), which turns this browser's setting `editor-overwrite-warning` off (Settings → Sample editor turns it on again). The page keeps every key and its prose, its file the edit bounced, its audio keys as the file says, no recipe; one change in the history, whose before holds the old file, so Undo brings it back (decision 062). Where another page plays the same file (an edit of it, decision 019), the bytes go to a file of their own beside it, `<name>-edited.wav`, and that page sounds as it did.
5. **Fingers zoom and grip** (`pinch`, `src/app/pinch.ts`; `TrimGrips.svelte`): two fingers on the waveform, spectrogram or scalogram zoom about the point between them and pan as it moves, cell-ui's own drag sitting out until both are lifted; the trim's two edges carry round grips at the waveform's foot, 44 px across on a coarse pointer, beside cell-ui's Region, which keeps its edges, keys and shade.

## Why

- **A version, not a quiet key**: a version 4 reader refuses `effect` as an edit it doesn't know, so a library that keeps one must say it is version 5; the migration is the page's `format`, as versions 3 and 4 were.
- **Cells' parameters by name, not a fragment**: the editor's controls are a handful of knobs a voice already has; a map of numbers is what a page can show and a person can edit by hand, and it says nothing cells doesn't say. A fragment named in a recipe can come when a person wants one.
- **Edits, effect, then level**: a trim and its fades shape what goes in, a filter or a room what comes out; `normalise` and `gain` last so a room's tail is levelled with the rest.
- **Recipe or bounce first, then the button**: the dangerous act is two deliberate steps, switch then red, with a question the person can turn off once they trust it; amber is a recipe replaced, which costs no bytes.
- **Undo for a file too**: the history already keeps a binary before (decision 062), so a destructive overwrite is destructive only to the folder's present.
- **A shared file kept**: an edit of a recording is the same file with its own recipe (decision 019); overwriting that file in place would change a page the person didn't touch.

## Why not the others

- **The effect applied in the browser's Web Audio**: another engine's sound, not the one a piece or a device's rendition hears; cells is the one renderer of effects here (decision 052).
- **Overwrite with no question at all**: the owner asked for a final warning; a box to turn it off keeps it from nagging.
- **Pinch and grips in cell-ui first**: they belong there (its `zoom.ts` and `edit/`), and are written here to move there as they are, as `src/ui/` waits for cell-ui's ui layer (decision 061).

## Consequences

- `src/core/format/library.test.ts`, `src/core/repositories/repository.test.ts`: an effect read and keyed in any order, refused out of range or before version 5, version 4 migrated.
- `src/core/library/editing.test.ts`: an effect written in a fixed order and read back; a file overwritten in place, or beside where it is shared.
- `src/core/cells/effect.test.ts`: the piece written; a low-pass darker and as long as the sound; a room ringing past it.
- `src/app/pinch.test.ts`, `src/ui/dialogs.test.ts`: a pinch's view; the box's answer.
- `tools/editor/e2e.mjs`: two fingers zooming, a grip dragged, a low-pass heard, New and both Overwrites, the question refused, then ticked off, Ctrl Z bringing the file back, the next overwrite unasked, two cuts in Bounce making three files.
- Decision 019's "overwriting the original's recipe is asked" is now the amber button, unasked, with Undo; a file is what is asked for.
