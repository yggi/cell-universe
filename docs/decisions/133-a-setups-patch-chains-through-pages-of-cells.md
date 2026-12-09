# 133 · A setup's patch chains through pages of cells

**Date:** 2026-12-09 · **Status:** accepted, built (the owner on #202: "format change for rung 5 accepted, go ahead") · Builds on [095](095-this-computer-leads-a-run-and-routes-midi-through-webmidis-matrix.md), [106](106-the-matrix-whole-keys-outputs-profiles-and-the-clock-heard-back.md), [129](129-a-setups-controls-turn-instruments-knobs.md) and [131](131-an-instrument-of-cells-played-by-hand.md)

## Context

A setup's patch passed what a device plays on to devices alone, and an instrument of cells could be played only from its own page.
A controller's notes through an arpeggiator into an instrument of cells belong to the setup, not to a performance (the owner on #202), and the instrument's keys already go through cells' `held_arp` over `&held` by hand (decision 131).

## Decision

1. **A crossing may end at a page of cells** (`setupPatchOf`, `docs/format.md`'s `patch`): `to` an instrument or a processor of cells, and `from` a processor, each a link; a crossing with no `channel` passes each as played (0). Format 7 is kept: a reader that doesn't know it takes the page for a device never plugged in, and passes nothing to it.
2. **Its chains are followed** (`chainsOf`, `src/core/setups/chains.ts`): from a device or this computer's keys, through at most one processor, into an instrument; into a page, the crossing's channel is the one its notes are taken from. What stops a chain is said: a page missing or of no kind notes go into, a processor passing to nothing, to a device or to another processor, an instrument passing on.
3. **While the app runs on the setup, its chains play** (`src/app/chains.svelte.ts`): the head is listened to, and its notes are pressed into the instrument on cells' live shell, the processor's fragment (its own id, or a piece's first `from`) over the keys held, as the instrument's own keys go through it by hand; one shell plays at a time.
4. **In the matrix** (`PatchBlock`): each page crossed into is a column beside the devices and a processor a row, crossed and taken out as a device is, never added to the setup's devices; under it, the chains running and how long their last note took to be heard.
5. **Checked** (`src/app/contrib/checks.ts`): the routing tier's _Chains into cells_ follows each chain, its pages in the library and its head plugged in; the sound tier's _Through a chain_ plays middle C into a chain's head and says when it was heard.
6. **The seed's processor over the keys held** (`processors/seed/keys-arpeggio`, seed 7): cells' `held_arp` over `&held`, the first a patch can cross a keyboard into.

## Consequences

- A fake Circuit Tracks' keys crossed into the seed's arpeggio and on into the saw bass are heard through it, and the routing tier follows the chain (`tools/seed/e2e.mjs`).
- A page column is offered only once the patch crosses into it: a page is added to the matrix by its page's `patch`, an agent, or a crossing written by hand; offering every instrument of cells as a column waits for a picker.
- A processor of the seed's own engines (decision 050) is no page of cells and can't be in a chain; a chain through two processors waits for cells to chain `&held`.
