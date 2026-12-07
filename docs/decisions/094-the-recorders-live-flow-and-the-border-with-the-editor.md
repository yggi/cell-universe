# 094 · The recorders' live flow, and the border with the editor

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "do the same pass on the background recorder, bring it into the shared framework. get everything ready to be moved to cells-ui … record view waveform: high speed oscilloscope current activity at the right, flowing left into the logarithmically-compressed kept slices and rolling buffer waveform history. level meter moves to the very right, so the flow is consistent") · Builds on [061](061-a-ui-layer-staged-for-cell-ui.md), [084](084-a-hull-a-mix-and-names-suggested.md), [088](088-a-recipes-channels-and-recording-in-the-background.md), [089](089-grey-a-chromatic-hairline-and-the-home-a-control-room.md), [090](090-the-sample-recorder-one-sheet-over-a-rolling-buffer.md) and [092](092-the-editor-and-the-recorder-one-workbench.md)

## Context

After decision 092 the sample recorder showed three pictures of one signal.
Cell-ui's meter stood at the left, the rolling buffer's waveform in the middle, and a scope or a spectrum under it.
Each picture had its own scale, and the trigger was a mark on the meter alone.
So the eye read the newest sound at the meter, then at the buffer's right edge, then under it.

The background recorder (decision 088) was still a list in the audio tab, with a bar a channel and no history.

The slice cards and the command machinery were the app's, though nothing in them knew the app.

The recorder's slices had no names or tags until they were kept, and Edit opened only the last take.
That left the line between recording and editing unclear.

The editor's picture select sized itself to "Waveform alone" and took a third of a phone's toolbar.

## Decision

1. **One flow, right to left** (`src/ui/LiveFlow.svelte`).
   - At the right, a fast scope shows the input's last 40 ms.
   - It flows left into the rolling buffer's history, compressed by the log of age (`levels.ts`'s `xOfAge`, a knee of 0.25 s).
   - The last second takes about a third of a 30 s span, and the oldest is still in view.
   - The slices lie over the history in their standings, and the take under way is shaded red.
   - The meter sits at the far right, so everything moves one way: arriving at the right, ageing to the left.
2. **Levels are drawn by their decibels, mirrored about the middle.**
   - The floor (−60 dBFS) is the middle line and full scale is the edges.
   - So the trigger is one line across the scope, the history and the meter, dragged from any of them.
   - It is rounded to 1 dB, and its handle is a slider moved by the arrows.
3. **One meter for every live picture** (`src/ui/meter.ts`).
   - It runs blue (`--cell-ui-cool`, silent, below −48 dB), green (good), amber (look, from −12 dB) and red (from −3 dB).
   - A peak is held as a line for 1.5 s.
   - It shows a dB readout and one clip latch that says whether the input clipped or only the gain did.
   - These are verdicts (decision 089), in the meter alone; the history stays grey.
4. **The background recorder in the same workbench** (`src/app/side/BackgroundRecord.svelte`).
   - In the audio tab its peek is the meters and the clock, its controls beside it.
   - Large, each channel of each input is a lane of its last minute, flowing left into its meter (`src/ui/LevelLanes.svelte`).
   - The lanes are kept at ten peaks a second and named by the driver's tracks. One readout and one clip serve them all, the clip naming the lanes that clipped.
   - Its tabs are Inputs and Left. Its foot shows the clock and the room on the left, and Keep and Record or Stop on the right.
   - Its commands are R and K.
5. **Ready for cell-ui.** These are the ui layer's, importing nothing but Svelte and themselves:
   - the slice cards (`src/ui/SliceCards.svelte`), with a facts type of their own and a placeholder for a name not yet given;
   - the command machinery (`src/ui/commands.ts`, a surface's `Reach` in place of the app's registry);
   - a `Choice` of one among a few;
   - the glyphs the cards and feet use (play, stop, record, keep, edit).

   The app keeps its surfaces and their command lists in `src/app/commands.ts`.

6. **Named and tagged while still in the buffer.**
   - Each slice that has ended, 10 s or shorter, is measured once from the rolling buffer, one at a time.
   - Its peak, its pitch, the word for its sound and the tags it suggests all come from decision 084's engine.
   - The card offers the word as its name until the person types one, and the suggested tags to tick.
   - A slice kept by hand, armed or by Edit becomes a page:
     - its title is the person's name, else the take's time and the word;
     - its tags are `recorded` and those ticked.
7. **The border: the recorder keeps, the editor changes what was kept.**
   - Edit (E) sits beside Keep. It keeps the slice chosen and opens its page with the sample editor's sheet open (`src/app/editor/open.svelte.ts`).
   - A slice already kept opens at once; with none chosen, the last take opens.
   - Opening and closing the input moved into the actions (I).
   - The pictures under the flow are a `Choice` (Spectrum, Waterfall, Tuner, none), as the editor's are. On a phone they show a short word.
8. **Overdub, the way back, is designed here and built later** ([cell-universe#138](https://github.com/yggi/cell-universe/issues/138)).
   - From the editor, Overdub hands the recording to the recorder as its bed.
   - The bed plays to the output while a direct take runs, and the take is aligned to the bed's first frame by the output-to-input latency.
   - Both are kept as a multitrack (decision 084): the bed by its link, the take a new recording.
   - It waits on measuring that latency, which nothing here does yet.

## Why

- **One direction of time and one scale for level.** These make the trigger, the meter and the slices one picture: a sound arrives at the right, crosses the line or doesn't, and leaves as a slice.
  - Three pictures each with its own scale made the person compare instead of look.
- **The log of age keeps the last second wide enough to see a transient** and still shows what is about to be let go, which a linear 30 s picture gives a few pixels.
- **The meter's colours are its own.** Everything else stays grey, so colour remains a verdict (decision 089); blue for silence is the one colour that says "nothing is coming".
- **The border by what each does** keeps the recorder from growing an editor's tools and the editor from capturing: the recorder chooses and keeps, the editor shapes.
  - Edit beside Keep makes the hand-over one press, and naming in the card means a kept slice arrives in the library already called what it is.
- **Moving what knows no app into `src/ui/` now** keeps cell-ui#26's move mechanical: `tools/ui.test.ts` holds each file to Svelte, its own files and its tokens.

## Consequences

- Cell-ui's `LevelMeter` is no longer used by the recorder. Its gain is the Trigger tab's, and its clip is the flow's.
- The recorder's scope picture is gone from the choice, since the flow's right end is a scope.
- The editor's sheet opens on the recorder's ask and stays open as its page is read again. It no longer closes when its page is written; only another page closes it.
- `tools/sampler/e2e.mjs` names and tags a slice on its card and keeps it by Edit, checking the editor opens on it. `tools/background/e2e.mjs` opens the lanes large and checks a lane each channel and a readout in dB. The record, editor, page and settings runs choose the picture from the `Choice`.
