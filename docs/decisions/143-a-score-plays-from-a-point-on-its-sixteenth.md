# 143 · A score plays from a point on its sixteenth, its settings chased, cells' live player seeking there

**Date:** 2026-12-12 · **Status:** accepted (the owner, 2026-12-12: "yes, file the cells issue and start on the device playback", #235 item 1; "move the pin … and do what's unblocked", on cells' seek)

## Context

A score's performance played from its first tick only, so a bar near its end was heard by sitting through all before it (#235 item 1).
Starting partway asks four things: where it starts, what the parts' controls had set by then, what a follower's clock is told, and where a voice on cells' live player starts.
cells' live player loaded a piece from its top only, till its seek, `load(code, at, { from })` (yggi/cells#1140, past v0.36.0).

## Decision

- A tap on the large roll's time, away from a note, sets where Play starts it; the roll's playhead rests there, and `Plays from 0:04.0` beside the performance says so with `from the top` to clear it. A new score, or a new tempo, starts from the top again.
- The start is snapped down to a sixteenth of the tempo as played (`startAt`, `src/core/perform/from.ts`), so a follower's clock lands on a tick of its grid.
- The player sends the notes due at or after it, and first, as it starts, the last of each part's settings before it (`chaseMessages`: each controller number, program, channel pressure and pitch bend), so a synth is where the score had put it; a note already sounding there is not struck.
- The clock's first tick is not tick 0, so webmidi's `ClockOut` sends Song Position and Continue before it, not Start (decision 080).
- A recording among the parts starts at the same offset; a loop's later laps start from its top.
- Moving the start while it plays plays it again from there.
- A voice on cells' live player starts there too: the shell's first load seeks to it (`playLive`'s `from`), its first frame the start's second, so a part on a device and one on cells agree where they are; cells strikes the notes under way there for the rest of their length.
- A take (decision 116) records from the top, and says so: its moves are kept against the whole piece.

## Consequences

- Every part plays from a point: a device's, the browser's synth, a recording and a voice of cells.
- On a device or the browser's synth, a note held across the start is not heard till its next strike, as a DAW does by default; cells' voices strike it; chasing a device's notes is left open.
- A loop region (#235 item 3) can take the same start as its left edge.
