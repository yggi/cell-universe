# 083 · The space written as it was listed, its kept files bound, a library moved whole

**Date:** 2026-12-07 · **Status:** proposed (cell-universe#104, the three follow-ups decision 060 left).

## Context

Decision 060 made a SilverBullet space the library wherever the app is served beside one, and left three things open in its consequences.
A write to the space between its listing and the sync's `PUT` was overwritten; the files kept in `.remote/` had no bound; a library kept only in GitHub Pages' browser storage came to a space only by its mirror's folder.
SilverBullet 3.0.1, run here through `tools/local/up.mjs`: `If-None-Match: *` on a `PUT` refuses an existing file with 412; `If-Match: "sha256:<hex of the bytes>"` is checked against the file on disk with no `GET` first, and a stale hash, a file edited on disk or a missing file is refused with 412; the `"sha256-typed:…"` ETag a `GET` answers is not taken by `If-Match`; `DELETE` honours `If-Match` alike; `HEAD` answers `X-Last-Modified`.
Each origin has its own browser storage, and SilverBullet answers no other origin (decision 060), so the app at Pages can't send its library to a stack.

## Decision

1. **A sync writes a file only as it listed it** (`Expect` and `ChangedSince` in `src/core/sync/mirror.ts`): each put and removal names what it expects there, absent or the listed token with the hash the last sync kept for it (`Synced.hash`); a side that finds otherwise refuses, the file is left in the report's `later` with its old state, and the next sync, seeing it changed, copies or merges it.
2. **The space checks by hash** (`src/web/silverbullet.ts`): `If-None-Match: *` for a new file, `If-Match: "sha256:<hex>"` where the hash is known, else a `HEAD` of `X-Last-Modified` against the token; 412 is `ChangedSince`. A mirror's folder checks the file's time before it writes (`src/web/mirror.ts`). The app says how many were left for the next sync and lists them under the conflicts.
3. **`.remote/` is held to 500 MiB** (`KEPT_BOUND`, `toLetGo` in `src/core/sync/kept.ts`): each file fetched or read again is noted in `.remote/kept.json` with its size and when it was used, and past the bound the least recently used go first, never the one just kept.
4. **A library moves whole as one archive** (`writeArchive`, `takeArchive` in `src/core/library/archive.ts`, `src/app/archive.ts`): Export writes every file of the library, those left in a space fetched, dot folders left out, into one zip of at most 1 GiB (`ARCHIVE_BOUND`); Import's "A library's archive" takes one in as one change with an Undo, adding what the library lacks, leaving what it has and naming those that differ, the fresh library page this app writes giving way to the archive's; a path with `..`, a dot folder or none is passed over and named.

## Why

- **A hash, not a time**: the space's `If-Match` takes a hash it computes from the file on disk, so a change made in SilverBullet's editor or the folder is caught however its time stands; the sync already holds the bytes it wrote.
- **Left for the next sync, not failed**: the change made here is still at home, and the next sync sees both sides changed and merges as decision 015 does, so nothing is lost and nothing waits on the person.
- **Least recently used**: what was heard last is what is heard next; a file let go is fetched again from the space when wanted.
- **An archive, not a send**: no origin can reach another's storage or a space it isn't served beside, and a zip is a file the person carries as they choose; taking in never overwrites, so a library moved twice or into one that has grown loses nothing.

## Why not the others

- **SilverBullet's `GET` ETag**: its `If-Match` doesn't take it, and keeping it beside each token would need a `GET` of every file.
- **A bound by count or age**: a few long takes would still fill a tablet.
- **The archive overwriting what differs**: the space is the library; what it holds was written there on purpose, and a page differing is named for the person to choose.

## Consequences

- `nix-shell --run 'node tools/local/e2e.mjs'` (about 40 s, by hand; 2026-12-07: passes): a page changed in the space while the app writes it is refused with 412 and both changes are in the folder after the next sync; `.remote/kept.json` indexes the file fetched; the app served as files at another address exports its library, and the stack's app takes it in, a page only Pages had reaching the space's folder and the space's own left.
- A library over 1 GiB moves by its mirror's folder being the space's, as before.
