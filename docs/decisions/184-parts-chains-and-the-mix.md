# 184 · Parts, chains and the mix

**Date:** 2026-12-18 · **Status:** accepted, built (#350 steps 1 to 8: the names, the format in [format.md](../format.md), read in versions 7 and 8 and migrated; the owner's "go ahead, you can combine steps into one pr" 2026-12-18; steps 5's and 6's "go ahead" 2026-12-18, steps 7's and 8's 2026-12-19) (the owner, 2026-12-18: "a score can have slots, at the event-to-sound seam. each slot can be filled with a pipeline (event processors - instrument(s) - audio processors) (conceptually recursive …). at the end sits a mixer and another (main) audio processor chain"; "Format 8" chosen over two format-7 options; "go ahead" with step 1) · Builds on [012](012-what-an-item-is.md), [069](069-a-score-performed-part-by-part.md), [084](084-a-hull-a-mix-and-names-suggested.md), [133](133-a-setups-patch-chains-through-pages-of-cells.md), [137](137-names-settled-renamed-where-they-mislead-kept-where-context-tells.md), [180](180-audio-played-live-through-a-processor-of-cells.md) and [183](183-one-event-processor-contract-chains-of-three.md)

## Context

What plays sound was kept in three shapes: a performance's voicings (a part to a voice or an instrument of cells, through one processor, decision 166), a setup's patch (a device's or this computer's keys to a device or a page of cells, through up to three processors, decisions 133 and 183), and an audition (one instrument, its keys). Audio after an instrument (decision 180) and a level for each had no place, and nothing played two sources at once. The proposal [How sound is played: parts, chains and the mix](https://claude.ai/artifact/QfottN6AzyMWJu3JsUSssA) drew one model for all three.

## Decision

1. **`perform` plays a play**: parts, then their chains, then the mix, on one clock. A performance is a play whose parts come from a score; an audition is one whose instrument is pinned and whose part is the surface; an audition with accompaniment adds a score's parts beside it; a setup's live playing is one whose parts are its devices' keys.
2. **A part** is a named slot where events become sound: a score's part (`track:channel`, decision 069) or a live one (this computer's keys, a device's). "Seat" is not used: a part already says it.
3. **A chain** fills a part, in three stages: up to 3 event processors (decision 183); an instrument (a device's voice, an instrument of cells, this computer's synth) or **layers**, 2 to 8 chains in its place getting the same events (a stack or a split), nested at most 4 deep; then up to 3 audio processors (decision 180).
4. **The mix** is where chains end: a strip each heard through this computer (level 0 to 1, pan -1 to 1, mute, solo), then the **main chain**, up to 3 audio processors, then the outputs. A chain whose audio stays in hardware has a strip that says where it is mixed.
5. **Format 8 keeps them** ([format.md](../format.md)): a kind `chain`, a kind `play` in place of a performance's processor page of engine `perform`, a setup's `patch` becoming its parts with a `mix`; `migrateLibrary` takes 7 to 8.
6. **Words not used**: track (play-aeiou's is a part and its chain, jambot's a lane), slot (cells' and a bundle's), pipeline (chain is ours), rack. The hub's glossary has the rows (yggi/music-commons#95).

## Why

- **One model for three shapes**: a performance, a setup's patch and an audition differ only in what is pinned, so one engine, one editor and one graph serve them.
- **Recursion where it is wanted**: layers put chains in an instrument's place, so "each instrument can be another pipeline" without a second mechanism.
- **Format 8 over format 7** (the owner's choice): a play stored as one thing, not voicings, patch crossings and chains read into one model at every load.

## Consequences

- Steps 6 to 8 of #339 are superseded by #350; its steps 2 to 8 are the format, reading both versions into one model, the migration with the seed, layers and accompaniment, the mix, the computer's inner graph, auditions kept.
- `src/core/format/play.ts` reads and writes parts, chains and mixes; the app still plays them as today's voicings and crossings (`performanceOf`, `crossingsOf`), so layers play as voices of a part, and a chain's own audio stages are kept as written.
- Version 7 reads version 8's pages and version 8 still reads version 7's performances and `patch`, because the app writes version 8 before a library is upgraded; `migrateLibrary` rewrites the rest.
- A part that names a chain's page is written inline when the app keeps the play again (the page's link is not kept yet); a setup keeps a part as written while its crossings stand.
- A play's parts of another score play with it: each score laid beside the play's as an audition's accompaniment is (decision 160, `accompanied` in `src/core/perform/accompany.ts`), its parts' chains its voices; a score that can't be read is passed by with a warning.
- A play's live parts (`from`) run through their chains while it plays, in chains of their own (`along` in `src/app/chains.svelte.ts`) so that neither a setup's chains nor the play's stop the other.
- An audition with accompaniment can be played along: the accompaniment alone heard, the lead lit on the keys for a hand to play.
- A play's strips play as it plays (`mixed` in `src/core/perform/mix.ts`, found by a part's name): a voice of cells takes its level as its lines' gain in the piece's mix and its pan as `pan=` on its lines (`performancePiece`); mute and solo hold back a device's or this browser's notes; a device's level and pan stay its own, said so on the strip. A mix moved as it plays alone on cells' shell is swapped in on its beat (`mixLive`); a play from its own text with a mix plays from its notes.
- A setup's main chain runs while the app runs on it (`src/app/main-chain.svelte.ts`): the app's output played into each processor in turn on cells' shell and the last into the speakers, each adding its ring; edited on the setup's Patch tier. A take records the output before it.
- The computer's inner graph (`innerGraph` in `src/core/setups/inner.ts`, drawn by `src/app/setups/ComputerChains.svelte`): a row a live part, source, event processors, instrument or layers (a row each under it), audio processors and strip, then the main chain into the outputs; each stage warned where its page is gone or its device away. It opens on the computer's device page and on a setup's Patch tier; the computer's node in the setup's graph lists its chains a line each, linking there; a warned stage of the loaded setup's asks for attention on the computer (decision 175).
- An audition is kept as a play (`auditionPlay` in `src/core/perform/kept-audition.ts`, Keep on its play panel): its lead score's parts on its voice (none where played along), the accompaniment's parts with their score, this computer's keys a live part named `Keys` into its voice; kept in the setup the app runs on, the keys' part joins the setup's parts (`withLivePart`, one into the same voice replaced) and the play names the setup. Loading the setup plays the keys into the voice; the play itself starts from its page. A device voice's patch the audition chose is not kept yet.
