# 193 · Groups: a split, its parts and a join

**Date:** 2026-12-22 · **Status:** accepted, built (the owner, 2026-12-22: "we modularize it even more, turning part of the hardwired harness into another processor: "arrange" - a processor that splits a score into its parts … "merge" - a processor that combines multiple scores/parts into one … "mixer" becomes an audio processor: combining multiple audio parts into one … there could be a "crossover" that splits one audio part into multiple"; on the proposal, its six steps and format 12: "Yes, all six steps") · Builds on [184](184-parts-chains-and-the-mix.md), [186](186-format-9-stages-with-their-own-values.md), [189](189-the-stage-as-a-graph.md) and [190](190-the-stage-as-a-rack-and-a-ministage.md)

## Context

What splits and what joins on the stage is hardwired: a score into its parts by track and channel, a part's notes copied to each of its voices, every part into one mix at the end.
So a keyboard can't be split over two instruments, two parts can't share a compressor, and sound can't be split at all.

## Decision

1. **Four processors in two pairs**: Arrange splits notes and Merge joins them, Crossover splits sound and Mixer joins it.
2. **A group is a split, its parts and a join**, and stands wherever a processor or an instrument does: Arrange to Merge among events, Arrange to Mixer in an instrument's place, Crossover to Mixer among audio. The play is the outermost group; a part on several voices is a group whose split is a copy.
3. **One tree in core** (`src/core/perform/groups.ts`) that the graph, the rack and later the player read, in place of a path each for the score's, the live and the audio parts. Still no free wiring (decision 189): a tree is all there is to draw.
4. **A split never stands without its join**: adding one brings the other, taking either off takes the group.
5. **Nothing is lost**: each note goes to one part, the last taking what no rule matched, but for a copy; a crossover's bands sum back to the sound that came in.
6. **Format 12** (step 4) lets a slot of a chain hold a group (`split`, `parts`, `join`); what today's pages write keeps its spelling.
7. **Bounds are today's**: 2 to 8 parts a group, 4 deep, 3 processors a chain.
8. **In steps**: 1, the tree, with nothing sounding different (built); 2, Arrange and Mixer on the stage with their faces (built); 3, cell-ui's `Zones`, an axis cut into named zones, for Arrange's keys and Crossover's spectrum (built, cell-ui v0.17.0); 4, Arrange by range, drum, velocity or copy, and Merge (built); 5, groups of parts with a mixer and a chain of their own, and a part split over several instruments (built); 6, Crossover (built).

## Why

- A split and its join as one thing nests, so a keyboard split, a drum bus and a multiband effect are one mechanism, as layers were a first case of it.
- A tree is what a rack can draw (a split opens columns, a join closes them), so the layout follows from the play and nothing about it is kept.

## Consequences

- The mockups: [the stage](193/proposed-stage.png), [the four faces](193/proposed-faces.png).
- Built (step 1): `treeOf` reads a play as its own processors, the group of its parts and its main chain; `stageGraphOf` lays the graph out from it. `stageColumns` gives the parts' order and colours to the table and the graph alike, which had an order each: the score's, then the audio parts, then the live ones, an audio or a live part's column now in its own colour as on the graph.
- Built (step 2): the table has an Arrange card under the score, an outlet a part over the column it opens, saying the track and channel that part is, and a Mixer card around the parts' strips; the graph has an Arrange node between the score and its parts, and its Mixer opens on the same strips (`MixStrip`). A score of one part has nothing to split, and a ministage shows neither.
- Built (step 4): a part's notes, or every part's, split by key, velocity or drum, or copied, each part of the split through up to three processors of its own, and merged ([its card](193/built-arrange.png)). A group is a stage of the engine `arrange` whose values carry its parts and join under a key no page can write (`GROUP_KEY`, as the front panel's toggle is carried), so moving, keeping and marking a stage needed nothing new; `src/core/events/arrange.ts` holds its rules, `throughStages` runs it on a score, the rig checks its parts as it does a chain's own.
- Merge strikes a key once that parts strike together, as long and as hard as the most of them; struck again while it sounds, the first ends there, so no strike is lost and none hangs. A Merge stands on its own as well: over one part, the newest note alone makes any part play one note at a time.
- A part of drums takes Arrange, Merge and, inside a group, Transpose alone: a processor of cells reads the chords a part plays, and drums have none.
- Built (step 5): parts mixed in a group of their own, a drum bus, [under their strips](193/built-groups.png): each strip says where it is mixed, the Mixer, a group or a new one with another part, and the group has its processors of audio and a strip of its own, into the Mixer or the group around it. Its parts stand side by side, in the colours they had; on the graph it is a node between them and the Mixer.
- A group of parts is written in the mix by its parts' names (`mix.groups`), not as `split`, `parts` and `join` around them: the score's Arrange already splits them, so a split of its own would say nothing, and a part keeps its place, its chain and its strip as it goes in and out. It completes version 12, on `main` since the same morning, rather than making a version 13.
- What a group plays is on pieces of its own beside the live one: a part with processors of its own on one, the rest of the group's together on another, each held back until it is heard with the rest. With a Filter on a group the band is within 1 ms of itself ungrouped, and 34 ms off without that hold [measured: `tools/groups/e2e.mjs`, 2026-12-22].
- A group's level, pan and mute move as it plays with nothing played again, as an audio part's now do; putting a part in or out, or a processor on or off, plays it again. A tempo or a transposition moved while a part is on a piece of its own plays it again too.
- A part with several voices is split over them by key, drum or velocity, or copied to each as before ([its card](193/built-voices.png)): the chain's `split` beside its `layers`. A voice more takes the top, one taken off leaves its notes to its neighbour.
- Not yet: the keys played by hand and a setup's live parts pass a group by, since it runs over a score. What a device or this browser plays passes by a group's processors, and a performance rendered has a group's level but none of its processors, as it has none of a part's.
- The play's own processors stand after Arrange, not before it as decision 186 words it: each part's notes go through them on their own, so an arpeggiator there arpeggiates each part and not the whole. Nothing about how they play changed.
- Built (step 6): a Crossover stands on any chain of audio, a part's, an audio part's, a group's or the play's own, [its card](193/built-crossover.png) the spectrum of what reaches it cut into bands, each with up to three processors and a strip on the group's Mixer. It splits by frequency into 2 to 4 bands, into a middle and sides, into a left and a right, or into up to 8 copies; a part may hold a Crossover in turn. `src/core/audio/crossover.ts` holds its rules, `src/web/crossover.ts` its nodes, `playChain` runs it.
- It is a stage of the engine `crossover`, written `split`, `parts` and `join` as Arrange's group is, each part its `audio` and its strip. It completes version 12, on `main` since the same morning, as the groups of parts did.
- A crossover of the browser's own filters (fourth-order Linkwitz-Riley, the lower bands put in phase by an all-pass) sums back within 0.001 dB from 30 Hz to 18 kHz at 2, 3 and 4 bands [measured: `tools/crossover/e2e.mjs`, 2026-12-22]; two filters of the second order a band leave a hole of 42 dB where they cross. In cells it waits for a piece with more than one output (yggi/cells#1284).
- Bands are heard together, so a group waits for its slowest: a processor of audio adds its shell's ring, 1536 frames, 32 ms at 48 kHz, to the frame [measured: noise through a processor that does nothing against itself delayed by that much, 2026-12-22], so a band held back that long is in phase with one that is processed.
- Its edges, its strips and its processors' controls move as it plays with nothing played again; a part more, another way of splitting, or a processor on or off plays it again.
- Copies add up: two of the same sound are 6 dB louder, and are left so, since a copy is there to be mixed. A processor of audio at rest plays as loud as what goes in, on each side (#418, the owner's call of 2026-12-22: cells' card scale is divided out in `playChain`), so a band given one stays in its place; a Compressor still gives back what it takes away, as Web Audio's does.
- Not yet: a page of its own for Crossover and for Mixer, as Arrange has, and a spectrum on a Crossover within another.
- Sends and sidechains cross between parts, so they are no group: a tap by name, a decision of its own. Stem separation too.
