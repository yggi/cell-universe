# Roadmap

Each phase is useful on its own before the next starts, on the desktop and on the tablet.

## 0 · The library and the samples

- Done: the library's file format written down, version 1, and read ([format.md](format.md), [decision 005](decisions/005-the-library-is-a-folder-of-pages.md)).
- Done: the project scaffold: Svelte 5, Vite, Vitest, `npm run verify` and its pre-push hook.
- Samples: import, content addressing, tags, waveform peaks, audition, trim recipes, renditions by a pure resampler.
- OPFS as home, a desktop folder as mirror; the tablet's layout from the first screen.
- Done: Circuit Tracks packs read into the library and built back from it ([decision 009](decisions/009-circuit-tracks-packs.md)); a first screen for it.
- The EP-133 read: a snapshot of its library pulled in as a backup, through ep133-sysex at a tag.

## 1 · Patches, cells first

- The parameter schema's format, proposed to the hub as a contract.
- The user's cells fragments and pieces stored and managed as pages, searched through cells' repository ([decision 008](decisions/008-the-users-fragments-live-here.md)).
- Cells fragments as patches: the signature read as the schema, a generated control surface (a webmidi panel), a preview through cells' renderer.
- Rendering a cells instrument into a sample.
- Circuit Tracks patches read and written by Novation's documented SysEx.
- The generic SysEx librarian (L1) for the FM-1 and the Zoom pedals.

## 2 · Writing, by replay

- Each write behind [decision 004](decisions/004-writes-follow-others-and-need-a-way-back.md): a recovery story, prior art, a snapshot first.
- flow3r first (open, recoverable), then EP-133 upload (ep133-sysex's write tier, from TE's Sample Tool's traces), then Circuit Tracks samples and packs (from Components' traces).

## 3 · Further

- Sync through SilverBullet as a remote; the field kit on the tablet.
- A DX7 engine (FM-1, Dexed), with a simulation; Zoom MS; NTS-1 mk2.
- The similarity graph over learned embeddings.
