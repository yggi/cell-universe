# 141 · A voice takes one head of an instrument of several; a performance's parts fold, and one set of keys plays a part

**Date:** 2026-12-12 · **Status:** accepted (the owner, 2026-12-12: "42wales does not play"; "the score/performance view should have all sliders for all instruments, allow to audition individual instruments … one keyboard … details/summary for the parts")

## Context

cells' instruments for its pieces (yggi/cells#1129) include instruments of several heads: `synthfx` is `&riser, &siren`, a kit with knobs (`drumkit`, `wales_kit`) names its drums as heads.
A performance wrote each voice `&v5Voice loop=C4 from seed_synthfx`, which cells refuses (`&v5Voice is not a head`), and took a kit's members only from a collection, so a drum a kit with knobs lacks (`&rim`) was asked of it, not lent by cells' kit.
Four of the six seed pieces failed to compile so (42 Wales, Cellular Brothers, Hypercell, the ensemble).
A score's page started on the seed's instruments by range, not on the performance the seed keeps of a piece; and its parts were a table that grew with every voice's knobs.

## Decision

- A pitched voice of an instrument of several heads takes one, renamed as its line (cells' decision 075, `&v5Voice=riser loop=C4 from seed_synthfx`): the head named as the part's voice is (`partVoice`, the track's label as `pieceMidi` writes it), else the first (`headFor`).
- A drum voice's members are a collection's voices or, for an instrument of several heads, its heads (`drumMembersOf`); a drum it lacks is lent by `gm_kit` as before.
- The same holds by hand: an instrument's keys play its first head, a part's keys the part's.
- A score's page with nothing performed in this browser starts on a performance kept of it whose voices are all here, before the defaults by range (`lastPerformance`), so a cells piece starts on the instruments it takes.
- The performer's parts are each a line that opens (`details`): its name, notes and range, and what it is on; open, its voices, their knobs (every knob of an instrument of cells' panel) and its learn buttons. A score of two parts or fewer opens whole.
- One set of keys under the parts plays a part picked in its line or in the keys' own list, on its first voice of cells (on cells' live shell, its knobs the voice's) or of a device (on its channel); a keyboard's MIDI plays it too.

## Consequences

Every seed piece compiles and sounds as the app writes it, held by `src/core/seed/pieces.test.ts`, which fails on all four without the heads and the members.
A part played by hand plays beside a performance, on its own shell; a part played on this browser's synth alone has no keys.
#235's notes coloured by part came with cell-ui's group colours (its decision 008): a score of several parts is drawn by part, each part's line beginning with its swatch, the roll's legend.
Its movable playhead needs a start in `perform()`, and stays on #235.
