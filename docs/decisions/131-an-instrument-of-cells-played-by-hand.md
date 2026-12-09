# 131 · An instrument of cells played by hand, and through an arpeggiator

**Date:** 2026-12-09 · **Status:** proposed, built (the owner on #202: "a piano to play it"; on #158: the arpeggiator "live from keys"; cells pinned at e4fd566, its decisions 128 and 129) · Builds on [105](105-instruments-of-cells-with-knobs-and-pieces-performed-on-them.md), [114](114-a-performance-played-live-on-cells-shell.md), [122](122-an-instrument-is-played-from-its-page.md), [123](123-an-instrument-plays-once-its-preconditions-hold.md) and [125](125-an-instruments-keys-auto-play-its-audition.md)

## Context

An instrument of cells' keys only showed what its auto-play sounded: cells' live player took a whole piece, never a key.
cells now presses keys into a voice of the loaded piece, note for note with no compile, 16 held a voice, at a ring for hands of 1536 frames (its decision 129), and writes the keys held as `&held` for a line that reads them, its seed library's arpeggiator `held_arp` among them (its decision 128).

## Decision

1. **Its keys are played by hand** (`src/app/hands.svelte.ts`): the first key struck opens cells' live shell at the ring for hands (`HANDS_RING`), the instrument loaded alone, and each key is pressed into it and let go as it is (`press`, `release`); the shell is the page's while it shows, and closes as it goes.
2. **The piece it plays in** (`handsPiece`, `src/core/cells/hands.ts`): a pitched instrument is `v1Voice` at `loop=C4` under a line that rests, so a key is the semitones from C4 that cells takes (a MIDI key less 60) and sounds at a performance's level in the mix (.25); a kit is its members, each a pad by the General MIDI note it answers to (`kitNotes`), pressed by name; a note no member answers is passed by.
3. **Its knobs turn the keys held**: a knob cells moves live is moved in place, any other loads the piece anew with the keys held on.
4. **Its keys may go through cells' arpeggiator** (_Its keys play: through the arpeggiator_, a pitched instrument's): the keys held, in the order struck, written as `&held` (`withHeldNotes`) and loaded at each key struck or let go, `held_arp` playing the instrument over them, a sixteenth each; none held, it rests.
5. **A keyboard or a device's pads play it too**: a note heard on any MIDI input while the page shows is struck on its keys; only listened to, nothing sent.
6. **How long a key waits is shown** under the keys (`data-waited`), the frame the shell says it sounds from against when it was struck.

## Consequences

- A key struck is heard 26 ms later in headless Chromium (the seed end to end, the saw bass and the kit), and the arpeggiator takes the keys held 35 ms after a key is struck.
- The arpeggiator starts on cells' count, not on the key struck, and carries no velocity: what an arpeggiator lacks is yggi/cells#1066.
- A take of what was played by hand, and a setup's chain (a controller's notes through a processor to an instrument, #202 rung 5), wait: the chain is a format change.
- The seed's built-in arpeggiator (decision 050) stays until yggi/cells#1066 makes `held_arp` play as it does.
