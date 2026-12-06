# 053 · A device's jacks: what each carries, a USB cable a bundle, a jack's modes, what passes through, and the graph's anchors

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "devices have ports, declared in their driver, inputs and outputs (audio, midi, file/mass storage, IP, ... (future: DMX, OSC ....). we should consider 'bundles' or 'snakes' and configurable ports (e.g. one physical USB cable bringing (unsplittable) bidirectional midi and audio OR mass-storage, in a different setup. use the ports in the node-graph as anchors, inputs on the left, outputs on the right. start with our built-in devices, check how this aligns with one of the next devices, the mixer."; and "go ahead with the follow-ups" of decision 051: a node's place kept, the graph fitted again).

## Context

A driver named a device's MIDI ports (decision 013) and audio labels (decision 046) only to find it; a setup's wires ran from node to node, a route's `out` and `in` free words (decision 048).
A studio is cabled jack to jack: the EP-133's output into the Circuit Tracks' Inputs 1 and 2, its outputs into an interface, a sync cable between them; one USB cable carries MIDI and audio both ways, and some carry one thing or another.
The next device, the Zoom LiveTrak L6 (cell-universe#7), has 8 input jacks on 6 channels, aux sends, master and monitor outputs, MIDI on 3.5 mm TRS, and a USB port that is an audio interface with MIDI, or in "file transfer mode" a card reader [read in docs: zoomcorp.com/manuals/l6-en, fetched 2026-12-06].

## Decision

### 1. A driver declares its jacks

- A **jack** is a physical socket: its maker's name for it, its connector, where it was seen, and what it carries as **streams**, each a signal one way (`audio`, `midi`, `clock`, `storage`, `network`; DMX and CV join when a driver needs them), its channels where known (`src/core/devices/jacks.ts`).
- A jack that carries several streams is a **bundle**: the EP-133's USB-C carries MIDI and audio both ways, cut only as a whole; its wires keep one cable, named once on the graph and chosen together.
- A jack with **modes** carries one set of streams or another, its first mode its default: the Circuit Tracks' MIDI Thru is a regular Thru or a duplicate of its MIDI Out (its guide, p. 107); the L6's USB is an interface or a card reader.
- Two streams of one signal one way on one jack each take an id of their own (the L6's USB MIDI ports: its jacks' and its mixer's control).
- A jack over **USB** reaches the computer by the device's own cable: its streams in its mode are the setup's USB wires, derived, never written; a device with no jacks declared has one USB jack derived from its page as before.
- Declared now: the Circuit Tracks (its User Guide, p. 19), the EP-133 (TE's guide), the soundcard (any interface: USB, its own inputs and outputs) and the computer (USB both ways), each with where it was seen ([devices.md](../devices.md)).

### 2. What passes through a device is declared too

- `through`: which in stream reaches which out stream, the driver's and its jacks' modes': the Circuit Tracks' inputs reach its outputs and headphones; its MIDI In reaches its Thru in Thru mode only; an interface's inputs reach the computer and the computer its outputs.
- A path heard back (`listenPath`) goes on through a device only where it passes; a device that declares nothing passes the same signal, as before, and the computer passes nothing.

### 3. The graph anchors wires to jacks

- Each node is a row per stream: inputs on its left, outputs on its right, each handle in its signal's colour, its jack's connector and modes on hover; a node as tall as its jacks make it.
- The computer is drawn twice, as it plays and sends at the left and as it records and hears at the right, so every wire runs left to right; it is one node in the setup.
- A route anchors to the jack its words name (its driver's name for it), else the first jack not over USB that carries its signal; drawn from an output to an input of the same signal, it is added at once with both jacks named, with an Undo.
- A route is MIDI or audio still: jacks of other signals are drawn and not yet routed (§5; a clock's since decision 054).

### 4. A setup keeps its graph's places, and fits again

- `places` on a setup's page (`node`, `x`, `y`), written when the person keeps them and taken off for the columns again, each with an Undo; a reader that doesn't know the key passes it by, so the format stays version 4 ([format.md](../format.md)).
- The graph fits its nodes again when one comes or goes.

### 5. Left for the owner

- **A route of another signal** (a sync cable, a card carried by hand): a reader of version 4 leaves out a whole setup page with a `signal` it doesn't know, so it waits for the format's fifth version, or for readers that pass an unknown route by (the owner chose the second, and `clock`: decision 054).
- **A jack's mode chosen in a setup** (`modes` on its page): each setup takes a jack's default until the first driver that needs another, the L6 with its USB in file transfer mode.

## Why

- **Jacks from the maker's documents**: a cable goes into a socket with a name printed beside it; the graph says the same name, and a fact about a device names its source.
- **A bundle, not a wire per signal alone**: a USB cable unplugged takes all its streams at once, so a fault on it is one fault; choosing one of its wires shows its kin.
- **Modes, not more jacks**: a socket used one way or another is one socket; a setup may use it either way, so the mode is the setup's, not the device's.
- **`through` declared**: narrowing a failure trusts the way a signal takes; a mixer passes its inputs to its master, a Thru its In, and a sampler's input is not known to reach its output until its maker says so.
- **The computer twice**: what it plays and what it hears are its outputs and inputs, and a graph whose wires all run one way is read at a glance.
- **The L6 held as data first**: its jacks, its two USB modes and its two USB MIDI ports are written in a test, so the model meets the mixer before its driver is begun; the stream id came from that test.

## Consequences

- A driver adds `jacks` and `through`, each with where it was seen; a device without them keeps working from its ports.
- A route's key carries its jacks, so two cables between the same devices are two wires.
- `node tools/setups/e2e.mjs` checks the jacks as rows, a USB cable's wires chosen together, a route drawn from the Circuit Tracks' headphones to the Scarlett's inputs, and places kept and forgotten.
