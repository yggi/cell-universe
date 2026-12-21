# 189 · The stage as a graph

**Date:** 2026-12-21 · **Status:** accepted, steps 1 to 4 built (the owner, 2026-12-21: "we have dual views for many things (setups as graph or table, a list of recordings as atlas or table, ...) we should add the dual view for stage/play: we have the table, but it would work out perfectly as a node-graph. proposal with mockups first"; on the proposal: "great job, go ahead"; then "go ahead, also reordering with drag and drop, format change accepted. check for overlap and shareable architecture with setup flow graph. also examine the relation between setups and stages") · Builds on [051](051-the-setup-graph.md), [103](103-recordings-on-an-atlas.md), [184](184-parts-chains-and-the-mix.md) and [185](185-one-stage-for-every-page-that-plays.md)

## Context

The app shows several things in two ways: a setup as its Flow or its Table, recordings on an atlas or in a table. The stage (decision 185) was a table only: a row a part, its columns its input, events, instruments, audio and strip.
A play is a graph already: a score split into parts, each through its chain, a part fanned out over layers and gathered in its strip, the mix through the main chain to an output (decision 184). A table can't show a fan-out, two parts meeting on one device, or one path followed end to end.

## Decision

1. **Table | Graph on every stage**, as Flow | Table on a setup: two lenses on the same play, writing the same format. The choice is kept in this browser for every stage (`lens.stage`), the table first; a stage as narrow as a phone's is the table whatever was kept.
2. **Laid out by core, never kept** (`src/core/perform/stage-graph.ts`, `stageGraphOf`): columns left to right as the table reads (the sources, the play's own events, each part's events, its instruments, its audio, the mix, the main chain, the output), a column nothing uses left out; a part's band as high as its voices. Nothing about where a node stands is written, so the format doesn't change.
3. **What the graph draws**: the score a node with a row a part; the play's own events a node a stage with a row a part (they run on each part apart, decision 186); a node a voice, a device's voices gathered on one node a row each; a part's processors of audio after its heard voices, which meet in its first; the mix a node with a strip a row (a part heard on its device dim, "on its device"); notes a thin wire and sound a thick one, each in its part's colour; the page the stage stands on lit, "this page".
4. **No free wiring**: a chain's order is the format, so a wire is never drawn from any handle to any other; the graph's edits will be the table's, placed where they happen (a node's face, a "+" on a wire inserting what fits there, "+ part").
5. **In steps**: 1, the graph read-only with the switch, a part chosen from its row on the score or the mix (built); 2, a heard part's wires lit as it plays, what they carry moving along them, the mix's meters moving, a part pointed at (its node, its row, its wire) followed from its source to its strip and the rest faded (built); 3, editing (built): a "+" on a wire puts a processor at that place in its chain, what fits there (processors of events before an instrument, of audio after a voice heard here, none on drums), each wire saying its place (`ChainPlace`); a stage's or a voice's ✕ takes it off (not the page's own); a stage's face opens in its node, as the table's card's; 4, drag and drop (built): a stage dragged along its lane reorders its chain, dropped on another part's band it moves to that part's chain of its kind (`dropPlace`), the Transpose and the page's own staying put; nothing about where a node stands is kept.

## Why

- The graph shows at a glance what the table spreads over rows: layers fanning out and meeting again, two parts on one device, a part that leaves this mix.
- Laying it out from the play each time keeps one source of truth and no positions to migrate; the setup's graph keeps places only because cables are the person's to arrange.

## Consequences

- The mockups: [score](189/proposed-score-graph.png), [editing](189/proposed-edit-graph.png), [a part followed](189/proposed-trace-graph.png), [a setup's live stage](189/proposed-setup-graph.png), [a processor's page](189/proposed-processor-graph.png); built: [the band's stage](189/built-score.png), [Channel 2 followed as it plays](189/built-followed.png), [edited](189/built-edited.png).
- The mix's block stays under the graph as under the table: the main chain's first processor and the output are chosen there (a mix with no main chain has no wire out to put one on).
- Drag and drop needed no format change: a chain's order and which part's chain a stage is on are the format's already; keeping where nodes stand (as a setup's `places`) is left out, as a stage's layout follows its music.
- How the stage's graph and a setup's Flow can share one kit, and how setups and stages meet (the computer, a device's voice, the outputs, a play's setup): the analysis in the project's files, `stage-graph/setups-and-stages.md`; its steps wait on the owner.
- A wire is lit while its part is heard (on, not muted, soloed where any is), not by what passes on it: cells says nothing of what a processor gives out, and a part's notes may pause; the meters are the parts' levels as cells' taps read them, and an audio part's from its chain's output.
- The meters reach the nodes by context, not through Svelte Flow's nodes: nodes drawn anew ten times a second drew the wires anew, and a wire drawn anew starts its marks again.
- A wide play is drawn at three quarters of its size at least and reaches past the box's sides, dragged into view or zoomed out by its controls.
- `tools/seed/e2e.mjs` switches the band's stage to the graph: the score's four rows, the Transpose on every part, Channel 2 on two voices, Channel 3 off and unwired, wires lit and a meter moving as it plays, Channel 2 followed and the rest faded; Tape echo and Compressor put on Channel 1's wire into the mix, the first dragged past the second, Tape echo's face opened, both taken off; the lens kept, a part chosen there the table's.
