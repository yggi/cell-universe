# 196 · A device is a stage

**Date:** 2026-12-22 · **Status:** accepted (the owner, 2026-12-22: "a device is a stage in universe"; "setup is the device as a single physical node. flow is its roles and parts / facets within the stage-setup"; of the proposed steps he chose "Setup and Flow, read-only") · Builds on [053](053-jacks-bundles-and-modes.md), [142](142-a-devices-mix-effects-and-recorder-are-driver-facts.md), [184](184-parts-chains-and-the-mix.md), [189](189-the-stage-as-a-graph.md) and [193](193-groups-a-split-its-parts-and-a-join.md)

Since [214](214-a-devices-page-is-its-outside-and-play-its-inside.md) a device's Stage is its Play page's inside, no view of its own page.

## Context

A play is drawn as a stage: notes come in, are split over parts, each part's instrument sounds, a mixer joins them, processors and an output follow.
A groovebox is the same thing in a box: Circuit Tracks has five parts, two of them heard through its inputs, two effects its strips send to, a master filter and an output.
Its page drew only the outside, its jacks and what is plugged into them, and said the inside in several separate facts (its mix, its effects, its parts, its roles), none of them showing what goes where.

## Decision

1. **A device's page has two graphs, Setup and Flow.** Setup is the device as one node among the others, as before; Flow is its inside. The page keeps which one it shows, in this browser.
2. **A driver declares its stage as data** (`Driver.stage`, `src/core/devices/stage.ts`): its sources, its parts with a channel, what each plays and its strips, the effects the strips send to, what the whole mix passes, and the jacks it leaves by.
   A device without one has only its Setup.
   (Since [207](207-one-graph.md) it declares its inside as a graph, `Driver.graph`, and `DeviceStage` with the fields named below is gone.)
3. **The two graphs meet at the jacks' streams**: a stage names the same keys (`inputs.audio.in`) a setup's wires do.
   A part played outside the device names the jack its notes leave by and the one it is heard back on, and the setup says what stands between them: "Nothing patched" until something does.
4. **What a control holds is named by its parameter's id**, so the picture shows what the device was read to hold.
   What was only assumed is shown as not read, and a level no parameter tells says so.
5. **It is drawn by the play's own stage graph** (`deviceStageOf` makes the graph's input), not by a second one. (Since [207](207-one-graph.md), by the one graph's net.)
6. **Read-only**: opening Flow asks a connected device what it holds, by the same reads its remote control makes, and sets nothing. (Since [200](200-set-at-a-nodes-face.md) a node's face under the graph sets what it shows; since [207](207-one-graph.md) Flow is drawn from the one graph.)

Two devices declare one: Circuit Tracks, from its User Guide and Programmer's Reference Guide, and protocell, from its firmware's source.
The conformance suite holds that every stream, source, effect, part and parameter a stage names is the driver's own (`stageProblems`).

## Alternatives

- **Deriving the inside from the mix, the effects and the parts**: they don't say what feeds what, nor that a part sounds outside the device. The other way round works: the stage says all they do.
- **A graph of any nodes and wires**: free wiring is what decision 193 refused for plays; a source, parts, a mixer and a chain describe both devices.

## Consequences

- The mix and what passes through a device are read from its stage, never declared beside it ([198](198-a-devices-mix-read-from-its-stage.md)).
- Each shared effect lists how much every part sends it, a row a part (added the same day): a bar where it is known, else "not read" or, for the MIDI tracks, whose controls Novation's guide names no channel for, "not told".
  The driver doesn't read the project Circuit Tracks plays now, so its levels and sends are known once a knob moves, on it or here.
  Where the effects come back into the mix isn't documented, so it isn't drawn.
- Circuit Tracks' four drums are one part with four strips, drawn as one row with their four amounts in percent.
- protocell's pins are a source of their own and not a jack, so nothing in a setup is wired to them. Its first channel's level is the device's volume; the others' is CC 7, which the firmware takes and its manifest doesn't tell. What it plays with its engine set to the sine isn't told apart.
- Its stage is written here for the one device; a manifest that declares its own would give every microcell device one.
- Built and run against both devices' models (`tools/device-page/e2e.mjs`, `tools/microcell/pins-e2e.mjs`); not yet with either device.
- A part may be what comes into a jack, with no notes and no channel (`kind: 'input'`, added 2026-12-23, cell-universe#442); where a device has one such part and no strip for it, there is no mixer and it passes the main chain alone.
  The Zoom MS-70CDR is the first: its input, the effects of the patch it plays, its output.
  What stands in a place of the main chain may come from what was read of the device (`DeviceStageKnows.effects`), a place with nothing in it left out.
- What tells a stage's parts apart may be something other than their channel (`DeviceStage.split`, added 2026-12-23, cell-universe#442): the EP-133's four groups share one channel and are told apart by note.
- Where its parts meet may be no mixer (`DeviceStage.join`), and an effect may be of a type it is set to (`StageEffect.type`), said on its node where it is known (both added 2026-12-23, cell-universe#442): the NTS-1's audio in joins its one voice at its Input route, before its Mod, Delay and Reverb, each of a type.
- What strips send to may leave by a jack of its own (`StageSend.to`, an AUX send: a card with no way back) or come back into the mix (`returns`); an input may be set by controls of its own and give its place to another stream while a switch is on (`controls`, `instead`), and a strip may be muted (all added 2026-12-23, cell-universe#442): the LiveTrak L6max's channels, its mix and its EFX now read from its stage (decision 198), never declared beside it.
- A stage may be filled by a setup and name nothing of its own (`DeviceStage.filled`, added 2026-12-23, cell-universe#442): this computer's, whose parts, mix and main chain are those of the setup the app runs on (decision 184).
  Its Flow draws them (`ComputerStage`), where its page showed them under its uses, to the output chosen in this browser by its name.
