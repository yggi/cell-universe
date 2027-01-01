# 222 · A play sent to a brain as a song

2026-12-31 · Accepted (the owner approved [songs and scenes on fifth](https://claude.ai/artifact/8UUgjMDVsotgow9Jki4a4E), whose fourth step this is: "very good, all as recommended. go ahead") · Builds on [206](206-whole-plays-sent-to-a-device.md), [218](218-a-devices-card-by-path.md) and [220](220-songs-by-the-familys-contract.md)

## Context

fifth plays songs from its card, each a folder of clips, scenes and an order (yggi/microcell#231).
A play here is a score with an instrument for each part; protocell takes one as a list of notes (206), which can be started and stopped but not worked with.
On fifth a play should come apart into scenes and clips, so that a verse can be launched, varied and put in another order.

## Decision

1. **_Send to a device_ on a play's page offers a brain whose card keeps songs** (`/songs` among its manifest's `files`, a route and a channel a track) beside the devices of 206.
2. **Each part goes to a track, on what it plays on here where fifth can reach it**:
   an instrument of cells goes with the song and plays on fifth's cells;
   a synth the setup cables to one of fifth's outs plays there, on its channel;
   anything else plays on fifth's SAM2695 by its General MIDI program, or one chosen by its range, and which parts those are is said before it is sent.
3. **It is cut into scenes where the score's sections begin**, as cells reads them, and where its tempo changes.
   A score with no sections is cut into blocks of 16, 8 or 4 bars where that keeps at most three quarters of its notes, and is one scene otherwise.
   Sections off the bar lines are not used: a song's scenes begin at bars.
4. **A clip is steps where steps play exactly the same notes**, so it can be edited on fifth's grid, and notes as written otherwise.
   What repeats inside a scene is kept once, and a clip two scenes share is one clip.
5. **An instrument's knobs are written into the instrument sent**, as values of its text.
   A song's `k1` to `k8` are places on fifth's page, which the firmware counts in another order than the panel here for 15 of the 28 instruments compared.
6. **What isn't in it is said before it is sent**: this browser's effects, moves of knobs, live parts, parts beyond eight (those of one sound are joined first, then those with fewest notes left out), notes beyond the voices fifth has.
7. **It is written as any file on the card is** (218): asked first; a song there by its name is read back and kept, only what differs is written, `song.json` last, what the new one has no use for erased; a failure puts the folder back as it was; its Undo.
8. **It starts on fifth**, chosen on its Songs screen: nothing here changes what fifth plays.

## Why

- **Split rather than one long scene**: the six pieces of cells measured keep 174 notes of 1502 (pop), 196 of 685 (Korobeiniki), 127 of 1726 (brothers), 469 of 1893 (onemore), 228 of 1952 (Zelluläre Aktivität) and all 1765 of BWV 847, in 4 to 7 scenes.
- **Worked out here**: processors of events run before the split, so the song needs none of them and sounds as the play does.
- **Every control of a track of its own sounds is written, at rest where the play says nothing**: a control a song leaves out keeps the value of the song before.

## Consequences

- Built: `src/core/perform/song-split.ts` (the split, and `songNotes`, which plays one back), `src/core/cells/sections.ts`, `src/core/devices/microcell/songs.ts` (tracks, controls and files), `src/app/drivers/microcell/songs.ts` and `card.putSong`.
- The six pieces, written as files here, were read by microcell's own readers and played by fifth's own song player on a computer: each note at the tick, with the length and velocity the split says.
- Run in a browser against fifth's model (`tools/microcell/songs-e2e.mjs`), its files read by the firmware's readers; not on a unit yet.
- fifth's manifest is kept again from microcell's Pages, with its songs, its routes to cells and the chip, and its chains.

## Gaps

- A tempo outside fifth's 40 to 240 is halved or doubled, its bars with it.
- A play's processors stay notes, worked out here: fifth's own chains (217) are used only by a song that came from there with them ([223](223-a-song-taken-from-a-brain-as-a-score-and-a-play.md)).
- A song on fifth's card is taken here by [223](223-a-song-taken-from-a-brain-as-a-score-and-a-play.md).
- The knobs of a sent instrument rest where the play had them, and fifth's page shows them from there.
