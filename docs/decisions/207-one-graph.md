# 207 · One graph under setups, devices and plays

**Date:** 2026-12-24 · **Status:** accepted (the owner, 2026-12-24, on [the proposal](https://claude.ai/artifact/AqadjPSbbLtxsXKNAht9uj): "the foundation seems pretty solid. open an issue tracking the work and go ahead with the first steps"); step 1 built · Builds on [053](053-jacks-bundles-and-modes.md), [189](189-the-stage-as-a-graph.md), [193](193-groups-a-split-its-parts-and-a-join.md), [196](196-a-device-is-a-stage.md), [198](198-a-devices-mix-read-from-its-stage.md) and [201](201-open-changes-kept-on-a-page-or-as-a-layer.md)

## Context

Setups, device stages and plays are each drawn as a graph, from three structures of their own.
A device's stage has a fixed shape (sources, parts, strips, sends, a main chain), and moving five drivers onto it added ten special fields.
A new kind of thing meant a new field, and a case for it in the layout, the faces and the views.

## Decision

1. **One structure**: nodes with rows and columns, a port at either end of a row, edges with one end or more at each side, and a node that may hold a graph (`src/core/graph/graph.ts`).
2. **A graph is data, its wires text**: `sequencer > synths, sampler` joins rows by name, and a row to the branch of its name in a cable. A driver, a page and a layer write it the same way.
3. **Signals are a stack** (`signals.ts`): USB holds MIDI, audio and data; MIDI its channels, transport and clock; a channel notes and controls; stereo two monos. A setup's cable and a stage's wire are two depths of it.
4. **A port takes one edge**, branch by branch. Several ends after an edge copy it, several before it merge it; sound merges only in a mixer (`graphProblems`).
5. **A row may be one of another** (`of`): a drum of the drum track, an effect's return into the main mix.
6. **The Circuit Tracks is one sequencer with one transport and five tracks.** Its drums are one track, each note one of four samples, so its sampler has one row in and four out and its mixer eight rows in.
   The owner's correction, 2026-12-24, of the eight tracks the proposal had.
7. **A change is a draft**, a layer below the page that holds the value: the highest open layer that sets it, else the one that placed its node (`layers.ts`, `changed`).

![The Circuit Tracks as a net: jacks, one sequencer of five tracks, two instruments, the mixer](207/circuit-tracks.png)

![The same graph as a grid: a line a track, what leaves the line named](207/circuit-tracks-grid.png)

![The LiveTrak L6max by the same view, read from its stage](207/l6max.png)

Drawn from the graphs in `src/` by a sketch outside the app, the first two with made-up values.

## Alternatives

- **More fields on the stage**: each device so far needed one, and the views a case for it.
- **Free wiring in a play**: the structure allows it, a play keeps its places at a "+" (decisions 189 and 193) until its player reads the graph.

## Consequences

- One view draws all seven models that declare a stage, with nothing written for any of them; the sketch shows two things the real one needs: a cable's channels drawn as one line until it is opened, and rows not in use folded (protocell has sixteen).
- Step 1 changes nothing on screen: the core, the Circuit Tracks' graph beside its stage, and every other driver's read from its stage (`src/core/devices/graph.ts`), so the views can move over before the drivers do.
- A test holds every driver's graph to its stage: each wire joins, each parameter is the driver's own and none is lost, and each part is heard where the stage says.
- What the stage had no place for now has one: the Circuit Tracks' sidechain, each drum's sample, its effects inside its Mixer.
- Parts told apart by note on one channel (the EP-133's groups) need a node that takes the channel apart: a port taking one edge shows what a field had hidden.
- Not in the graph yet: a channel of the L6max taking USB in place of its jack (`instead`), a jack's modes and what passes through a device from jack to jack, a stage a setup fills (this computer's).
- That MIDI coming in goes to a synth through the Circuit Tracks' sequencer's track, not beside it, is read from the owner's model, not from its guide; not yet checked on hardware.
- The steps left and what is open are on the tracking issue.
