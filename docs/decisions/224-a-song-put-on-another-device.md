# 224 · A song put on another device

2027-01-01 · Accepted (the owner approved [songs and scenes on fifth](https://claude.ai/artifact/8UUgjMDVsotgow9Jki4a4E), whose later list has protocell playing the same files, and asked for it: "start on the later list") · Builds on [218](218-a-devices-card-by-path.md), [222](222-a-play-sent-to-a-brain-as-a-song.md) and [223](223-a-song-taken-from-a-brain-as-a-score-and-a-play.md)

## Context

A song is a folder of files by a contract of the family's, and fifth is no longer the only device that plays one: protocell takes the same folder into its flash and plays it alone, as far as it has the sounds for it.
It has no tracks of its own, so a play goes there as a list of notes ([206](206-whole-plays-sent-to-a-device.md)), not as a song.

## Decision

1. **_Put on …_ beside each song and each scene on a Card page**, for every other device plugged in whose manifest has `/songs` among its `files`.
2. **The folder goes as it is**, read from the one and kept (218), written to the other as 222 writes one: asked first, what it replaces kept, `song.json` last, a failure put back, its Undo.
   A scene goes among the songs where the other device keeps no scenes.
3. **An instrument the other lacks is brought along**: one the song names but doesn't bring, which the device has none of by that name, is encoded from the library's instrument of that name.
4. **What the other won't play is said before it is sent**, for a device without tracks: tracks on sounds that aren't instruments of cells, more of those than it has parts, processors, and what scenes set besides mute, solo, swing and chance.
   An instrument nobody has is said for every device.
5. **It is played there by its number**, in the order of the names (`play.song`), which the message says.

## Why

- **Files, not a conversion**: what the other device makes of a song is its firmware's to say, and the same folder can go back.
- **From the device's card, not from the play**: a play can go to protocell already; what couldn't was music made on fifth.

## Consequences

- Built: `songMoved` in `src/core/devices/microcell/songs.ts`, `copySong` in `src/app/drivers/microcell/songs.ts`, `Card.svelte`.
- An instrument of cells' level is written as its square root, as the other sounds' is: fifth's cells hear a volume squared, and a part at half its level had played at a quarter.
- Run in a browser against the models of both (`tools/microcell/songs-e2e.mjs`), not on a unit yet.
- It shows once protocell's manifest names its files, which the firmware that plays songs does.

## Gaps

- fifth's built-in instruments that neither protocell nor the library has are silent there.
- The page is called Card on protocell too, whose files are in its flash.
