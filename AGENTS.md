# Agents

cell-universe is the family's library for devices and formats: samples, patches, projects and configurations, local-first, across every device a driver speaks to. **Start with [docs/MEMORY.md](docs/MEMORY.md)**; [docs/INDEX.md](docs/INDEX.md) lists every page. The family of music projects and its rules: [yggi/music-commons](https://github.com/yggi/music-commons).

## State

Planning: documents only, no code, no package, no checks yet.
The shape is [docs/shape.md](docs/shape.md); the order of work [docs/roadmap.md](docs/roadmap.md); what is undecided [docs/questions.md](docs/questions.md).
The first pull request with code adds `npm run verify` and its pre-push hook, as cells and webmidi have them, before anything else.

## Rules

Judgment (nothing checks these yet; you do):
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
