# 132 · A score's own controls on a device's voice

**Date:** 2026-12-09 · **Status:** accepted, built (the owner on #160: "your plan for rung 7, with wire changes. go ahead"; cells pinned at e4fd566, its `program=`, `bank=` and `cc0..119=` on a MIDI voice, yggi/cells#1106) · Builds on [069](069-a-score-performed-part-by-part.md), [117](117-a-performances-knobs-on-a-devices-voice.md) and [119](119-a-devices-patch-recalled-and-learned-controls-as-knobs.md)

## Context

A performance sent a score part's notes to a device's voice and nothing else: a MIDI file's control changes and program changes were read past.
cells now writes a voice's `program=`, `bank=` and `ccN=` into its MIDI (`pieceMidi`), so a piece can say how its device's sound moves, and the performer's own knobs and patch (decisions 117 and 119) already go out on the same channel.

## Decision

1. **A MIDI file's controls are read** (`readMidi`, `src/core/midi/smf.ts`): its control changes below 120 and its program changes, each with its track, channel and tick, as `controls`; the channel mode messages (120 to 127) are never a score's.
2. **A part's controls go to its voice's channel** (`partControls`, `src/core/perform/score-controls.ts`), re-channelled as its notes are, through the gate a driver's knobs go through (decision 117): at most the last value of a controller a sixteenth; a bank select is never thinned, so it stays before its program change.
3. **The performer wins**: a controller the performer's knobs set is not sent from the score, nor the score's program and bank where the performer picked a patch (decision 119).
4. **Asked first** (`allow`, `src/app/device-targets.ts`): a voice's target asks once a visit, as a knob's send does, naming what the score moves and whether it changes the patch; a no says so, and the notes go on alone.
5. **On the wire** (`playParts`, `src/app/player.ts`): each control is sent at its time through the device's own send (`devices.play`, the person's allowance), before a note at the same time.

## Consequences

- cells' `midi-knobs` example performed on a fake Circuit Tracks' Synth 2 sends program 12 on channel 2, its `cc74=&open` opening the filter a sixteenth at a time (spelt `loop=cycle(&bar)/2` as yggi/cells#1122 corrects the example), its `cc71=.4` as 51, nothing off channel 2 (`tools/seed/e2e.mjs`).
- What goes on the wire changes: a score with controls now moves a device's knobs, and its program changes its patch; both behind the ask.
- A score's pitch bend, aftertouch and SysEx are still read past.
