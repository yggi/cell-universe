# 184 · Parts, chains and the mix

**Date:** 2026-12-18 · **Status:** accepted; the names, and the format written down in [format-8.md](../format-8.md) (#350 step 2, the owner's "go ahead" 2026-12-18); its reading, its migration and the code follow in #350's steps (the owner, 2026-12-18: "a score can have slots, at the event-to-sound seam. each slot can be filled with a pipeline (event processors - instrument(s) - audio processors) (conceptually recursive …). at the end sits a mixer and another (main) audio processor chain"; "Format 8" chosen over two format-7 options; "go ahead" with step 1) · Builds on [012](012-what-an-item-is.md), [069](069-a-score-performed-part-by-part.md), [084](084-a-hull-a-mix-and-names-suggested.md), [133](133-a-setups-patch-chains-through-pages-of-cells.md), [137](137-names-settled-renamed-where-they-mislead-kept-where-context-tells.md), [180](180-audio-played-live-through-a-processor-of-cells.md) and [183](183-one-event-processor-contract-chains-of-three.md)

## Context

What plays sound was kept in three shapes: a performance's voicings (a part to a voice or an instrument of cells, through one processor, decision 166), a setup's patch (a device's or this computer's keys to a device or a page of cells, through up to three processors, decisions 133 and 183), and an audition (one instrument, its keys). Audio after an instrument (decision 180) and a level for each had no place, and nothing played two sources at once. The proposal [How sound is played: parts, chains and the mix](https://claude.ai/artifact/QfottN6AzyMWJu3JsUSssA) drew one model for all three.

## Decision

1. **`perform` plays a play**: parts, then their chains, then the mix, on one clock. A performance is a play whose parts come from a score; an audition is one whose instrument is pinned and whose part is the surface; an audition with accompaniment adds a score's parts beside it; a setup's live playing is one whose parts are its devices' keys.
2. **A part** is a named slot where events become sound: a score's part (`track:channel`, decision 069) or a live one (this computer's keys, a device's). "Seat" is not used: a part already says it.
3. **A chain** fills a part, in three stages: up to 3 event processors (decision 183); an instrument (a device's voice, an instrument of cells, this computer's synth) or **layers**, 2 to 8 chains in its place getting the same events (a stack or a split), nested at most 4 deep; then up to 3 audio processors (decision 180).
4. **The mix** is where chains end: a strip each heard through this computer (level 0 to 1, pan -1 to 1, mute, solo), then the **main chain**, up to 3 audio processors, then the outputs. A chain whose audio stays in hardware has a strip that says where it is mixed.
5. **Format 8 keeps them** ([format-8.md](../format-8.md), #350 step 2): a kind `chain`, a kind `play` in place of a performance's processor page of engine `perform`, a setup's `patch` becoming its parts with a `mix`; `migrateLibrary` takes 7 to 8.
6. **Words not used**: track (play-aeiou's is a part and its chain, jambot's a lane), slot (cells' and a bundle's), pipeline (chain is ours), rack. The hub's glossary has the rows (yggi/music-commons#95).

## Why

- **One model for three shapes**: a performance, a setup's patch and an audition differ only in what is pinned, so one engine, one editor and one graph serve them.
- **Recursion where it is wanted**: layers put chains in an instrument's place, so "each instrument can be another pipeline" without a second mechanism.
- **Format 8 over format 7** (the owner's choice): a play stored as one thing, not voicings, patch crossings and chains read into one model at every load.

## Consequences

- Steps 6 to 8 of #339 are superseded by #350; its steps 2 to 8 are the format, reading both versions into one model, the migration with the seed, layers and accompaniment, the mix, the computer's inner graph, auditions kept.
- Until step 3 the code keeps today's names: `voices`, `patch`, `Chain` (`src/core/setups/chains.ts`).
