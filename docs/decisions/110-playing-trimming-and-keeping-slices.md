# 110 · Playing, trimming and keeping slices: a sound's own loop, a heard playhead, one rail mechanism, a keep area

**Date:** 2026-12-08 · **Status:** proposed (the owner, 2026-12-08: "various playing and recording samples improvements") · Builds on [067](067-one-playback.md), [090](090-the-sample-recorder-one-sheet-over-a-rolling-buffer.md), [094](094-the-recorders-live-flow-and-the-border-with-the-editor.md), [100](100-marks-sections-and-rails.md) and [104](104-one-hull-of-locked-edges-and-points.md)

## Context

Playing a slice in the editor's sheet left the slice chosen as it was, a tap on the waveform while it played did nothing, and a short slice's playhead showed late or never.
The loop was the app's: once on, everything played next looped.
Trim and chop were two gestures on the time rail (a tab dragged in from either end, a tap), while the level rail made a fade or a duck by where a tap fell.
The sample recorder let a slice go with its ring whether or not it was wanted, said nothing of a slice chosen as it left, and could not stop the ring to look at it.
The background recorder metered each channel only while it recorded, with no scope.

## Decision

1. **The loop is what plays' own**: each sound begins looping or not as its player says (`Said.loop`, a performance's `loop`), and `playback.loop` is the sound playing's, cleared when it ends; the transport's loop turns only it. The editor and Audition keep a loop of their own.
2. **The playhead is where the sound is heard**: `playhead()` reads the context's time less its base and output latencies, held at where it starts until then, so a short sound's playhead is seen the whole time it is heard.
3. **What plays can be moved**: `seek()` restarts the buffer at a time in the recording; a tap on the editor's picture while it plays moves the playhead there, on another slice by playing that slice from there.
4. **The slice under the playhead is chosen** as the playhead crosses into it; one chosen by hand meanwhile stays until the playhead crosses into another.
5. **One rail mechanism**: a tap on either rail acts by where it falls in its span (`zoneOf`, the first and last quarter, `EDGE_NEAR`): on the level rail a fade in, a duck, a fade out over a slice; on the time rail a trim, a chop, a trim over the trim (`timeTap`), outside it the trim widened, a chop nearer an end than the tap keeping it a chop. The tabs dragged in from the ends are gone; `RailHints` says each zone along both rails.
6. **Each slice kept or dropped**: a recorder's card has one toggle, a slice kept by hand or armed `Keep`, any other `Drop`; a sounding slice asked to keep is kept once it ends; a dropped slice is let go with the ring, drawn dashed, striped amber and beating as it nears the edge. Dropping a kept slice deletes its page and file, asked first (the toast's Undo brings them back).
7. **A keep area**: the slices kept that the ring has let go stay at the flow's left, side by side, their peaks copied as each ended, the ring's history starting on their right.
8. **Limbo**: the slice chosen, once ended and not kept, is copied out of the ring by the worker (`hold`, at most 60 s); once the ring lets it go it is in limbo, red and dashed in the keep area and said at the foot, heard and kept from the copy, and dropped when another is chosen.
9. **Pause holds the ring**: while previewing, the sampler lets blocks pass it by (`Sampler.pause`); nothing goes in or is found, the flow says held, the scope and the meter run on; Arm and Record let it go on.
10. **The background recorder's inputs metered and seen**: each input's loudest channel in dB and a bar a channel in the audio tab while it records or is previewed; each lane its history, a scope of its last 40 ms and its meter at the right, as the sample recorder's flow; Preview opens the inputs ticked with a tap each and writes nothing.

## Why

- **A loop of its own**: a loop meant for one sample looped the next score, the next slice and the next audition; where it lives, it is turned where it is seen.
- **Heard time**: the output's latency (tens of ms, a Bluetooth headset's hundreds) is as long as a short slice, so a playhead by the context's clock ran through before the sound came.
- **One mechanism**: a person who learnt the level rail knows the time rail; dragging a tab in from a 14 px edge was the hardest gesture on a phone.
- **Keep as a word on each slice**: what happens to a slice is said before it happens, and a slice kept stays in sight where it was found.
- **Limbo, not loss**: the slice someone is looking at should not vanish under them; holding one copy, only while chosen, bounds what is held.

## Why not

- **A loop per page remembered across sessions**: the editor's loop lives while its page is open; a remembered one is a setting nobody asked for.
- **Trimming from any mark near an end**: a chop near the end stays a chop, so a tap never takes a slice away.
- **Keeping every chosen slice's copy**: one at a time is enough, and memory stays bounded.
- **Previewing the background inputs whenever the sheet is open**: opening a microphone is asked for by Preview, never by looking.

## Consequences

- `tools/editor/e2e.mjs` and `tools/record/e2e.mjs` trim by a tap; `tools/sampler/e2e.mjs` checks the keep area, the drop asked, limbo and Pause; `tools/background/e2e.mjs` checks Preview.
- A slice dropped while still in the ring can be kept again; once the ring has let it go, it is gone with its page.
