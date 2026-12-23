# 200 · Set at a node's face, under the graph

**Date:** 2026-12-22 · **Status:** accepted (the owner, 2026-12-22: "the current sequence should be visible and editable with a widget on the face of the processor", drawn first and answered "Yes, as drawn"; then "generalize thise for all nodes, their editable face appears below the graph when selected") · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md), [189](189-the-stage-as-a-graph.md), [192](192-cells-pieces-sent-to-a-device.md), [196](196-a-device-is-a-stage.md) and [199](199-a-devices-stage-from-its-manifest.md)

## Context

A play's graph opened a stage's face inside its node, which pushed the rest of the graph about and left no room for a sequence.
A device's Flow showed what it holds and set nothing: a level was turned in its remote control, on another page.
protocell plays cells' own Sequencer before each channel's instrument, and the sequence is the piece itself, its steps written in cells' text.

## Decision

1. **A node chosen opens its face under the graph**, one at a time, on a play's graph and on a device's Flow alike. Its card keeps what is read at a glance.
2. **A play's graph shows on a node's face what the table shows on its card**: the same controls, for every node that has any.
3. **A device's faces are read from its driver's stage** (`src/core/perform/device-faces.ts`): each parameter the stage names stands on the node it is of. Nothing more is declared, so a device with a stage has its faces, and a control turned there is sent at once, asked as its impact says.
4. **What only the unit knows is brought by its provider** (`Provider.stageNodes`): what is followed while Flow is shown, what a card shows at a glance and what a face adds. The device's page names no driver.
5. **A sequence is cells' own piece.** It is read back from the device, its steps found by the parts they play in the compiled piece (`src/core/cells/sequence.ts`), and a step drawn writes those numbers into the text; the rest of the piece stays as it was. A piece whose steps can't be found so says why and is left alone.
6. **A sequence is sent whole when the hand lets go**, into the channel's own slot, which its processor control plays (an older firmware has it as a choice of its own, "Edited" or "Sent", then set). Until one is sent the device's own piece plays there, a sequencer with nothing on its steps, and is what is drawn on (the owner, 2026-12-23: "drop the built-in pattern, it's of no use besides a demo"). The person is asked once a visit, what the slot held before is kept in the library first, and Undo sends back what was there; strokes within ten seconds are one change.

7. **How a processor is run is the device's to say, by controls its manifest lists with the part** (`processing`), drawn beside the choice of it. protocell has two, each a switch of its own (the owner, 2026-12-23): what it is run by, the transport, the transport heard only while a key is held (gate), or the keys, each starting it from its first step (trigger); and when the key struck last of those held transposes it, never, at the next beat, bar or loop, or all keys handed on as a chord. They hold for any processor, not for the Sequencer alone.

8. **A device's own clock stands over its Flow**: play and stop, its tempo and where it comes from, by the parameters its stage names (`DeviceStage.clock`; the owner, 2026-12-23: "it seems like the protocell device and its flow-graph need a transport / clock control"). Stop lets go every key held too, as a key left held would start the sequence again. A processor run by the transport plays while it runs, no key held.

9. **A pattern may be taken from a score of one part** (`src/core/perform/score-steps.ts`): read onto the coarsest grid its notes start on, one note a step, as many whole bars as 32 steps hold, its octave the transposition's, so cells' sequencer plays the score's own notes. What doesn't fit is said; drums and scores of several parts are refused.

10. **A channel's slot is asked what it holds before it is written to**: a device may have gone to another of its patterns, or recorded keys, since it was read (yggi/microcell pull request 196, a bank of 16).
    What it holds by then stays, the change is not sent, and the face shows the device's sequence anew; an undo asks the same.
    What a pattern held before the first change of a visit is kept in the library, each pattern once.

## Consequences

- Flow is no longer read-only (196, point 6): opening it still sets nothing, a control turned on it does.
- A stage's face no longer opens in its node (189, step 3).
- A processor of events is put on a device's part from the "+" on its wire, and taken off by its ✕, where the stage says which control chooses it.
- The step lit is worked out from where the device says that channel's processor is (counted from the key that started it), a few times a second, and followed between; it may be a few hundredths of a second off what is heard.
- Run against protocell's model (`tools/microcell/flow-e2e.mjs`), its answers written from the firmware's source; not yet with a board. It needs microcell's firmware from pull request 180 on, and the one after it for the two controls of the keys; an older one shows its faces without them.

## Open

- The computer's own live stage in a setup draws the same graph without faces.
