# 202 · Inputs of a part

**Date:** 2026-12-23 · **Status:** proposed, built (the owner, 2026-12-23: "a stages input tablecell should have an add (+) button, just like the others. a score or part is an input, the computers keys are a controller in the input, moving dynamically with the selected track, a controller from a device is an input. this relation should also appear in the stange / flow graph") · Builds on [182](182-this-computers-surface-a-controller.md), [184](184-parts-chains-and-the-mix.md), [186](186-format-9-stages-with-their-own-values.md), [189](189-the-stage-as-a-graph.md), [191](191-one-pick-for-every-add.md) and [200](200-set-at-a-nodes-face.md)

## Context

A part's input was said and never set: a score's part showed its notes, a live part the one source it was made with.
A controller such as protocell's pins could be given a part of its own from "+ part" and nothing else, and what it played was not drawn beside the score.
The library's format has held a controller played into a score's part since version 9 (decision 186), and nothing played or showed it.

## Decision

1. **Every part has inputs, and its Input cell a "+"** like the rows under it, through the one pick window (`input:<part>`, `input-of:<live part>` in `src/core/find/scope.ts`).
2. **A part of the score is played by its notes, by this computer's keys while it is chosen, and by the controllers put on it.** The keys are an input that moves with the part chosen: shown on it, never kept.
3. **A controller put on a part plays that part alone**, whichever is chosen; one put on none plays the part chosen, as before. It is heard while the stage is open and while the play plays, on a live shell of its own (`src/app/part-inputs.svelte.ts`), through the part's first processor of events and its transposition as the keys by hand are.
4. **A live part may have several inputs**, a part of the score among them: picked there, that part plays on the live part's instrument in place of its own, the live part's controllers its own from then on. The score taken off a part its controllers play makes it a live part again.
5. **The graphs draw it**: a controller is one node however many parts it plays, wired into each past the score's split and the play's own events; its face, and the score's, hold the same inputs as the table. A device's Flow draws the controllers its setup's live parts play into it, on their channels.
6. **Kept in the format as it is, no new version** ([format.md](../format.md)). A controller of a score's part is an entry with `part` and `from` and no `chain`. A live part's further input is a live part whole, its chain the same and its name the first's with ` + 2`, ` + 3`: a reader that knows nothing of it plays it all the same and shows a part each.
7. **A device is listened to on the port its notes come on** (decision 164), live parts' too: a microcell device's keys and pins come on its music port, which its live parts didn't hear.
8. **A live part straight into a device's voice plays it** on the voice's channel: in a play it was no chain and stayed silent, where a setup's patch sent its notes. And a MIDI score whose drums are off or on a device plays from its notes, as decision 187 meant it to: its cells player took `off` on the kit's line, which cells refuses, and the play didn't start.

## Why

- **An entry whole rather than a list of sources**: a list, or a further entry without its chain, would be dropped by a reader of version 13, or left out of a setup's patch when it is edited there.
- **A shell each**: the pins on the drums and the keys on a lead sound at once; the one shell the keys share would close the other's at every change.

## Limits

- A controller's notes are passed on, its pressure and controls aren't; those turn knobs as learned (decision 129).
- A part of the score on several voices is played by hand on its first; the score can be taken off a part of one voice only.
- A ministage's input stays the page's to choose (decision 190).
- This computer's keys follow the parts of the score; on a live part they are an input put there.
