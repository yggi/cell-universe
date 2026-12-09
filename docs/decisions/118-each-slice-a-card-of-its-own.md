# 118 · Each slice a card of its own, its steps and its keeping on it

**Date:** 2026-12-09 · **Status:** proposed (the owner, 2026-12-09, from a tablet: "ui is taking too much space, squeezing waveform"; "play feels sloppy. playhead appears about 200ms in"; "there is always a slice card; each slice card shows its changes as an editable sequence; … offers common next actions at the bottom of its changes list (pills like in the effect-tab): chop, trim, fade-in, fade-out, normalize; there is a ...more button to select all possible operations; … the edit/effect/change tab-view goes away, also the global bottom bar, its actions appear per slice; … make the offered operations smart, trim silent start, chop into 3; all slice cards fill the width and each slice card gently tries to align with its slice"; "narrow top toolbar; goal: waveform between a quarter and a third of the modal height") · Supersedes [082](082-the-editor-held-in-view-its-cuts-named-by-sound.md)'s tabs and foot and [092](092-the-editor-and-the-recorder-one-workbench.md)'s panel and foot for the editor · Builds on [100](100-marks-sections-and-rails.md), [104](104-one-hull-of-locked-edges-and-points.md) and [110](110-playing-trimming-and-keeping-slices.md)

## Context

On a tablet the editor's sheet gave its waveform about a seventh of its height: a row of tools, the slices' strip, a panel of three tabs (Edit, Effect, Changes) and a foot that played and kept each took a fixed share.
What a slice did was spread over the tabs, and every edit but the trim and the hull was the whole recording's, so a chop's slices could not differ.
A tap on Play rendered the recipe and decoded it before the sound started, on the page's thread, longer the longer the take.

## Decision

1. **One narrow row of tools, in the sheet's head**: its length and what changed (with Reset), Fit, Zoom, Marks, Channels, the picture under the waveform, Original, Loop, Keys, Settings, and Keep all while there are slices; icons where words would not fit.
2. **The pictures are a fixed share of the sheet**: the waveform a little under a third of it (`31cqh`, between 7 rem and 22 rem), the picture under it about a seventh, the rails and the strip as they were; the cards take what is left.
3. **There is always a card**: one for each section that is on, the one slice too, its name the new recording's title; none only when every section is dead, which the strip says.
4. **A card holds all of its slice**: its play (a stop while it plays), name, toggle (while there are more), length, peak, pitch and tags; then what it does, step by step in the order its recipe applies it (channels, its stretch, fades with their curves, its shape, de-click, gain, reverse, normalise, each effect's parameter), each set where it stands (a slider, or fields unfolded by a tap) and taken off by its ×, those that differ from what is kept marked; then what it might do next as pills; then how it is kept.
5. **What a slice does is its own**: a section carries its slice's gain, reverse, normalise, effect, fade curves and de-click (`Section.own`, `SliceOwn`, `withOwn`, `src/core/library/sections.ts`), kept by both halves of a chop, by the slice that stays on a merge, by a trim widened, and laid into each slice's recipe (`sliceRecipes`) or the one edit (`editedRecipe`); channels stay the recording's. The library's format is unchanged: a recipe is what it was.
6. **The pills are what its sound suggests**: a chop at its hits ("Chop into 3") or in half, its silence trimmed ("Trim silent start", "Trim silent end", "Trim silence") or a trim by hand, a fade in and out (a tenth of it, at most 50 ms), a de-click where its ends start or stop loud, "Normalise +N dB" by its peak; "More" turns the card to every step, grouped (Edit, Chop, Every slice, Effect, Kept as), in place, so nothing hangs over a card that scrolls.
7. **Each card keeps its own slice**: New makes that slice alone with its name and ticked tags, as a recipe or a bounce (one switch for all, compact on a chopped card); Overwrite only while it is the only slice; Keep all in the head makes every slice at once with one Undo, as before.
8. **The cards fill the row under their slices**: each card's edges halfway between its slice and the next, as the view shows them, no card under its least (168 px); a chop in halves keeps each card under its half, a slice zoomed to gets the room; short of room the cards keep their least and the row scrolls (`SliceCards`' `spans`, `src/ui/`).
9. **What plays is ready before the tap**: each card's recipe rendered (an effect by cells) and decoded a moment after the edit rests, kept by its recipe and rate while the page is open (32 at most), so a tap starts the sound with nothing awaited (`playBuffer`, `bufferOf`, `src/app/audio.ts`), and the playhead stands at the start from the tap until the sound takes it over.

## Consequences

- Tap to sound measured in Chromium at 5 to 12 ms on a prepared slice, against 16 to 32 ms before on a two-second take, the old cost growing with the take; the playhead shows in the frame the tap lands in either way.
- The waveform measured at 29 % of an iPad's sheet, landscape and portrait, against about 15 % before.
- The editor's end-to-end run checks the share, the one card, the offers, a step from More, each card under its slice, a gain on one slice carried by both halves of its chop, and Keep all in Bounce (`tools/editor/e2e.mjs`).
- The recorder's cards are as they were: without `spans` or a `body`, `SliceCards` lays them out as before.
- A step's place in the list is the recipe's order, not the person's: the renderer applies a recipe in one fixed order, so the sequence is edited in place, not reordered; an ordered list of operations would change the format and is not proposed here.
