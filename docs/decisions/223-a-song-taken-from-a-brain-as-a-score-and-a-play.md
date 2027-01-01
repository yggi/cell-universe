# 223 · A song taken from a brain as a score and a play

2026-12-31 · Accepted (the owner approved [songs and scenes on fifth](https://claude.ai/artifact/8UUgjMDVsotgow9Jki4a4E), whose sixth step this is: "very good, all as recommended. go ahead") · Builds on [210](210-layer-pages-values-by-address.md), [218](218-a-devices-card-by-path.md), [220](220-songs-by-the-familys-contract.md) and [222](222-a-play-sent-to-a-brain-as-a-song.md)

## Context

Scenes made on fifth, and songs put in order there, stay on its card.
222 sends a play there as a song; nothing brings a song back to be written on, performed on other instruments or kept as music rather than as files.

## Decision

1. **_Take as a score_ on fifth's Card page, beside each song and each scene kept by itself**, reads its folder, keeps the files as they are (218) and makes two pages: a score and a play of it, in one step with one Undo.
2. **The score is a text of cells**: each clip a section with its lines, the order a selector over the sections named by the scenes, a clip's restart in the same word, a scene's tempo in the tempo line, and a voice for each track.
   Beside it is its MIDI, as cells writes it, so each track is a part.
3. **What a pattern does by itself is written as what it plays**: swing, ratchets, ties, chances, Euclid lanes, flips and arpeggios.
   What cells has no words for is left out and named: controls a scene sets besides its tempo and mutes, touch motion, locks, drift of a Euclid lane, processors on a track.
   A track's processors stay on its settings all the same, and the song sent back names them and brings their files again (contracts/song, minor 1), from the songs kept of the card.
4. **The play puts each track on what it had there, where that is here**: the library's instrument of cells of the same name, or the synth the setup cables to that out.
   Otherwise an instrument of cells that fits its range stands in, and the part's name says so: `T4 kit_808 (Drum kit)`.
5. **The track's settings are the play's `set`** (210), addressed to fifth: `[[devices/fifth]].t4.cutoff`.
   A track's control at rest is left out, since sending a track sets every control of it.
   Its volume and pan are the part's strip.
6. **Sent back (222), a part whose stand-in is still there plays fifth's own sound again, set as it was**; one put on another instrument here goes as that instrument; a strip moved or a knob turned here is taken from here.

## Why

- **A text, not a table of clips**: a score of cells is what the library plays, edits and splits already, and its sections are what 222 cuts at, so the way back needs nothing new.
- **Stand-ins rather than silence or a plain synth**: most songs made on fifth use its 32 built-in instruments, which the library doesn't have.
- **The name of the part holds the track and the stand-in**: a play's format stays as it is, and the person reads the same thing the send does.

## Consequences

- Built: `src/core/perform/song-lines.ts` (what a clip plays), `song-join.ts` beside it (the text), the way back in `src/core/devices/microcell/songs.ts`, `midiIn` in `src/core/cells/sections.ts`, `takeSong` in `src/app/drivers/microcell/songs.ts` and `card.takeFolder`.
- Five pieces of cells split by 222 and joined again play the same notes.
- A song using every kind of step and lane was played by fifth's own player on a computer (yggi/microcell @ 62bdfbd, `fixtures/microcell/song-heard.json`): the joined text plays the same 945 notes, each at its time, with its key and velocity, its length within a tick.
- Run in a browser against fifth's model (`tools/microcell/songs-e2e.mjs`): a song sent, taken and sent back has the same controls, instruments and notes; not on a unit yet.
- fifth's manifest is kept again from microcell's Pages (@ 62bdfbd), with its `/scenes` folder.

## Gaps

- How an instrument's knobs are turned on fifth isn't heard here: `k1` to `k8` are places in the firmware's order (222), kept in `set` and sent back.
- A pitched clip keeps at most 8 levels of velocity, and each level is a line of its own: a level that is a line doesn't start again with its section in cells 0.43.
- Chances are drawn by cells here and by fifth there: the odds are the same, the draws aren't.
- Tracks sent back are numbered in the order of the parts, so a song that leaves track 2 empty comes back without the gap.
