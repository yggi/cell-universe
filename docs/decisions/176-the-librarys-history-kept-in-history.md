# 176 · The library's history kept in `.history/`

**Date:** 2026-12-18 · **Status:** accepted, built (the owner chose "In the library (.history/)" on 2026-12-18, #332 step 3a) · Builds on [062](062-one-history-of-the-librarys-changes.md), [121](121-a-recordings-head-plays-at-once.md), [174](174-the-home-a-status-grid-its-history-in-the-context.md) and [175](175-attention-declared-once-and-a-pages-story.md); amends the format's rule that a dot folder is not the library's

## Context

The History (174) listed the changes (062) and the moments of attention (175) of this visit alone: a reload emptied it.
A change keeps the bytes it overwrote so it can be undone; kept for good, those would be a second library.

## Decision

1. **Each change and each moment is a line of JSON** (`HistoryEntry`: when, change or moment, its words, who, the paths it touched or the page it is about; never bytes) in the month's file, `.history/2026-12.jsonl`, written as it happens, beside the change and never through it (keeping the history is nothing to undo).
2. **`.history/` is the one hidden folder that is the library's**: readers still skip it as a page or an attachment; a folder mirror syncs it both ways (`walkFiles`' `kept`, `directorySide`); a SilverBullet space lists no hidden folder, so there it stays home; caches (`.renditions/`, `.peaks/`, `.heads/`) stay unsynced and deletable.
3. **Read back as the library opens**: this month's file and the last's, the newest 500, in the History beside this visit's, scoped as it is (a page's by its paths and subject); a change read back is read, not undone.
4. A line that doesn't read is skipped, so a file edited by hand or cut short costs only that line.

## Why

- **The history belongs to the library**: kept in it, it goes to its folder and another machine, as its pages do; kept in a browser it would be lost to the next.
- **Words, not bytes**: what happened is small and readable; how to undo it is this visit's (062) and would double the library if kept.
- **A file a month** keeps each write small and lets an old month be deleted by hand.

## Consequences

- `docs/format.md` names `.history/` among the hidden folders, as the library's own.
- Not in an export's zip (its paths are the library's pages and attachments alone) nor in a SilverBullet space: both follow-ups if wanted.
- `tools/home/e2e.mjs` holds the history written to `.history/` and read back after a reload; `history.test.ts` its lines.
