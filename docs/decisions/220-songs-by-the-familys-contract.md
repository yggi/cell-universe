# 220 · Songs by the family's contract

2026-12-31 · Accepted (the owner approved [songs and scenes on fifth](https://claude.ai/artifact/8UUgjMDVsotgow9Jki4a4E), whose second step this is: "very good, all as recommended. go ahead") · Builds on [203](203-a-sequencer-played-by-the-familys-rules.md) and [218](218-a-devices-card-by-path.md)

## Context

A score's play is to be sent to fifth and played there with nothing attached, and a song made on fifth's tracks is to come back as a score.
Both are the same thing: clips on tracks, put together as scenes, in an order.
What starts when, and where in a clip, has to be the same here, on the device and in cells' own arrangement, or a song would sound different once sent.

## Decision

1. **A song is the family's `song` contract**, `contracts/song/` in yggi/music-commons, version 1: a folder of `song.json`, `clips/` and `instruments/`, its problems in words, and what is played at each bar line, with vectors.
2. **Here it is `src/core/perform/song.ts`**: `songProblems` and `notesProblems` before a song is sent or taken, and `Conductor`, which plays one a bar line at a time, held to a copy of the vectors beside it.
   microcell's `brain/song.h` and `brain/conductor.h` are held to the same, and cells' player to those of them a text can say.
3. **A song is a device's file, not a new kind of item**: a play is split into one as it is sent, and one taken from a device is joined into a score and its play.
   The library's format does not change.

## Why

- **A contract rather than shared code**, as for the sequencer (203): the firmware is C++, the app TypeScript, and what must be equal is what is heard.
- **cells' rules, not new ones**: a scene is one step of a selector over sections, and `restart`, `resume` and `free` are cells' words for what switching a part on again does to its time, so a song has a cells text and back.

## Gaps

- Nothing takes a song yet: the join is a later step (a play is sent as one since [222](222-a-play-sent-to-a-brain-as-a-song.md)).
