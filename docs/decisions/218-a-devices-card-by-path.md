# 218 · A device's card, by path

2026-12-31 · Accepted (the owner approved [songs and scenes on fifth](https://claude.ai/artifact/8UUgjMDVsotgow9Jki4a4E), whose first step this is: "very good, all as recommended. go ahead") · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [087](087-a-devices-history-its-page-by-sides-and-its-documents.md) and [192](192-cells-pieces-sent-to-a-device.md)

## Context

fifth keeps its sets, patterns, patches, touch presets and layout as files on its card.
None of them could be reached from here: a card that broke took them with it, and one made elsewhere came by moving the card.
Songs will be folders of files there, so they need the same way in.

## Decision

1. **A device's files are reached by path**, in the folders its manifest's `files` names, over SysEx `52` to `5F` on its configuration port ([microcell's protocol](https://github.com/yggi/microcell/blob/main/docs/control-protocol.md), "Files"). One transfer serves every kind of file.
2. **The device says whether it can read a file**, with its own readers, before it takes it. Nothing here checks one first.
3. **A backup is a snapshot of the device** (decision 087): a placement a file, its slot the path, its item the file's bytes, kept once by hash. A second backup of an unchanged card adds nothing.
4. **Putting a backup back writes only what differs**, and leaves other files on the card alone.
5. **Asked first** (persistent where nothing is there, destructive where something is replaced or erased), and **what is replaced or erased is read back and kept first** (decision 004). Each change has its Undo.
6. **A plain read keeps what was backed up**: it doesn't list the card, so its snapshot places the card's files, and a device's slots of cells, as last known.

## Alternatives

- Numbered slots, as for pieces of cells (decision 192): another set of numbers to a kind of file, and a song's folder doesn't fit one.
- A page a file in the library, edited here: later, a kind at a time, as patches are (decision 216).

## Consequences

- Built: `src/core/devices/microcell/files.ts` (the messages), `transfer.ts` (bytes sent whole, shared with the slots), `files-model.ts` (what the fake answers); `src/app/drivers/microcell/card.svelte.ts` and `Card.svelte`, the _Card_ page under Manage.
- The messages are held to the firmware's: `fixtures/microcell/files-transcript.txt` is a conversation written by microcell's native test of its receiver. A change to the protocol changes that file in both repositories.
- The page is there once a unit runs a firmware whose manifest has `files` (fifth 0.0.0-next.19), its driver learned from it (decision 172).
- A file whose name has an accent, or whose path is over 96 characters, is counted and not reached.
- Read and simulated, not run on a unit.
