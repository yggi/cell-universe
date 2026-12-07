# Roadmap

Each phase is useful on its own before the next starts, on the desktop and on the tablet.

## 0 · The library and the samples

- Done: the library's file format written down, version 1, and read ([format.md](format.md), [decision 005](decisions/005-the-library-is-a-folder-of-pages.md)); version 2, its kinds by what flows in and out and its links as SilverBullet indexes them, with a migration ([decision 012](decisions/012-what-an-item-is.md)).
- Done: the project scaffold: Svelte 5, Vite, Vitest, `npm run verify` and its pre-push hook.
- Done: recordings imported from WAV files (content addressing, the same bytes skipped), waveform outlines, audition as is and as each device gets it, renditions by a pure resampler with vectors ([decision 010](decisions/010-renditions.md)).
- Done: recording from an audio input as the EP-133 does: gain, trigger and release on the meter, previewed until armed, the take raw beside its gain, written by a worker the page never stalls ([decision 024](decisions/024-record-is-previewed-until-armed.md)), drawn with cell-ui's views ([decision 025](decisions/025-cell-ui-draws-the-audio-views.md)). The input's spectrum and waterfall, a take's spectrograph, and the sample editor on cell-ui's views with its edit as cell-ui's layers a harmonograph of the selection and a scalogram ([decision 028](decisions/028-edits-are-layers-over-a-view.md)), a bounce at a rate and depth of its own, resampling as an edit ([decision 029](decisions/029-a-bounce-chooses-its-rate-and-depth.md)), and a page's waveform drawn from kept peaks before its file is read ([decision 030](decisions/030-peaks-are-kept-beside-the-library.md)). Record as a working tool: a take each trigger or one direct, each a page as it ends, the session's takes played, chopped, renamed and dropped where they were made, a monitor, a refused microphone explained ([decision 031](decisions/031-takes-are-saved-as-they-end.md)).
- Done: the seed, made by code: drums, leads, pads, basses and effects, MIDI scores in A minor, an arpeggiator and a transposing step sequencer as event processors, added as pages; a sound auditioned over the pages tagged `audition`, on the Circuit Tracks' synths first ([decision 049](decisions/049-the-seed-and-the-tools-on-it.md)); cells' kit, bass, pad, lead and keys as seed instruments, each page auditioning the library's scores through it in cells' worker ([decision 052](decisions/052-cells-instruments-and-where-effects-go.md)).
- Done: tags suggested from a recording's features, each with its reason, taken one by one or in a batch pass ([decision 033](decisions/033-tags-suggested-from-features.md)).
- Done: OPFS as home, a desktop folder as its mirror, synced both ways with pages merged key by key ([decision 015](decisions/015-home-and-mirror.md)).
- Done: the tablet's layout: a drawer, the open page as a sheet, touch targets ([decision 016](decisions/016-the-tablets-layout.md)).
- Done: three panes (tree, view, context), views by kind and by driver, a home, dark first ([decision 017](decisions/017-three-panes-and-a-dark-instrument.md)).
- Done: the sample editor, non-destructive on a clone: trim, fades, gain, reverse, normalise, chop, bounce ([decision 019](decisions/019-edits-on-a-clone.md)).
- Done: an effect in a recipe, rendered by cells (format version 5); the edit kept as a recipe or a bounce, New or Overwrite, a file overwritten after asking, with Undo, slices chopped into files of their own; two fingers zoom, grips on the trim ([decision 075](decisions/075-an-effect-in-a-recipe-and-a-file-overwritten.md)).
- Done: Circuit Tracks packs read into the library, composed from anything in it (slots picked or dragged, sample time against 196.6 s, a moved project warned of) and built with every sample rendered at 48 kHz ([decision 009](decisions/009-circuit-tracks-packs.md)).
- Done: the app's frame: the library at a glance, a view per kind as browsable trees, the devices' capabilities and tiers; served on GitHub Pages, offline after the first visit ([decision 011](decisions/011-served-on-github-pages.md)).
- Done: devices found by their ports, added as pages, online or last synced, read into snapshots by their drivers ([decision 013](decisions/013-devices.md)); MIDI files kept as scores, drawn and played with tempo and swing.
- Done: the EP-133's samples read through ep133-sysex (v0.3.0, its `downloadSlot` and `toWav`, yggi/ep133-sysex#4): `/sounds` listed by name and slot into a snapshot, each sample pulled as a WAV the library lacks, with progress and a stop (cell-universe#3); run against ep133-sysex's fake device, not yet on hardware. A slot pulled alone and a slot played on the device's own speaker, every sampler's pull, slots, Hear as and Save for from what its driver declares ([decision 047](decisions/047-a-face-as-data-and-samplers-declared.md)). Still: a pull resumed by offset, the Wake Lock, the slot's parameters on its placement, its projects.

## 1 · Instruments, cells first

- The parameter schema's format, proposed to the hub as a contract.
- Done: the user's cells fragments and pieces stored and managed as pages, searched through cells' repository ([decision 008](decisions/008-the-users-fragments-live-here.md)): imported as cells writes them, filed as cells' learned layer by their folders' facets, listed beside the seed with their neighbours, heard and rendered into recordings by cells in a worker ([decision 039](decisions/039-cells-pages-read-by-cells-in-a-worker.md)).
- Cells fragments as instruments: the signature read as the schema, a generated control surface (a webmidi panel), a preview through cells' renderer.
- Rendering a cells instrument into a sample.
- Circuit Tracks patches read (done: the two current ones) and written by Novation's documented SysEx.
- The generic SysEx librarian (L1) for the FM-1 and the Zoom pedals.

## Repositories, beside every phase

Agreed ([repositories.md](repositories.md), [decision 040](decisions/040-repositories.md)); the work is cell-universe#37.

- Done: the format's third version, `kind: repository`; the mirror as a repository, added and removed in Repositories with an Undo.
- Done: cells' seed and examples as the first repository, remote and read-only at a tag, a query's source, a page made the person's by copying.
- Done: the person's cells pages edited here as text, cells reading each change ([decision 041](decisions/041-cells-text-edited-here.md)); next, Cell studio's views through cell-ui.
- Done: which pages stand in the lists and which are for reference, the kinds' views as queries with smart defaults, long lists grouped and drawn near the screen and a repository's page saying which of its kinds are listed, the views' queries pages of the person's ([lists.md](lists.md), decisions [043](decisions/043-listed-or-for-reference.md) and [044](decisions/044-views-are-pages-and-a-repository-lists-its-own.md)).
- Done: SilverBullet 3 as a repository, remote and read-only, served beside the app by a local stack from `shell.nix`, a space's recordings fetched when heard ([decision 058](decisions/058-a-local-stack-and-silverbullet-as-a-repository.md)); the space the library's backend where the app is served beside it, synced both ways, attachments fetched when wanted ([decision 060](decisions/060-silverbullet-keeps-the-library-where-the-app-is-served-beside-it.md)); next, its search and revisions in the app.
- A universe shared as a repository; public web sources as read-only ones, Strudel's sample maps first.

## An agent, beside every phase

[Decision 057](decisions/057-an-agent-reaches-the-app-through-a-bridge.md): an agent works the app through a bridge, the tools declared by providers.

- Done: the bridge, the link from Settings → Agent, and the tools that read: the library at a glance, a query, a page, the devices.
- Done: the library's writes, each a change in one history (decision 062): tags, a note, a crate and its members, a pack composed.
- Done: the devices' (decision 063): a device's controls read, one set or played, a slot played, a take recorded, a sequence of these on the app's clock, asked once up front.
- Done: any device and a setup (decision 064): every kind of control declared, a note on a part; a setup read, its paths found and cables proposed, its wires checked, a device heard, a route added.
- Done: what lets an agent check what it made (decision 065): recordings measured, a measure followed across a sweep's takes; a setup saved, a route taken off, a jack's mode set.

## The clock, beside every phase

- Followed: each input's clock, its run and its place, shown in the side pane's MIDI tab (decision 076).
- Done (decision 080): a leader chosen, a device followed (its tempo a performance's, its Start and Stop), this computer sending its followers a clock while something plays, the drivers' clock settings, a setup page's `clock` drawn and its way checked in words, the agent's clock tools.
- Done (decision 095): this computer's own run, Start, Stop, Continue with Song Position, its tempo moved while it runs; the MIDI tab's clock one deck; each node's part badged on the setup graph.
- Next, as [clock.md](clock.md) keeps them: a clock check that sends and hears it back, pulse jacks heard through an audio input, a playback retempoed while it runs, a sequence on the leader's grid.

## 2 · Writing, by replay

- Each write behind [decision 004](decisions/004-writes-follow-others-and-need-a-way-back.md): a recovery story, prior art, a snapshot first.
- flow3r first (open, recoverable), then EP-133 upload (ep133-sysex's write tier, from TE's Sample Tool's traces), then Circuit Tracks samples and packs (from Components' traces).

## 3 · Further

- The field kit on the tablet (SilverBullet as a remote is now a repository, above).
- A DX7 engine (FM-1, Dexed), with a simulation; Zoom MS; NTS-1 mk2.
- The similarity graph over learned embeddings.
