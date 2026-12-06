# Agents

cell-universe is the family's library for devices and formats: samples, patches, projects and configurations, local-first, across every device a driver speaks to. **Start with [docs/MEMORY.md](docs/MEMORY.md)**; [docs/INDEX.md](docs/INDEX.md) lists every page. The family of music projects and its rules: [yggi/music-commons](https://github.com/yggi/music-commons).

## State

Phase 0 under way: the library's format, version 3 ([docs/format.md](docs/format.md), decisions 012 and 040: recordings, scores, instruments, processors, data, bundles, crates, devices, repositories), read and migrated from versions 1 and 2 by `src/core/format/`; Circuit Tracks packs read, composed and built as bundles (`src/core/circuit/`, `src/core/library/compose.ts`, decision 009); recordings imported and rendered for a device (`src/core/audio/`, decision 010); MIDI files read and played as scores (`src/core/midi/`, `src/app/player.ts`); devices found by port, added as pages and read into snapshots by their drivers (`src/core/devices/`, decision 013): the Circuit Tracks' two current patches, the EP-133's identity and its samples (`/sounds` listed and pulled as WAVs, through `@yggi/ep133-sysex` at a tag); the app in three panes sized by hand, one tree (devices with what they hold, the kinds, the tags), a view by kind or by driver, its actions, its context's sections and its tables' columns declared by providers for where the person is, how pages relate derived in core and shown at a page's foot, every list of pages a query and one table, a note's ```query blocks drawn live as saved views, ticked pages a subject of their own, a page's centre the blocks providers declare and each driver a provider, drops what a subject is declared to take (`src/app/`, `src/app/contrib/`, `src/app/drivers/`, `src/core/library/relations.ts`, `src/core/library/query.ts`, decisions 017, 032, 034 to 038); served on GitHub Pages (decision 011); a driver's remote control plays its device live by the vendor's documented MIDI, the Circuit Tracks' and the EP-133's as webmidi's panels drawn as the device stands, what the face doesn't show in blocks below it (`src/core/devices/*-control.ts`, decisions 020 and 021), asking first before a change the device keeps or a loss (decision 022); pages renamed, tagged, copied and deleted with an Undo, tags in a view of their own, toasts, a palette on Ctrl K (decision 023). Record takes a take from an audio input by gain, trigger and release, previewed until armed, written in a worker (`src/core/audio/take.ts`, `src/web/recorder/`, `src/app/Record.svelte`, decision 024), a take each trigger or one direct, each a page as it ends, the session's takes played, chopped, renamed or dropped in the view, a monitor (decision 031), drawn with `@yggi/cell-ui` at a tag (decision 025), the sample editor's region, fades and cuts cell-ui's edit layers over its views, a harmonograph tuned to the selection's pitch and a scalogram beside them (decision 028), a bounce at a rate and depth of its own, resampling as an edit (decision 029), a page's waveform drawn from peaks kept in `.peaks/` before its file is read (decision 030), tags suggested from a recording's measured features (`src/core/audio/features.ts`, decision 033); the person's cells fragments and pieces imported as cells writes them, filed as cells' learned layer by their folders' facets, listed beside the seed with their neighbours in a Cells view, heard and rendered into recordings, all by `@yggi/cells` v0.34.0 in a worker (`src/core/cells/`, `src/web/cells/`, `src/app/contrib/cells.ts`, decision 039); crates and bundles organised in their views, a bundle by its layout, pages moved with their links, every question an in-app dialog (decision 026); a MIDI log both ways that only listens, traces recorded, imported and read as pages, a tap for a vendor's web tool, controls named by drivers and learned on device pages (decision 027). Nothing is written to a device yet; the library at home in OPFS, mirrored both ways to a desktop folder (`src/core/sync/`, `src/web/mirror.ts`, decision 015), that folder a repository with a page of its own, added and removed with an Undo, its adapters as data in `src/core/repositories/` (decision 040, cell-universe#37).
The shape is [docs/shape.md](docs/shape.md); the order of work [docs/roadmap.md](docs/roadmap.md); what is undecided [docs/questions.md](docs/questions.md).

## Tools

- `npm run verify`: everything a push needs: `check` (the purity typecheck of `src/core/`, the full typecheck, svelte-check), `format:check`, the tests. Its first run in a clone points git at `.githooks/` (`tools/hooks.mjs`), whose pre-push hook runs it and blocks a push that fails; never bypass it with `--no-verify`.
- `npm run dev`: the app; `npm run build`: the app as Pages serves it, in `dist/`; `npx vitest run src/core/format/library.test.ts`: one file while iterating.
- `node tools/record/e2e.mjs`: Record end to end in headless Chromium, its fake microphone playing a known file, the page stalled 2000 ms mid-take, then a direct take and the first opened in the editor (about 30 s, by hand, not in verify; decisions 024 and 031).
- `node tools/page/e2e.mjs`: a 300 s take imported and its page opened three times in headless Chromium, the waveform drawn under 100 ms, then no long task over 50 ms as its file arrives or its analysis runs (about 40 s, by hand; decision 030).
- `node tools/features/e2e.mjs`: three recordings of known sound imported, the batch pass of suggested tags run and taken, no long task while measuring (about 20 s, by hand; decision 033).
- `node tools/cells/e2e.mjs`: a fragment, a piece, a bare `.cells` text and prose imported, the fragment filed under bass and its neighbours checked, heard, the piece rendered into a recording, no long task over 50 ms (about 30 s, by hand; decision 039).
- `node tools/repositories/e2e.mjs`: a library of version 2 with a mirror synced, given its repository page and version 3, removed, back with Undo, added again, its folder picker stubbed with an OPFS folder (about 20 s, by hand; decision 040).
- `npm run vectors`: rewrites `fixtures/vectors/rendition.json` from `src/core/audio/vectors.ts`; a test fails when it is stale. Run it with any change to a rendition's steps, and bump `RENDITION` (decision 010).

## Layers

- **`src/core/`**: pure, no DOM, no Node, no timers (`tsconfig.pure.json` typechecks it with no host types). The format's reader lives here.
- **`src/web/`**: what the browser hands core (compression, hashing) the library's home in OPFS (`store.ts`) and its mirror in a picked folder (`mirror.ts`, decision 015).
- **`src/app/`** and `src/App.svelte`: the app, Svelte 5, a view per file, its state in `*.svelte.ts`, its colours as tokens in `theme.css`, a driver's device views in `drivers/`; it may import core and web, never the other way.
- **`public/`**: the manifest, the icons and the service worker, copied as they are (decision 011).
- `fixtures/circuit/tiny.circuittrackspack` is written by `tools/fixtures/make-circuit-pack.py` (Python's zipfile, an independent writer).

## Rules

Enforced: the purity of `src/core/`; Prettier owns whitespace; `tools/docs.test.ts` holds every docs page in `docs/INDEX.md`, every relative link resolving, every decision in `docs/MEMORY.md`.

Judgment (nothing checks these; you do):

- **A device is never written on a guess.** A driver writes only what a vendor documents or what a vendor's own tool was recorded doing, only to a device with a known way back, and only after a snapshot of what it overwrites ([decision 004](docs/decisions/004-writes-follow-others-and-need-a-way-back.md)).
- **A fact about a device names its source** (a vendor document, a recorded trace, a sibling's file at a commit) and whether it was run on hardware or read.
- **The library's files are ours**: markdown pages with frontmatter beside their attachments, readable by SilverBullet and by nothing in particular ([decision 005](docs/decisions/005-the-library-is-a-folder-of-pages.md)).
- **Cells means what cells says.** A cells item is a fragment file read with `@yggi/cells` at a tag; nothing here re-parses or re-implements the language, and nothing here edits or plays a piece: that is Cell studio's ([decision 003](docs/decisions/003-cells-items-are-fragment-files.md)).
- **A word another project uses differently is written in the hub's glossary** before a file here carries it (the charter's rule 11); a device's per-device code is a **driver**, never a plugin.
- A decision with a rationale gets `docs/decisions/NNN-slug.md` and a line in `docs/MEMORY.md`.
- Code lifted from a sibling says where from in its first comment (`Lifted from yggi/<repo> <path> @ <commit>`).
- Docs say what is true now and why, one sentence to a line.

## Working

- Work on the branch the session gives you; never push to `main`; **agents don't merge**. Open a pull request with what and why, the commit verified, and follow-ups; keep it a draft while it moves.
- **Just do, no comment:** typos, nits, an added test, fixing a check you broke. **File an issue instead of widening it:** anything out of scope you notice. **Stop, push back, recommend:** any write to a device a decision doesn't cover, a change to the library's file format, anything that changes what goes on the wire, anything irreversible or outward-facing.
- An issue meant for an agent states each bound as a number (a size, a count, a time), or says "choose it and name it".

Lifted from yggi/webmidi AGENTS.md @ 7acb327, cut to a project with no code yet.
