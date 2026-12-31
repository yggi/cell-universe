# 217 · A device's chain of processors of cells

**Date:** 2026-12-31 · **Status:** accepted, the rule built; handing a chain to the device is not built yet (the owner, 2026-12-31, on the [plan](https://claude.ai/artifact/MqCz6FCcKjcT17EAww9Ztj)'s step 5: "Chains of cells processors") · Amends [183](183-one-event-processor-contract-chains-of-three.md) point 4 · Builds on [003](003-cells-items-are-fragment-files.md), [188](188-processors-in-cells-into-devices.md) and [192](192-cells-pieces-sent-to-a-device.md)

## Context

Decision 183 lets a chain hold one processor of cells, its last: this app plays a piece of cells on cells' live shell, one at a time, and nothing here composes two pieces (003).
fifth runs every track's notes through processors of cells before the track's gear, whatever that is (yggi/microcell#228). Each processor's notes are the next one's keys, handed on with their frame, so one after another stays in time (an arpeggiator after the sequencer plays 0.3 ms behind it).
The owner chose chains of processors of cells, up to three in a row, on fifth and here alike, over one processor of cells per track.

## Decision

1. **A device may run a chain of processors of cells** before its parts' gear. Its manifest says how many in a row and which control chooses each: `"cells":{"plays":["instrument","processor"],…,"chains":{"links":3,"control":"t{track}.p{link}"}}` (`ManifestCells.chains`). Each link is the slot of a piece sent to it, 0 for none.
2. **Into such a device, a chain's processors of cells may be several in a row**, up to the device's `links`, after any that run here (`chainsOf`'s `runsOn`). Such a chain is `there`: those processors are the device's to play. The app plays the ones that run here and sends their notes to the device as they leave them (`src/app/chains.svelte.ts`).
3. **Everywhere else 183 stands**: into an instrument of cells, or into a device that runs no chains, a processor of cells is a chain's last. A processor run here after one of cells is still a problem, because the device runs only cells'. A fourth processor and a loop are problems as before.

## Why

- **One chain, two places to play it**: the same pieces in the same order play on fifth without this app, and the patch here says so instead of calling it a problem.
- **Cells stays cells (003)**: nothing here composes the pieces. The device plays each piece as cells wrote it and hands its notes to the next.

## Consequences

- Handing a `there` chain to its device is not built yet: sending each processor to a slot (192's library writes, which fifth takes for processors too) and setting the track's `t<n>.p<k>`. Until it is, such a chain plays only what runs here, and the device plays what its links already hold.
- `src/core/setups/chains.test.ts` holds the rule.
