# 198 · A device's mix is read from its stage

**Date:** 2026-12-22 · **Status:** accepted (step 3 of the owner's "a device is a stage in universe"; asked whether to make a device's stage the one place its mix, effects and roles are written down, 2026-12-22: "go ahead, looking forward to this.") · Builds on [053](053-jacks-bundles-and-modes.md), [102](102-a-device-has-roles.md), [142](142-a-devices-mix-effects-and-recorder-are-driver-facts.md), [149](149-a-driver-is-hardware-plus-a-stack-of-layers.md) and [196](196-a-device-is-a-stage.md)

## Context

Circuit Tracks said its mixer twice: as its mix, eight tracks with their controls (decision 142), and as its stage's strips, the same eight with the same controls named another way (decision 196).
It also said twice that its inputs reach its outputs: as a passage (`through`), and as the way its MIDI tracks come back.
Two places can disagree, and a driver written later would have to keep both.

## Decision

1. **A stage is read, not repeated** (`stageReadings`, `src/core/devices/stage.ts`): as a driver is stacked (`stackOf`), its `mix` and its audio passages are filled in from its stage, so what reads them (its roles, its mixer panel, a setup's node and its routes) doesn't change.
   - **Mix:** a track a strip, a voice or an input by where its part plays, its level and pan the controls its parameters are.
   - **Passages:** what comes back to a part played outside the device, and what comes into a part that is an input, passes to each of its outputs.
2. **Saying it twice is refused**: a driver whose stage gives a mix or a passage and that declares the same one doesn't load.
   A passage the stage doesn't show stays declared, a mode's MIDI Thru on its jack.
3. **Only what can be set is a mix.** A stage none of whose strips has a control of the device's own gives none: protocell's levels are CC 7, which its manifest doesn't tell, so it is no mixer here.
   Its manifest tells them since [decision 199](199-a-devices-stage-from-its-manifest.md), which says why it is none still.
4. **A stage with no part played outside says nothing of what passes through**, which stays unknown as before, not refused: a setup's route through such a device isn't cut.
5. **A device with no stage declares its facts as before**: the L6max's effects and its recorder.

(Since [207](207-one-graph.md) a driver declares its inside as a graph, and the same is read from that: `graphReadings`, `src/core/devices/graph.ts`.
What a jack's sound reaches is followed along its wires; `read` names the inputs this is documented of.)

## Consequences

- Circuit Tracks declares its mix and its inputs' passage once, in `circuit-tracks/stage.ts`; a test holds what is read from it equal to what it declared, word for word.
- No page looks different: its roles, its mixer panel, its node in a setup and its routes are the same.
- Its other roles follow from facts a stage doesn't hold: its voices' engines, its sample slots, the clock it follows, its MIDI out.
- An effect's passage (`effects`) is read from a stage whose input names the effect it reaches its outputs by (`by`, added 2026-12-23 with the EP-133's stage, cell-universe#442), the passage itself then not claimed. From no other: Circuit Tracks' inputs do reach its reverb and delay, but their sends have no control it names, and its effect role stands on its passage already.

## Follow-ups

- The L6max as a stage, which gives it a Flow view and takes its `effects` over.
