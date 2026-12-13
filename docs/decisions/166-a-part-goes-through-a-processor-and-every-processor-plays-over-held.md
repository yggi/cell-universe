# 166 · A part goes through a processor, and every processor plays over what is held

**Date:** 2026-12-13 · **Status:** accepted, built (the owner, 2026-12-13, on decision 162's next steps: "go ahead. format change accepted") · Builds on [059](059-event-processors-written-in-cells.md), [069](069-a-score-performed-part-by-part.md), [133](133-a-setups-patch-chains-through-pages-of-cells.md) and [162](162-engines-bring-pages-and-the-seed-is-a-default-set.md); amends 059 and 133

## Context

A processor of cells was written over one of two inputs: a score's stand-in `&in` (decision 059) or the keys held, `&held` (decision 133).
A `&in` processor ran only over a score, and a `&held` one only on the keys, so half of the processors were missing from each place.
On the keys and in a setup's chain, a processor's page only gave the first fragment its piece named (`held_arp`), not its own piece. A processor written out in full, like the seed's sequence, could not be played by hand at all.
A performance put each part on a voice, but nothing could stand between a part and its voice.

## Decision

- **Every processor of cells plays over what is held**, whichever input it names:
  - Over a score, cells' import already names the score's harmony `&held`. A `&held` processor reads it as it is named, and its own stand-in `&held`, `&heldLevel` and `&bar` give way (`processorPiece`). A `&in` processor reads it renamed, as before.
  - On the keys and in a chain, the keys held are its input (`throughPiece`). A stand-in `&in` or `&held` becomes the keys held, and `&inLevel` becomes `&heldLevel`. Its voice (`&lead s=saw loop=C4`) becomes the chosen instrument, named as the hands' voice so its knobs turn. Its clock goes round and round. A step begun again at each chord struck (`%&in`) runs on.
  - The hands open a processor's page by its name. An instrument's "Its keys play" lists every processor of cells. A processor's page offers "Play it on" whatever it plays over, and Over and Save as a score. A setup's chain passes the processor's page as it is.
  - A piece with neither a voice nor a fragment plays note for note, and its page says why.
- **A part goes through a processor** (the format, version 7 kept): a performance's voice may have `through`, a link to a processor of events (an arpeggiator, a step sequencer, or one of cells). Its part's notes are run through it before they reach the voice, on the device or in cells, and are rendered and recorded the same way. A reader that doesn't know the key passes it by. A score's text isn't played live while a part goes through a processor (`scoreText`'s reason: "a part goes through a processor"). It is played from its notes, as a loop or a transposition is.
- **Where**: on the score's Perform, a pitched part's voice line has "through", a choice of every processor of events but a performance.

## Why

- **One input, two sources**: the keys held and a score's chords are the same thing to a processor, and cells' own import already says so, so a processor is written once and plays everywhere.
- **A processor's whole piece, not its first fragment**: what its page plays alone is what the keys play through it.
- **A link, not a copy**: a part goes through the processor's page as it is now, as a voice is an instrument's page.

## Next

- A part through a processor played live from the score's text, the processor's piece joined to the score's (its `&held` the part's own line).
- A processor's page listing the performances that put a part through it.
