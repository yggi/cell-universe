# 206 · Whole plays sent to a device

**Date:** 2026-12-23 · **Status:** accepted, built (the owner approved [protocell's plan](https://claude.ai/artifact/4BFxsFaUsp9WqEWcv6qX8C), whose fifth step this is: "go ahead with protocell, as recommended"; the notes as a list, in 2 below, are a change from it and proposed) · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [184](184-parts-chains-and-the-mix.md), [192](192-cells-pieces-sent-to-a-device.md) and [196](196-a-device-is-a-stage.md)

## Context

protocell plays instruments of cells sent to it, by its keys, its pins, a sequence of steps or a computer's notes.
A piece of several parts needed this app open to play it.

## Decision

1. **A play's page is sent whole**, by _Send to a device_ on it or from the device's Instruments page: every part heard on an instrument of cells, up to as many as the device plays at once (four).
2. **Its notes go as a list, not as cells' bytecode.** They are worked out here: through the play's and the part's processors of events, moved, swung, timed at the play's tempo. Each part brings its instrument's bytecode, its knobs and its strip's level.
3. **What isn't in it is said before it is sent**: voices of other devices and this browser, live parts, effects, panning, knobs' moves. Muted parts are left out. Parts of the same instrument, knobs and level are joined into one.
4. **It is refused with why** where the device can't play it: more parts than it plays at once, an instrument it can't read or that plays a recording, or a play larger than a slot (16 KB, some 3000 notes).
5. **It is written as a piece is** (decision 192): asked first, what the slot held read back and kept in the library, its Undo; in slots of its own the device's manifest names (`cells.wholes`).
6. **It is chosen and started here or there**: chosen by the control the manifest names, started by the device's clock. _Leave the play_ gives the channels their own instruments again.
7. **The play as saved is what is sent**; changes still open are said not to be in it.

## Why

- A part of 240 notes as a piece of cells held 482 KB while it played, one of 655 notes 1.4 MB (microcell's interpreter, measured on a computer); the device has about 1.2 MB for all four. A list costs 4 to 5 bytes a note and needs no planning.
- A list loses what a score does to its instrument as it plays (a sweep, a bend). A device that plays cells' own pieces could take those later beside this.
- Times are laid by the clock's seconds, so a score that changes its tempo keeps its notes where they were, on one tempo the device's clock can be turned from.

## Consequences

- Built: `src/core/devices/microcell/plays.ts` (the bytes, both ways), `playOnCells` in `src/app/perform.svelte.ts`, `src/app/drivers/microcell/plays.ts`, `slots.svelte.ts` and `Slots.svelte`.
- The bytes are held to the firmware's: `fixtures/microcell/cells-play.txt` is a play microcell's own native test writes (`test/test_cells_play/play.txt`), read and written here byte for byte. A change to them changes that file in both repositories.
- A kept play is a file of format `cells-play`: it goes back to a device, and isn't a play of the library again.
- A switch of 14 bits was known as off once it was set on (`clampTo`): the clock's Play among them. It is known as on now.
- A drum its kit lacks, which cells lends from its own kit here, stays silent there.
- Run against protocell's model, and a play of 1400 notes written here through the firmware's own reader and player on a computer; not on a unit yet.
