# 207 · One graph under setups, devices and plays

**Date:** 2026-12-24 · **Status:** accepted (the owner, 2026-12-24, on [the proposal](https://claude.ai/artifact/AqadjPSbbLtxsXKNAht9uj): "the foundation seems pretty solid. open an issue tracking the work and go ahead with the first steps"); steps 1 to 4 built, of step 5 a setup's net · Builds on [053](053-jacks-bundles-and-modes.md), [189](189-the-stage-as-a-graph.md), [193](193-groups-a-split-its-parts-and-a-join.md), [196](196-a-device-is-a-stage.md), [198](198-a-devices-mix-read-from-its-stage.md) and [201](201-open-changes-kept-on-a-page-or-as-a-layer.md)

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
6. **The Circuit Tracks is one sequencer with one transport and eight tracks**, four of many notes and four of one sample a step.
   Each has a length and a rate of its own, so its drums are four tracks, though one MIDI channel plays them all by note.
   The first two play the synths: two patches, one engine.
   (The owner, 2026-12-25, in place of the five tracks of step 1.)
7. **A change is a draft**, a layer below the page that holds the value: the highest open layer that sets it, else the one that placed its node (`layers.ts`, `changed`).
8. **A router is a feature like any other**: it sends each thing on where it belongs, by its channel, by its note or by a switch.
   A device played over MIDI has one for its channels: all its MIDI jacks in at one row, a row out a part, its channel in a column, the project's own channel among them (the Circuit Tracks' 16).
   An input heard from one of two places (an L6max channel, from its jack or from USB) is a router of two rows in and one out, each row saying the switch it passes by (`Row.when`), what isn't heard drawn dim.
   The owner's idea, 2026-12-25: "let's try to not special-case it".
9. **A channel without an instrument of its own is another's by another name** (`ProgramValues.as`, on the parameter that chooses its program): protocell's play channel 1's.
   Such an alias is counted at the router's foot ("14 more, as Channel 1") and drawn there when asked, its wire into the instrument it plays; it has no row anywhere else.
10. **USB holds a MIDI cable a purpose** (`cablesOf`): the one notes are played on, which a MIDI In merges with, and those that set, update or pass on, named by the ports the driver says are the device's.
11. **The net is laid out from the edges** (`net.ts`): a jack a dashed node at its side, a feature a node, a row a line; effects in turn one node of several steps; a node with a graph opens in place.
    A device's Flow is drawn so, for every driver, with nothing written for any.
12. **The grid is the same net read across** (`gridOf`): a feature a column in the order the signals go, a line for the rows that follow from one another, a track from its channel to its sends.
    A wire to the next place on its line needs no word; every other one is named at its ends, by the jack or the feature it goes to, with what is plugged in there.
    A track and its strip are one line though the way between them leaves the device.
    Net and grid show and choose the same places; which one is drawn is this browser's.
13. **What a place sets follows one rule** (`panelOf`): a node its parameters, its rows' cells and what is inside it; a row its own; a send, how much of each goes there.
14. **A driver declares its graph itself** (`Driver.graph`, a file `graph.ts` in its package): its nodes and wires, where it was read (`seen`), and its places with a source of their own (`read`).
    An input's jack named in `read` is known to pass to every output the graph takes it to, or by the one effect documented (`by`); an input not named there stays unknown.
    The mix, what passes through and the effects are read from it (`graphReadings`, decision 198).
    The fixed shape of decision 196 (`DeviceStage`) is gone.
15. **What is no wire is a fact of its own.**
    Which programs a parameter's values choose, and its word beside others, are the parameter's (`programs`, `word`).
    The clock a device can be run by is its driver's `transport`.
    An inside that a setup fills is `graph: 'setup'`, this computer's.
16. **A play is said as a graph too** (`playGraphOf`, `src/core/perform/play-graph.ts`), from its places, which stay what they are (decision 193).
    The score is a sequencer, Arrange a router of a row a part, a part's processors and effects each a node in turn, the mixer a row a part with a column a send, the output its one jack.
    What the one structure asks of it: instruments a part plays together are one node, its layers rows, their sound out as one; a controller that plays several parts has a row for each; what a shared effect gives comes back into the mixer at a row of its own, as a device's does, since sound merges only there.
    What a place is besides its wires (its page, its part and colour, what readiness says) stands beside the graph by its address, and the views ask for it (`NetView.about`, `NetView.wire`), so a verdict or a lit wire lays nothing out anew.
    A play gives each node its column by what it is (`NetOptions.ranks`), its instruments in one however many processors a part has.
    What this computer plays is drawn so, only read, as a net or a grid (`ComputerStage`); a play's own stage as the same net, edited (point 17), its grid still the rack of decision 190.
17. **A play is edited on the one net** (`src/app/stage/PlayNet.svelte`), which has nothing of a play's in it: what a place or a wire offers, it asks for (`NetView`), so a device's could be given the same.
    A wire has its part's colour, is lit while its part sounds, and is followed from the part's source to its strip where it is pointed at (`playWires`, `playPath`); a "+" stands on it where a processor may go, one between two in turn.
    A place has a ✕ where it can go, a meter under its level, what it holds in a strip under its line; a processor is dragged up or down its chain or onto another part's (`playDrop`).
    A node's title opens its face under the graph, where the page it stands for is linked; a part's line chooses the part.
    Processors in turn on every part are one node: its steps, then a row a part with each one's knob on it.
18. **A play's grid stays the rack of decision 190**, a column a part with its cards open, and moves onto the shared grid, which turned on its side has the rack's rows in the rack's order; a device can then have the same rack.
    The other two forms weighed: the devices' compact grid in its place (the least code, but one face open at a time), and that grid beside the rack (a third view, the rack still with a layout of its own).
    Chosen on the recommendation, 2026-12-30, by the project's coordinator; the owner, told of it, said to go ahead the same day.
    First built of it: a processor's card is one, wherever it stands (`chainCards` in `Stage.svelte`), found by its place in the play as the net finds it (`ChainPlace`).
    Then its layout: `rackOf` (`src/core/graph/rack.ts`) turns the grid, a column a line, and says which columns each node stands across, so Arrange and every group's mixer stand where the graph's wires put them; `Rack.svelte` beside the grid's view draws rows, columns and what stands across them, and knows no play.
    What a cell holds, and the order and colours of the parts (`stageColumns`), stay the stage's; the rows are the five a part can have, shown with nothing in them too, so they are named by the stage and not read from the graph.
    Last, a device's rack (`RackGraph.svelte`), a third choice beside its net and its grid: a column a strip of its mixer (`stripsOf`), or a line where it has none, a row a node, every place's controls open where it stands and what its driver's view adds there.
    What a node has on no column, its effects, its clock, what comes into it, stands across the columns that go through it, under its row.
    A knob whose value was never read stands where the parameter starts, or midway, as on the stage's other faces; its tooltip says it is not read.
19. **A setup is said as a graph too** (`setupGraphOf`, `src/core/setups/setup-graph.ts`) and drawn by the same net (step 5, before any change to the library's format).
    A device is a node whose rows are its jacks, a line a signal, what comes in at its left beside what goes out at its right (`NetOptions.facing`); a cable is a wire whose ends are addresses, `[[devices/ep-133#output.audio.out]]`, which a wire's text now takes.
    A USB cable is one wire into a row of its own on this computer, as a port takes one edge; a route to a jack by no known name has a row that says so; the controls bound leave and enter at a row of theirs.
    What a cable is besides its ends (its check, the clock on it, what passes now) is told by the view (`WireTold`), and what a device's node shows besides its rows (its icon, its part in the clock, what passes inside it, its settings at its foot) stands in room the net leaves it (`NetOptions.room`).
    Nodes keep the places the person gave them (`NetOptions.placed`), and its columns stay those of the signal's way (`columnsOf`).
    The setup's Grid stays its table for now.

![The Circuit Tracks: its channels, one sequencer of eight tracks, two instruments, the mixer](207/circuit-tracks.png)

![protocell: two channels with an instrument, fourteen more as Channel 1](207/protocell.png)

![The LiveTrak L6max: a router before channels 7 and 8, its sends the mixer's columns](207/l6max.png)

The app on fakes of the three devices, 2026-12-25.

![The Circuit Tracks as a grid: a line a track, what leaves its line named](207/circuit-tracks-grid.png)

![The Circuit Tracks as a rack: a column a track, its effects across them](207/circuit-tracks-rack.png)

![The LiveTrak L6max as a grid: channels 7 and 8 with the two inputs their switches choose between](207/l6max-grid.png)

![What this computer plays, the seed's band with an effect its parts share, as a net](207/play.png)

![The same as a grid: a line a part from its controller to its strip](207/play-grid.png)

![The band's own stage, edited: two processors on Channel 2, two effects on Channel 1, the Mixer's face open](207/play-edited.png)

The app in Chromium playing the seed's band, 2026-12-30.

![A setup of six devices as a net: a jack a row, cables not plugged in dotted, a USB cable each into this computer](207/setup.png)

The app on a fake Circuit Tracks and Scarlett, the other devices away, 2026-12-30.

## Alternatives

- **More fields on the stage**: each device so far needed one, and the views a case for it.
- **Free wiring in a play**: the structure allows it, a play keeps its places at a "+" (decisions 189 and 193) until its player reads the graph.
- **An edge with a switch** in place of a router: an edge would need parameters, a panel and a drawing of its own, all of which a node has.
- **Rows not in use folded** in place of aliases: a channel folded away still sounds when played, by channel 1's instrument, and the fold didn't say so.
- **A cable's channels as strands**, opened from one line: the router takes them apart, so the cable is one line.

## Consequences

- Step 1 changed nothing on screen: the core, the Circuit Tracks' graph beside its stage, and every other driver's read from its stage, so the views could move over before the drivers did.
- Moving the drivers over (step 3, 2026-12-29) changed nothing on screen either: every node, row, line of the grid, panel, clock and value drawn, and every mix, passage, effect and role read, was compared before and after for every driver, once with nothing known of the device and once with a value for every parameter, and is the same.
- The layout and the faces a device's stage had of its own are gone (`device-stage.ts`, `deviceFaceOf`); a test holds that every parameter a graph names is set at some place of it.
- What the stage had no place for now has one: the Circuit Tracks' sidechain, each drum's sample, pitch, decay, distortion and EQ, its effects inside its Mixer.
- A wide device's net is small in the page: the Circuit Tracks' is drawn at under half its size there. The grid keeps its size and scrolls, its lines' names staying, so values are read in it.
- The EP-133's groups are a router by note on the one channel its driver knows.
  By the owner, 2026-12-25, a sample can have a channel of its own, several the same, and one channel, all or none play all the pads, or the pad chosen, by pitch, in keys mode; whether its pads tell their channel is not read yet.
- The NTS-1 mk2's separate USB cables are not in its driver, so its USB shows one.
- Not in the graph yet: a jack's modes and what passes through a device from jack to jack, a stage a setup fills (this computer's), a track's steps, length and rate.
- That MIDI coming in goes to a synth through the Circuit Tracks' sequencer's track, not beside it, is read from the owner's model, not from its guide; not yet checked on hardware.
- The layout and the views the stage's graph had of its own are gone (`stageGraphOf`, `src/app/stage/graph/`), about 2,200 lines with their test; what a play hands the graph (`StageGraphIn`) stays.
- A play's nodes no longer stand level with their parts all the way across, as decision 189 laid them: each column is as high as what stands in it, and a wire bends to reach it.
- An instrument's title opened its page in decision 189's graph and its face was a button beside it; now the title is the face's, as on a device, and the page is one press further, in the face.
- The drawing a setup had of its own is gone (`DeviceNode`, `SettingsNode`, `WireEdge`, the placing in `layout.ts`); this computer's outputs, drawn at its left among its inputs before, stand at its right.
- The steps left and what is open are on the tracking issue.
