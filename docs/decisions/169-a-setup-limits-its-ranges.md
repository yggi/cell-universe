# 169 · A setup limits its ranges: clamped in the stream, the device corrected otherwise

**Date:** 2026-12-13 · **Status:** accepted (the owner, 2026-12-13, on the card "Choose how a setup limits values outside their ranges": "Clamp in stream and correct device"; then "no giving up. a limit is a limit. offer to disable it (temporarily) in the warning"; "go ahead"), built · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md) (impacts and allowances), [095](095-this-computer-leads-a-run-and-routes-midi-through-webmidis-matrix.md), [099](099-the-probe-maps-a-setups-routing-through-its-mixer.md) (the probe's feedback guard) and [168](168-setups-in-layers-with-absences-and-ranges.md); closes 168's point 7

## Context

Decision 168 reads and writes a range's `act: limit` but only warns: sending a value back is the app writing to a device by itself, which nothing covered.
The write itself is not what 004 guards against: a parameter the driver documents, which the device forgets on a restart, whose way back is the state the app keeps (074).
What is new is the actor: so far only the person and an agent act on a device (073).
Three things make it hard: the app knows a value only as the device sends it; a knob that isn't motorised stays past the edge, so a correction fights the hand turning it; and a setup loaded with a value already outside must not be moved silently.

## Decision

1. **Clamped in the stream** where a control passes through this computer (a controller patched to a device, 095): the message is clamped to the range before it is passed on. Nothing is written to the device by itself; no delay, no fight.
2. **The device corrected** where its own control moves the value (its knob, its fader, a feedback loop on a mixer): when it sends a value outside its range, the app sends the edge back within 100 ms, at most 10 times a second for each value.
3. **A third actor, the limiter** (`Actor` gains `'limit'`), allowed `parameter` freely and nothing above it: it never saves, loads or overwrites. Only a parameter its driver documents as a control change (CC or NRPN) can be limited; only one the device is heard sending is corrected (2), the rest are clamped in the stream alone; Settings › Ranges says which can only warn.
4. **Off by default, switched on per setup** with a toggle on Settings › Ranges, kept in this browser, not on the page: opening the library on another machine never starts writing.
5. **On load**, values already outside their ranges are asked once ("Bring 2 values into range?") before the limiter holds them.
6. **Out of the history**: a correction is not a change with an Undo; one notice sums them up (the same notice again while it shows is one, counted).
7. **A limit is a limit** (the owner, 2026-12-13: "no giving up. a limit is a limit. offer to disable it (temporarily) in the warning"): every limited range holds however often it is pushed past. Its notice offers to switch the limit off for a while (until the setup is unloaded, or switched on again on Settings › Ranges), never by itself.
8. **The feedback case first**: an aux send to a return that feeds itself, derived from the setup's routes (#208) as the probe's guard does (099), held at 0. Tested on the L6max's model ([112](112-a-driver-brings-a-model-of-its-device.md)) before hardware: a fader moved out of range comes back, a loop's send held at 0, a turn through the patch clamped.

## Consequences

- A range can protect the ears and the mixer while the person plays, not only say it was crossed.
- A device that doesn't send what its knobs do can only be clamped in the stream, or warned about.
- The limiter's writes show in the MIDI log as the limiter's, as an agent's are.
