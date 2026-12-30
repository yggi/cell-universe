# Agents

cell-universe is the family's library for devices and formats: samples, patches, projects and configurations, local-first, across every device a driver speaks to. **Start with [docs/MEMORY.md](docs/MEMORY.md)** (one line a decision); [docs/INDEX.md](docs/INDEX.md) lists every page. The family and its rules: [yggi/music-commons](https://github.com/yggi/music-commons).

## State

Phase 0 under way: the order of work in [docs/roadmap.md](docs/roadmap.md), what is open in [docs/questions.md](docs/questions.md), the architecture in [docs/shape.md](docs/shape.md). Where things live:

- **The library**: its format, version 14 ([docs/format.md](docs/format.md)), read and migrated by `src/core/format/` (plays, chains, parts and mixes in `play.ts`, decision 184; features set where used, the transposition one of them, decision 186; the engines' pages moved to cells, decision 188); kept in OPFS, synced with a folder or a SilverBullet space (`src/core/sync/`, `src/web/`); folders' pages in `src/app/folders.svelte.ts`.
- **Devices**: drivers, each a package importing `../sdk` alone, listed in `src/core/devices/packages.ts` (decision 144), each declaring its look and its tools (`src/core/devices/tools.ts`, decision 146); their views in `src/app/drivers/`, a device's page in `src/app/device/`, its tiers' sub-pages from driver facts (decision 147); a driver's model the fake its tests and e2e runs speak to (`src/core/devices/model.ts`, `tools/fakes/`); roles in `roles.ts`, firmware releases in `releases.ts`; a microcell device's parameters, remote control and program editor from its firmware's manifest (`src/core/devices/microcell/`, `src/app/drivers/microcell/`, decisions 157 and 164; reached by USB or over DIN, decision 170; a face of its own from its manifest, and its sets read, decision 171; a unit on other controls brings its own manifest, its driver learned from it, `src/app/learned.ts`, decision 172); every device read as it connects (`devices.svelte.ts`, decision 173); a device's notes on the sibling port its driver says plays them (`playsBy`, `devices.play`, decision 164); an instrument of cells encoded and sent to a device's slot (`src/core/cells/encode.ts`, `src/core/devices/microcell/cells.ts`, `src/app/drivers/microcell/slots.svelte.ts`, decision 192), a whole play likewise (`plays.ts` in both, decision 206); a device's inside as a graph its driver declares (`Driver.graph`, `src/core/devices/graph.ts`, `src/app/device/DeviceStage.svelte`, decisions 196 and 207), set at its nodes' faces under the graph (`src/core/perform/device-faces.ts`, `Provider.stageNodes`), a channel's sequence among them (`src/core/cells/sequence.ts`, `src/app/drivers/microcell/channels-cells.svelte.ts`, decision 200); its bare pins on one page (`src/core/devices/microcell/inputs.ts`, `src/app/drivers/microcell/Pins.svelte`, decision 195); engines as packages in `src/core/engines/`, a device having one, this computer implementing one (decision 155); a line updated from here where its driver says how (`Driver.updates`, microcell's alone: `microcell/feed.ts`, `update.ts`, `src/app/firmware-update.svelte.ts`, decision 161).
- **One graph** (decision 207): `src/core/graph/`, under a device's inside (`src/core/devices/graph.ts`) and a play, laid out by `net.ts`, read across by `grid.ts`, that on its side by `rack.ts`, and drawn as any of them in `src/app/graph/`, what it says and sets in `src/core/perform/device-net.ts` and `device-faces.ts`; a play said in it by `src/core/perform/play-graph.ts`, its wires, what is followed and where one dragged lands in `play-net.ts`, drawn and edited by `src/app/stage/PlayNet.svelte`; its rack drawn by `src/app/graph/Rack.svelte`, its cells the stage's, a device's by `RackGraph.svelte` on it; setups still on their own views.
- **Audio**: recordings imported, edited, recorded, rendered and laid out on an atlas (`src/core/audio/`, `src/app/editor/`, `src/web/recorder/`, cell-ui's `Atlas`).
- **Performing**: scores on any device's voices or cells' (`src/core/perform/`, `src/core/cells/`), an instrument's readiness (`readiness.ts`, `src/app/PlayPanel.svelte`), cells played by hand and rendered into samples (`src/core/cells/hands.ts`, `samples.ts`), audio played live through a processor of cells (decision 180, on the stage: `src/app/AudioProcessorStage.svelte`, `audio-parts.svelte.ts`, `audio-chain.ts`); event processors on one contract, in cells or run here (`src/core/events/processors.ts`, decision 183), notes split into parts and merged (`arrange.ts` beside it, decision 193), a sequencer by the family's play rules (`src/core/perform/play-rules.ts`, `src/app/sequencer-run.ts`, decision 203), its steps written by keys (`src/core/perform/step-writer.ts`, decision 204), parts mixed in groups and split over their voices (`src/core/perform/mix-groups.ts`, `voice-split.ts`), effects they share by sends (`mix-effects.ts` beside them, decision 197), sound split into bands or sides and mixed again (`src/core/audio/crossover.ts`, `src/web/crossover.ts`); a play's other scores, live parts and mix (`accompany.ts`, `mix.ts`), an audition kept as a play (`kept-audition.ts`), a setup's main chain (`src/app/main-chain.svelte.ts`) and live stage (`src/app/setups/SetupStage.svelte`, decision 185) and the computer's inner graph (`src/core/setups/inner.ts`, its stage drawn from `src/core/perform/stage-model.ts`), decision 184; a MIDI score played from its own cells player, the empty score and a click (`src/core/cells/player.ts`, decision 187); the stage as a rack, a column a part (decision 190), or a net (`src/app/stage/PlayNet.svelte`, from what the stage hands it, `src/core/perform/stage-graph.ts`; the kit every graph shares in `src/ui/graph/`, to be lifted into cell-ui, decisions 189 and 207).
- **Setups**: their clock, presets, loads, patch, chains and controls (`src/core/setups/`, `src/app/patch.svelte.ts`, `chains.svelte.ts`, `knob-learn.svelte.ts`); soundcheck (`src/core/soundcheck/`).
- **Checks and probes**: declared by providers tier by tier, captured as pages and verified (`src/core/checks/`, `src/app/contrib/checks.ts`, `src/app/Checks.svelte`, `probe.svelte.ts`, `device-probe.svelte.ts`).
- **Finding**: what an add may pick, found in a scope (`src/core/find/`, decision 191).
- **Open changes**: each editable page's draft, its changes read at their paths and kept or reverted one by one (`src/app/drafts.svelte.ts`, `src/core/changes/`, `src/ui/changes/`, decision 201).
- **The app's contributions**: actions, blocks and views declared by providers (`src/app/contrib/`); the agent's tools over MCP (`tools/mcp/bridge.mjs`, `src/app/contrib/agent*.ts`).

## Tools

- `npm run verify` (`tools/verify.mjs`): the gate before every push, about 30 s: the purity typecheck of `src/core/`, svelte-check with unused locals refused, Prettier, the tests. Its first run points git at `.githooks/`, whose pre-push hook runs it; never bypass it with `--no-verify`.
- `npx vitest run <file>`: one test file while iterating. Tests share one worker's module cache (`isolate: false`): keep no state another file reads, and take the seed from `tools/seed-files.ts`.
- `npm run dev`, `npm run build` (the app as Pages serves it, in `dist/`).
- `node tools/<area>/e2e.mjs`: an area end to end in headless Chromium against fakes, 20 to 90 s each; which covers what is [docs/e2e.md](docs/e2e.md). Run the ones your change touches; `node tools/e2e.mjs [area…]` runs them all (or those named), as the nightly workflow does.
- `npm run vectors`: rewrites `fixtures/vectors/` (renditions and the seed); with a rendition's change bump `RENDITION` (decision 010), with a seed file's bump `SEED_VERSION` (decision 049).
- Skills: `mockups` for a page proposed before it is built (decision 130), `driver` for a new driver (decision 144).
- The agent's bridge: `claude mcp add cell-universe -- node <clone>/tools/mcp/bridge.mjs`. The local stack: `nix-shell`, then `node tools/local/up.mjs [library folder]`; the server (a NixOS module and an image, `nix/`, decision 194): [docs/server.md](docs/server.md).

## Layers

- **`src/core/`**: pure, no DOM, no Node, no timers (`tsconfig.pure.json`).
- **`src/web/`**: what the browser hands core; this computer's MIDI, audio and APIs in `src/web/local/` alone (decision 078); the library's home in OPFS, its mirror (decision 015) or SilverBullet backend (decision 060).
- **`src/app/`** and `src/App.svelte`: Svelte 5, a view per file, state in `*.svelte.ts`, colours as tokens in `theme.css`; imports core and web, never the other way.
- **`src/ui/`**: the sampler's rails, beside cell-ui's ui layer (`@yggi/cell-ui/ui`, decision 061), importing nothing but themselves, Svelte and cell-ui, styled by `--cell-ui-*` tokens the app maps in `theme.css`; the graph kit in `src/ui/graph/` likewise, Svelte Flow its one more import (decision 189).
- **`public/`**: manifest, icons, service worker, copied as they are (decision 011).

## Rules

Enforced by `verify`: the purity of `src/core/`; a driver importing nothing of the app but `../sdk`, reached only by its `index.ts` (`tools/drivers.test.ts`); the rails' imports and tokens (`tools/ui.test.ts`); no unused local or import; Prettier's whitespace; every docs page in `docs/INDEX.md`, every relative link resolving, every decision in `docs/MEMORY.md` under a number of its own (`tools/docs.test.ts`).

Judgment (nothing checks these; you do):

- **A device is never written on a guess**: only what a vendor documents or its own tool was recorded doing, only with a known way back, only after a snapshot of what it overwrites ([decision 004](docs/decisions/004-writes-follow-others-and-need-a-way-back.md)).
- **A fact about a device names its source** (a vendor document, a recorded trace, a sibling's file at a commit) and whether it was run on hardware or read.
- **The library's files are ours**: markdown pages with frontmatter beside their attachments ([decision 005](docs/decisions/005-the-library-is-a-folder-of-pages.md)).
- **Cells means what cells says**: a cells item is a fragment read with `@yggi/cells` at a tag; nothing here re-parses the language, edits a piece's graph or plays it live ([decision 003](docs/decisions/003-cells-items-are-fragment-files.md)).
- **A word another project uses differently** goes in the hub's glossary first (the charter's rule 11); a device's code is a **driver**, never a plugin.
- **A decision with a rationale** gets `docs/decisions/NNN-slug.md` and a line in `docs/MEMORY.md`; **take its number first** with a comment on [#254](https://github.com/yggi/cell-universe/issues/254), never by guessing the next one.
- Code lifted from a sibling says where from in its first comment (`Lifted from yggi/<repo> <path> @ <commit>`).
- Docs say what is true now and why, one sentence to a line; this file's State stays a map, never a changelog.

## Working

- Work on the session's branch; never push to `main`; **agents don't merge**. A pull request says what and why, that verify passed, and the follow-ups; ready for review when finished, a draft only while unfinished or waiting on a major decision.
- **Just do:** typos, nits, an added test, a check you broke. **File an issue instead of widening:** anything out of scope you notice. **Stop and recommend:** a write to a device no decision covers, a change to the library's format, anything that changes what goes on the wire, anything irreversible or outward-facing.
- An issue meant for an agent states each bound as a number (a size, a count, a time), or says "choose it and name it".

Lifted from yggi/webmidi AGENTS.md @ 7acb327; its State cut to a map, the end-to-end runs moved to docs/e2e.md (2026-12-07), condensed (2026-12-12).
