# 051 · A setup drawn as a graph: devices as nodes, wires in the colour of their state, the signal moving on what works

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "its merged, go ahead with the node graph", on decision 048's sixth part: "the later node graph shows devices as nodes, routes as wires and signal flow between devices on those wires").

## Context

Decision 048 drew a setup as lists: its devices, its wires over USB, its routes; the shape of the studio was left to the reader.
Decision 014 named Svelte Flow (`@xyflow/svelte`, MIT) as the one planned dependency, for this graph, to be taken when the view is built and its 2.0 series has settled.
2.0.0 came out on 2026-11-16, four patches followed within a week, and 2.0.3 (2026-11-23) has stood for two weeks (npm's metadata, read 2026-12-06).

## Decision

### 1. Svelte Flow at 2.0.3, exactly

- It brings `@xyflow/system` with the four d3 modules decision 014 counted (drag, zoom, selection, interpolate) and `@svelte-put/shortcut` (MIT, no dependencies of its own), not counted there.
- Its stylesheet is imported and themed by the app's tokens; its attribution stays, as its makers ask of anyone without its paid plan.

### 2. The graph is drawn from the same graph as the lists (`graphOf`)

- **Nodes**: the computer and each device, plugged in or not (a dashed border), linked to its page.
- **Wires**: each a curve between its nodes' edges, an arrow its way; its colour its state (green verified, red failed, grey dashed unverified, dotted absent); audio thicker than MIDI; labelled with its signal and its jacks.
- **Signal flow**: a dot moving along each wire seen to work, and along the one being checked; still, where the person asks for reduced motion.
- **Placed by column** (`placesOf`): what only plays at the left and below, the audio interfaces in the middle, the computer at the right, each column by title; wires between the same two nodes take lanes either side of the line between them (`lanesOf`), drawn by `wirePath`.

### 3. On a setup's page, a route is drawn

From a node's right handle to another's left, by dragging or by tapping one then the other; the route form below takes its ends and asks what it carries and through which jacks, and the route is added as before, with an Undo.

### 4. The graph leads, the lists stay

A wire chosen on the graph is marked in the lists below, where it is checked and marked by the person; the lists are what a screen reader and the tests read.

### 5. Where a node is moved is the session's

A node dragged keeps its place while the setup is open; nothing is written, since a place on the page would be a key the format doesn't have (decision 048's version 4).

## Why

- **One graph, two drawings**: the lists and the graph read `graphOf` and the same session's checks, so they never disagree.
- **Columns, not a force layout**: a studio's signal runs from instruments through interfaces to the computer; drawn that way it reads at once, and stays where it was when a check changes a colour.
- **The form finishes a drawn route**: what a cable carries and its jacks are words the graph can't guess; the handles only say from where to where.
- **No positions on the page**: a format change for a convenience; the columns place a studio of a few devices well enough until a person asks to keep theirs.

## Consequences

- `@xyflow/svelte` is the app's third runtime dependency, after the two fonts.
- The graph is its own chunk (57 KB gzipped at 2.0.3), fetched when a setup is first shown; offline before that, the lists stand alone and say so.
- Keeping a node's place would add an optional key to a setup's page, a change of format to be decided first.
- `node tools/setups/e2e.mjs` checks the graph: three nodes, a wire drawn for each listed, the route verified with its signal moving, chosen and marked in the list, a route drawn by tapping two handles and taken by the form.
