# 040 · Repositories: places outside the library, added as devices are, spoken to by adapters, their pages read in place or synced, each page's permission the least of three

**Date:** 2026-12-06 · **Status:** accepted (the owner, 2026-12-06: "repositories (like devices) … yggi/cells is a first addable repository … sync and backup via silverbullet-repository … users sharing their universe-library as repository … other public web sources as read-only repositories"; "work out the repository concept"; then "go ahead with the repository concept as proposed").

## Context

The library knows two places: its home (OPFS, mirrored to a folder, decision 015) and the devices (decision 013).
Other stores hold the same kinds of things: cells' seed and examples, a SilverBullet space, a friend's library, the web's sample collections.
Decision 015 already made a side of a sync an interface with adapters, and decision 005 named SilverBullet's API as the second remote.

## Decision

The concept is [repositories.md](../repositories.md); in short:

1. **A repository is a place**, as a device is: a page (`repositories/<name>`, `kind: repository`), added and removed, online while its address answers; its listing a snapshot of placements by path, so a question over placements spans the home, the devices and the repositories.
2. **An adapter is its code**, as a driver is a device's: decision 015's `Side` (list, get, put, remove) with capabilities (what it can write, a page's own permission, how its files become the library's kinds), pure where it can be and tested against a fake store.
3. **Four modes**: remote (read in place, a cache at home), pull, push and sync (decision 015's plan); the desktop mirror becomes a repository in mode sync.
4. **A page's permission is the least of three**: the adapter's, the repository's grant (`access`, `editable` paths), and what the page is (an adapter's made page is read-only); editing a read-only page copies it home as the person's, as an edit is made on a clone (decision 019).
5. **Credentials live in the browser, never in a page.**
6. **cells is the first repository**, remote and read-only at the pinned tag, its files read by cells; the person's own cells pages stay home and editable (decision 039).
7. **The format's third version** brings the kind, agreed with the concept; the words are written in the hub's glossary first.
8. **In the shell** (decisions 034 to 038), an adapter is a provider as a driver is (037): it declares a repository page's blocks and actions (add, remove, pull, push, sync, make a page mine); a repository is a query's source as a kind is (035); its pages are subjects as any page is, so ticking, tags and drops (036, 038) reach them where their permission allows.

## Why

- **One more place, not a new model**: items, placements and snapshots already cover "what is where"; a repository is one more where, so search, provenance and backup extend without a second system.
- **The adapter is the driver's twin**: the same ladder (read before write, a way back before a write), the same testing at a desk, and decision 015's interface reused rather than a second one.
- **Remote beside sync**: a large store (cells' seed, a server's library) is browsed without copying, and a small one kept close; the person chooses per repository.
- **A page, not a setting**: a repository is something pages refer to (`source`), synced and seen like a device; only its secrets stay in the browser.

## Why not the others

- **Repositories as settings outside the library** (as the mirror's handle is in IndexedDB): no format change, but a page couldn't link to where it came from, and a second device wouldn't know the repositories.
- **Importing everything** (no remote mode): cells' seed would be copied into every library and fall behind its tag.
- **"Driver" for both**: the glossary keeps driver for per-device code; a store is not a device model, and its capabilities differ.

## Consequences

- The format's version 3 is in [format.md](../format.md): `kind: repository`, its keys, no credential as a key; `migrateLibrary` moves version 2 by its page's `format` line alone; version 2's reader refuses an unknown kind, so a library of version 3 opened by an older app is named, not misread (cell-universe#37, rung 1).
- The mirror is a repository (rung 2): a folder picked is given its page, `repositories/<folder>`, adapter `folder`, mode `sync`, at its first sync, which then sends the page to the folder; a mirror kept from before is given it at its next sync, a library of version 2 moving to 3 then by its format line; the page shows it connected, syncs it, and Remove takes the page and stops this browser syncing, the folder keeping its files, with an Undo that connects it again; a page of a folder this browser hasn't connected offers to connect it; one folder mirrors the library at a time, as before.
- `node tools/repositories/e2e.mjs` runs that in headless Chromium, its folder picker stubbed with a folder in the browser's own storage: a version 2 library with a remembered mirror synced once, its page at home and in the folder, the library in version 3; removed, back with Undo, removed and added again from the repositories' view, one page (2026-12-06: passes).
- The words: **repository** is cells' already (`@yggi/cells/repository`, the query, fit and learn over fragments) and git's; **adapter** is decision 015's. The hub's glossary takes a row for each before code carries them (the charter's rule 11), proposed at yggi/music-commons with this decision.
- The cells repository (rung 3): adapter `cells` (`src/core/repositories/cells.ts`), at a tag, remote and read-only; at the pinned tag (`v0.34.0`) its 365 pages are read by cells in the worker of decision 039 from the files the app is built with, no network: 100 examples, 234 fragments each tagged with its folder's facet (an instrument's folder an instrument, a module's a processor), 24 crates (a folder each, and the examples), and the one document of fragments, `kinderlied`, a bundle of its 6 parts; they live beside the library, not in it (`src/app/remotes.svelte.ts`), in the tree under the repository's page and in its table.
- Another tag is listed by GitHub's git trees API (`api.github.com/repos/yggi/cells/git/trees/<tag>?recursive=1`, one request for every path) and read from its raw files (`raw.githubusercontent.com`, eight at a time), kept in the home's `.repositories/` (a dot folder: never a page, never mirrored); its documents aren't split into parts, since the pinned cells reads only its own.
- A query reads a repository, or any folder, as its source: `from repositories/cells where tags = bass`, `scores from repositories/cells` (`src/core/library/query.ts`).
- A remote page offers only what changes nothing (an action or a section says `remote`): Make it mine, a section saying where it is from, a crate's or a bundle's members as a read-only table; a link from a home page to one under a remote repository's page is the repository's to resolve, not a missing page.
- `node tools/repositories/cells-e2e.mjs` adds cells and measures the listing: no long task over 50 ms on the page, nothing written home but the repository's page (2026-12-06: none at all).
- Editing cells pages (rung 4) took step 2 of repositories.md: the text edited here, cells reading each change ([decision 041](041-cells-text-edited-here.md)), which moves decision 003.
