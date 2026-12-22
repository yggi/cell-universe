# 197 · Sends in plays

**Date:** 2026-12-22 · **Status:** accepted (the owner, 2026-12-22, asked whether to add sends to plays, which changes the library's format: "Yes, sends in plays") · Builds on [180](180-audio-played-live-through-a-processor-of-cells.md), [184](184-parts-chains-and-the-mix.md), [193](193-groups-a-split-its-parts-and-a-join.md) and [196](196-a-device-is-a-stage.md)

## Context

A device's stage has shared effects: Circuit Tracks' parts each send an amount to one reverb and one delay (decision 196).
A play had none: an echo stood on one part, or on a group of them all at once, so four parts with an echo each took four echoes, and how much each went through it was set in four places.
A send crosses between parts, so it is no group (decision 193's follow-up): it is a tap by name.

## Decision

1. **A play's mix holds effects its parts share** (`mix.effects`): each a name, 1 to 3 stages of audio, and how it comes back, its level, pan and mute.
   At most four: a rack's two and room for two more, each a player of its own.
2. **A strip says how much of its part goes to each** (`sends`, a map by the effect's name, 0 to 1), after its processors, its level, its pan and its mute, as most desks' post-fader sends: a part turned down is turned down in the echo too.
3. **It comes back into the mixer** beside the parts, before the main chain, and is not sent on to another effect.
4. **An effect brings back the effect alone.** A processor's control called `dry` is set to 0 as it is put on a shared effect, since the part is already heard; the seed's Tape echo has one now (seed 24).
   One with no such control plays what it plays: a Compressor shared is parallel compression.
5. **It is heard in time.** A part that sends begins early, and what it sends is held back by as much less what the effect adds, so the effect's sound meets the part's.
   A live input is not held back: its effect is late by what the effect adds.
6. **An amount, a level, a pan and a mute move as it plays**, over 15 ms, with nothing played again; an effect added, or a part's first send, plays it again from where it is.
7. **Solo doesn't silence an effect**: the soloed part's echo is heard with it, and nothing of a part that isn't heard is sent.
8. **It is version 13 of the library's format**: a reader of version 12 writes a play whole from what it reads, so it would drop both.
   No page of version 12 changes, the library's own aside.

## Consequences

- The rack has an Effects row over Master and a knob an effect on each strip; the graph draws each effect between the mixer and what it comes back into, a row a part with its amount.
- Only what this computer mixes can be sent: instruments of cells and audio parts. A device's or this browser's voices have no such knob, and a play that says one sends says it isn't heard.
- A part in a group sends past the group, so the group's level and processors don't reach what its parts send.
- A render has no effects in it, as it has no other processor.
- In cells a level on a reference to an input is that input's everywhere it is read, so the Tape echo hears its input twice, once for the tape and once as `dry`; a test holds the echo the same with `dry` at 0.
- The seed has a Reverb: cells' `room` always lets its input through, so the same input is played once more and taken off (`&less * -1`), which leaves the room alone, no click of the input over a thousandth of it; `dry` is a third voice. No word of cells' own was needed.
- Measured in Chromium (`tools/sends/e2e.mjs`): the band's drums sent whole to an open Filter are 5.6 dB louder than alone, near the 6 dB of the same sound twice at once.

## Follow-ups

- A group's own sends, and a sidechain, which is a tap into a processor's second input.
