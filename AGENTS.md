# Agents

cell-universe is the family's library for devices and formats: samples, patches, projects and configurations, local-first, across every device a driver speaks to. **Start with [docs/MEMORY.md](docs/MEMORY.md)**; [docs/INDEX.md](docs/INDEX.md) lists every page. The family of music projects and its rules: [yggi/music-commons](https://github.com/yggi/music-commons).

## State

Phase 0 under way; what is built and why is one line per decision in [docs/MEMORY.md](docs/MEMORY.md), the order of work in [docs/roadmap.md](docs/roadmap.md), what is open in [docs/questions.md](docs/questions.md), the architecture in [docs/shape.md](docs/shape.md).
In short: the library's format, version 7 ([docs/format.md](docs/format.md)), a folder of pages read and migrated by `src/core/format/`, kept in OPFS and synced with a folder or a SilverBullet space (`src/core/sync/`, `src/web/`); devices found by port or by identity and spoken to by drivers, each a package that imports `../sdk` alone, listed in `src/core/devices/packages.ts` (`src/core/devices/<package>/`, decision 144), declaring its look and its tools (`src/core/devices/tools.ts`, decision 146, their views in `src/app/drivers/`, a device's page its roles' cards and its parts in `src/app/device/`), never written to flash yet, a driver's model of its device the fake its tests and runs speak to (`src/core/devices/model.ts`, `tools/fakes/`); recordings imported, edited, recorded and rendered (`src/core/audio/`, `src/app/editor/`, `src/web/recorder/`), and seen on an atlas by length and tone, as an album or on a device's pads (`src/core/audio/atlas.ts`, `src/core/audio/arrangements.ts`, `src/ui/Atlas.svelte`); scores performed on any device's voices or cells' (`src/core/perform/`, `src/core/cells/`), a score's own controls on a device's voice (`src/core/perform/score-controls.ts`); an instrument played from its page once its preconditions hold, each with its fix (`src/core/perform/readiness.ts`, `src/app/PlayPanel.svelte`), one of cells played by hand on cells' live shell or through its arpeggiator (`src/core/cells/hands.ts`, `src/app/hands.svelte.ts`) and rendered into samples, a recording a note (`src/core/cells/samples.ts`, `src/app/samples.svelte.ts`); setups, their clock, the presets a device's knobs are kept as and its loads (`src/core/setups/presets.ts`, `src/app/drivers/KeepPreset.svelte`), their patch through webmidi's matrix, its chains through pages of cells into an instrument (`src/core/setups/chains.ts`, `src/app/chains.svelte.ts`) and the controls a controller turns instruments' knobs by (`src/core/setups/`, `src/app/patch.svelte.ts`, `src/app/knob-learn.svelte.ts`); a soundcheck of a voice where a setup hears it (`src/core/soundcheck/`, `src/app/soundcheck.svelte.ts`); a setup's checks declared by providers, tier by tier, evaluated, captured as pages beside their owners and verified on one page, whether the computer hears the interface it means to, the probe that maps its routing through a mixer a driver declares, the clock, and the device probe one level down, a device's roles found from its driver (`src/core/devices/roles.ts`, `src/core/checks/`, `src/app/contrib/checks.ts`, `src/app/Checks.svelte`, `src/app/probe.svelte.ts`, `src/app/device-probe.svelte.ts`); an agent's tools over MCP (`tools/mcp/bridge.mjs`, `src/app/contrib/agent*.ts`); the app's actions, blocks and views declared by providers (`src/app/contrib/`), a folder's page among them (`src/app/folders.svelte.ts`, `src/app/contrib/folders.ts`); a device's firmware releases known, kept and checked for updates, and its kept manuals read in a PDF viewer (`src/core/devices/releases.ts`, `src/app/PdfView.svelte`).

## Tools

- `npm run verify` (`tools/verify.mjs`): everything a push needs, its four checks at once, about 15 s: the purity typecheck of `src/core/`, svelte-check as the full typecheck with unused locals and imports refused (`tools/check.mjs`), Prettier (cached by content), the tests (one worker reused across files, so a test file keeps no state another reads). Its first run in a clone points git at `.githooks/` (`tools/hooks.mjs`), whose pre-push hook runs it and blocks a push that fails; never bypass it with `--no-verify`.
- `npm run dev`: the app; `npm run build`: the app as Pages serves it, in `dist/`; `npx vitest run src/core/format/library.test.ts`: one file while iterating.
- `node tools/<area>/e2e.mjs`: an area end to end in headless Chromium against fakes, by hand, 20 to 60 s each; which covers what is [docs/e2e.md](docs/e2e.md).
- `npm run vectors`: rewrites `fixtures/vectors/rendition.json` from `src/core/audio/vectors.ts` and `fixtures/vectors/seed.json` from the seed; a test fails when either is stale. Run it with any change to a rendition's steps, and bump `RENDITION` (decision 010); with any change to a seed file, and bump `SEED_VERSION` (decision 049).
- `node tools/mockups/shots.mjs`: a page proposed before it is built, drawn with the app's components at `/tools/mockups/` and pictured into `docs/decisions/<NNN>/`; how, in the `mockups` skill (`.claude/skills/mockups/SKILL.md`, decision 130).
- A new driver: the `driver` skill (`.claude/skills/driver/SKILL.md`, decision 144).
- The agent's bridge: `claude mcp add cell-universe -- node <clone>/tools/mcp/bridge.mjs`. The local stack: `nix-shell`, then `node tools/local/up.mjs [library folder]`.

## Layers

- **`src/core/`**: pure, no DOM, no Node, no timers (`tsconfig.pure.json` typechecks it with no host types). The format's reader lives here.
- **`src/web/`**: what the browser hands core (compression, hashing), this computer's MIDI, audio interfaces, output and APIs in `src/web/local/` alone (decision 078, `tools/local.test.ts`), the library's home in OPFS (`store.ts`), its mirror in a picked folder (`mirror.ts`, decision 015) or its backend in a SilverBullet space (`backend.ts`, decision 060).
- **`src/app/`** and `src/App.svelte`: the app, Svelte 5, a view per file, its state in `*.svelte.ts`, its colours as tokens in `theme.css`, a driver's device views in `drivers/`; it may import core and web, never the other way.
- **`src/ui/`**: cell-ui's ui layer in waiting (decision 061, cell-ui#26): components that know no app, importing nothing but themselves and Svelte, their look `--cell-ui-*` tokens (`tools/ui.test.ts` holds it); the app may import it, never the other way.
- **`public/`**: the manifest, the icons and the service worker, copied as they are (decision 011).
- `fixtures/circuit/tiny.circuittrackspack` is written by `tools/fixtures/make-circuit-pack.py` (Python's zipfile, an independent writer).

## Rules

Enforced: the purity of `src/core/`; a driver's folder importing nothing of the app but `../sdk`, and reached only by its `index.ts` (`tools/drivers.test.ts`); `src/ui/` importing nothing but itself and Svelte and reading only its tokens; no unused local or import outside `node_modules/`; Prettier owns whitespace; `tools/docs.test.ts` holds every docs page in `docs/INDEX.md`, every relative link resolving, every decision in `docs/MEMORY.md`.

Judgment (nothing checks these; you do):

- **A device is never written on a guess.** A driver writes only what a vendor documents or what a vendor's own tool was recorded doing, only to a device with a known way back, and only after a snapshot of what it overwrites ([decision 004](docs/decisions/004-writes-follow-others-and-need-a-way-back.md)).
- **A fact about a device names its source** (a vendor document, a recorded trace, a sibling's file at a commit) and whether it was run on hardware or read.
- **The library's files are ours**: markdown pages with frontmatter beside their attachments, readable by SilverBullet and by nothing in particular ([decision 005](docs/decisions/005-the-library-is-a-folder-of-pages.md)).
- **Cells means what cells says.** A cells item is a fragment file read with `@yggi/cells` at a tag; nothing here re-parses or re-implements the language, and nothing here edits or plays a piece: that is Cell studio's ([decision 003](docs/decisions/003-cells-items-are-fragment-files.md)).
- **A word another project uses differently is written in the hub's glossary** before a file here carries it (the charter's rule 11); a device's per-device code is a **driver**, never a plugin.
- A decision with a rationale gets `docs/decisions/NNN-slug.md` and a line in `docs/MEMORY.md`; this file's State stays a short map, never a changelog.
- Code lifted from a sibling says where from in its first comment (`Lifted from yggi/<repo> <path> @ <commit>`).
- Docs say what is true now and why, one sentence to a line.

## Working

- Work on the branch the session gives you; never push to `main`; **agents don't merge**. Open a pull request with what and why, the commit verified, and follow-ups; mark it ready for review when it is finished, and keep it a draft only while it is unfinished or waits on a major open decision.
- **Just do, no comment:** typos, nits, an added test, fixing a check you broke. **File an issue instead of widening it:** anything out of scope you notice. **Stop, push back, recommend:** any write to a device a decision doesn't cover, a change to the library's file format, anything that changes what goes on the wire, anything irreversible or outward-facing.
- An issue meant for an agent states each bound as a number (a size, a count, a time), or says "choose it and name it".

Lifted from yggi/webmidi AGENTS.md @ 7acb327; its State cut to a map, the end-to-end runs moved to docs/e2e.md (2026-12-07).
