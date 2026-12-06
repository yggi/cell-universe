# Memory

Entrypoint for humans and agents: slow-change, shared knowledge about cell-universe. The full hierarchy is [INDEX.md](INDEX.md).

## The project

A library manager for every musical device and format the owner has: a sample library, patches of every engine, projects and backups, configurations, kept local-first and moved between devices by drivers.
The goal: a central place to manage the devices without gaps between ecosystems and without the manufacturers' apps.
Phase 0 is under way: the library's format, version 1, is written down ([format.md](format.md)) and read by `src/core/format/`; Circuit Tracks packs are read, composed and built, samples rendered to a device's format, and the app is served on GitHub Pages; [shape.md](shape.md) argues the architecture, [roadmap.md](roadmap.md) the order, [devices.md](devices.md) what is known of each target, [questions.md](questions.md) what is open.

## The family

The hub is [yggi/music-commons](https://github.com/yggi/music-commons).
cell-universe is to be a frontend of three cores, each at a tag:

- [cells](https://github.com/yggi/cells): the language; its fragments are the library's cells items, its renderer the in-browser synthesis, its repository (query, fit, learn) the search over them; the user's own fragments and pieces are stored here ([decisions 003](decisions/003-cells-items-are-fragment-files.md) and [008](decisions/008-the-users-fragments-live-here.md)).
- [webmidi](https://github.com/yggi/webmidi): ports, the SysEx transport, the patchbay's book of devices, control panels as data.
- [ep133-sysex](https://github.com/yggi/ep133-sysex): the EP-133's protocol, read-only today.

[KO-Multitool](https://github.com/yggi/KO-Multitool) stays the phone-first EP-133 tool; the EP-133 driver both need moves to a core when this second consumer needs it (the charter's rule 6).
Cell studio keeps writing and playing cells pieces; a shared studio library, or a studio inside cell-universe, is a later step ([decision 003](decisions/003-cells-items-are-fragment-files.md)).

## The model in one breath

An **item** is what a thing is (its bytes by their hash, or a cells fragment by its `e3:` identity), a **placement** where it is (a device's slot), a **snapshot** what a device held when read; backup, load and "where is this used" are all comparisons of the three.
A **driver** speaks to one device model through **capabilities**, each with a safety tier; an **engine** is a sound model several devices share (its parameter schema, its codec, perhaps a simulation); a **transport** carries bytes.
A format is **opaque**, **semi-opaque** or **structured**, and every item is at least opaque.
Details: [shape.md](shape.md).

## Decisions

One line each; the record has the rationale. → [decisions/](decisions/README.md)

- 001 · A library of its own: a new app, `yggi/cell-universe`, a frontend of cells, webmidi and ep133-sysex at tags; not a SilverBullet plugin, not KO-Multitool grown · → decisions/001-a-library-of-its-own.md
- 002 · Desktop first, the tablet the field surface (Chrome on a 10-inch Android tablet, close to the desktop), the phone in a pinch (everything doable) · → decisions/002-desktop-first-tablet-in-the-field.md
- 003 · Cells items are fragment files, read by `@yggi/cells`: a synth's knobs its signature, a bank a document, an arpeggiator a plugin-fragment; a cells synth is a virtual device; writing and playing pieces stays in Cell studio · → decisions/003-cells-items-are-fragment-files.md
- 004 · Writes follow others and need a way back: four tiers (read, vendor spec, replayed vendor traces, never a guess), a recovery story per device, a snapshot before every write · → decisions/004-writes-follow-others-and-need-a-way-back.md
- 005 · The library is a folder of markdown pages and attachments, ours and versioned, which SilverBullet can open and sync; SilverBullet is one remote and one UI, never a dependency · → decisions/005-the-library-is-a-folder-of-pages.md
- 006 · No Tone.js: cells renders synthesis, Web Audio plays and edits samples, a pure resampler makes renditions · → decisions/006-no-tone-js.md
- 007 · Drivers, engines and transports: three kinds of code, a device hosts engines, a capability carries its tier · → decisions/007-drivers-engines-transports.md
- 008 · The user's fragments and pieces live here, as pages of the library; cells computes (query, fit, learn at a tag); the seed stays cells' · → decisions/008-the-users-fragments-live-here.md
- 009 · Circuit Tracks packs are read and built here (pages in their slots, a pack as Components writes one); sent through Components until its traffic is recorded and replayed (decision 004); a patch to RAM may go first; never by hand on the SD card · → decisions/009-circuit-tracks-packs.md
- 010 · Renditions: one pure path from a sample to a device's format (mono, recipe, a named windowed-sinc resampler, 16-bit with no dither), cached in `.renditions/`, with vectors proposed to the hub · → decisions/010-renditions.md
- 011 · Served on GitHub Pages from `main`, offline after the first visit by a service worker that holds the app and never the library · → decisions/011-served-on-github-pages.md
- 012 · What an item is: recording, score, instrument, processor (audio or events), data by what flows in and out; a bundle (slots by a layout, a snapshot one with a device) and a crate; one relation per kind (engine, source, driver, layout, device); links as wiki links SilverBullet indexes · → decisions/012-what-an-item-is.md
- 013 · Devices: a driver per device model (ports, capabilities by tier, a read over a link), found by its ports' names, a device page an instance, what it holds a snapshot (a bundle with the device), a layout the driver's; a read sends only what a vendor documented or was recorded sending · → decisions/013-devices.md
- 014 · Dependencies earn their place: none at runtime until a hard problem needs one; the family's components first; Svelte Flow for the setup's graph when it is built; virtua and bits-ui the named fallbacks · → decisions/014-dependencies-earn-their-place.md
- 015 · The home and its mirror: the library lives in OPFS, a desktop folder mirrors it both ways by a pure plan; a change wins over a deletion, a page changed on both sides is merged key by key, any other file left as a conflict; an empty side and a plan that deletes are guarded · → decisions/015-home-and-mirror.md
- 016 · The tablet's layout: a drawer below 1100 px, an open page as a sheet (a native dialog) below 1100 px and on a touch screen up to 1400 px; 44 px touch targets; a status that fades (its layout superseded by 017) · → decisions/016-the-tablets-layout.md
- 017 · Three panes and a dark instrument: the library's tree, the open view, its context (drawers below 1360 and 900 px); views by kind, a driver's own device views; dark first, one accent, the kinds by a three-letter code (its sidebar superseded by 032) · → decisions/017-three-panes-and-a-dark-instrument.md
- 018 · A placement keeps the device's checksum (`crc`, as text): a slot with the same one holds what it held, so a pull reads only what changed · → decisions/018-a-placement-keeps-the-devices-checksum.md
- 019 · Edits on a clone: the sample editor saves a new page beside the original (same file, own recipe, `source` the original), bounces to a file of its own, or chops into slices; overwriting is a choice, asked; a recording is its hash and its recipe · → decisions/019-edits-on-a-clone.md
- 020 · Live control: a driver's remote control plays its device by the vendor's documented MIDI (spec tier), changing only what is playing; no SysEx, no program change, nothing that stores; a panel as webmidi's data · → decisions/020-live-control.md
- 021 · A remote control stands as its device does (idle where MIDI doesn't reach, group buttons as tabs); what MIDI reaches beyond the face sits below in closed blocks, the Circuit Tracks' patch, drum and project parameters as tables; it follows the device and reads the Circuit Tracks' patches back (proposed) · → decisions/021-a-remote-control-stands-as-its-device.md
- 022 · What a vendor documents is done; a change the device keeps, or a loss of what it holds, is asked first (once, can be switched off); what is untried stays off until verified or consented to: the EP-133's X/Y and the Circuit Tracks' program changes now asked · → decisions/022-documented-is-done-persistent-is-asked-risky-is-off.md
- 023 · The library is worked in place: pages renamed, tagged, copied and deleted with an Undo; tags browsed in their own view; what the app did told as toasts kept under a bell; the tree a WAI-ARIA tree; a palette on Ctrl K; recordings drawn as waveforms · proposed · → decisions/023-the-library-is-worked-in-place.md
- 024 · Record: gain, trigger and release on one pure machine, previewed unarmed and recorded armed; audio from a worklet to a recorder worker writing OPFS, never through the page; the take raw at 32-bit float (24-bit optional), its gain in the recipe · proposed · → decisions/024-record-is-previewed-until-armed.md
- 025 · cell-ui draws the audio views, at a tag; its tokens mapped to the app's theme · proposed · → decisions/025-cell-ui-draws-the-audio-views.md
- 026 · Crates and bundles organised in place: a bundle laid out by its layout (a pack's fixed lists, a plain bundle's growing ones), a crate ordered by dragging or a sort, many pages put in at once, a page moved with its links, its own properties edited, every question the app's own dialog · proposed · → decisions/026-crates-and-bundles-organised.md
- 027 · The wire logged, traced and named: a MIDI log both ways that only listens; traces (`midi-trace/1`, reading `ko133.trace/1`) kept as data pages; a tap for a vendor's web tool; controls named by drivers and learned, kept on device pages (`controls:`); what is generic proposed to webmidi, the schema to the hub · proposed · → decisions/027-the-wire-logged-traced-and-named.md
- 028 · Edits are layers over a view: the sample editor draws with cell-ui's `Waveform`, `Spectrograph` and `Spectrum`, its region, fades and cuts cell-ui's edit layers in their overlay (`Region`, `Ramps`, `Markers`, v0.3.0, its labels clear of the handles at v0.3.1); a harmonograph tuned to the selection's pitch; Record shows the input's spectrum and waterfall; a scalogram under the waveform at v0.4.0 · proposed · → decisions/028-edits-are-layers-over-a-view.md
- 029 · A bounce chooses its rate and its depth: resampling is a bounce to another rate through the renditions' resampler, a new page beside the original; 32-bit float by default, 24-bit and 16-bit chosen; a rendition's bytes unchanged · proposed · → decisions/029-a-bounce-chooses-its-rate-and-depth.md
- 030 · Peaks are kept beside the library: a min and a max a 256 frames of the mono mix, in the hidden `.peaks/` by the file's hash, a cache; kept when a file comes in or is first opened; a page draws its waveform from them before reading its file, a 300 s take in under 100 ms · proposed · → decisions/030-peaks-are-kept-beside-the-library.md
- 031 · Takes are saved as they end: armed stays armed, a take each trigger; a direct take ignores trigger and release; each take a recording page at once, titled by its time, its peaks kept; the session's takes listed newest first, renamed, played, chopped, dropped with Undo; a monitor; the transport, the deck, then the takes · proposed · → decisions/031-takes-are-saved-as-they-end.md
- 032 · One tree: the sidebar one tree searched and filtered at its top (devices with the bundles laid out for their driver, their snapshots and instruments; kinds; crates and bundles opening onto their pages; tags a folder); Import, Record and Compose in the context and their views; a trail with the pages beside it; panes sized by hand; a view's head a line · proposed · → decisions/032-one-tree-and-panes-sized-by-hand.md
- 033 · Tags suggested from features: a recording's level, envelope, spectrum and pitch measured in a worker over its first 60 s; tags in a fixed vocabulary, each with its reason, guesses (kick, snare, hat) marked; taken one by one in its context or in a batch pass with one Undo; nothing written but the tags · proposed · → decisions/033-tags-suggested-from-features.md
- 034 · The shell asks, providers answer: relations derived in core (written links, body mentions, rules such as a pack `for` a device), shown by key (held, owner); providers declare actions and context sections for a subject (library, view, page, tag) by rank; one view head; a page's Related at its foot · proposed · → decisions/034-the-shell-asks-providers-answer.md
- 035 · A view is a query and a table: queries read in core in SilverBullet's shape (source, where, order by, limit, select); columns declared by providers double as fields; one PageTable for kinds, tags and query blocks; saved views are notes with a ```query block · proposed · → decisions/035-a-view-is-a-query-and-a-table.md
- 036 · Ticked pages are a subject: one selection for the app, cleared as the view changes; its actions (take out in a crate, crate, bundle, tag, suggest tags, delete) declared by a provider, shown in one SelectionBar and first in the palette · proposed · → decisions/036-ticked-pages-are-a-subject.md
- 037 · A page is its blocks, a driver is a provider: blocks declared on a subject with when, order, compact and replaces; every page's body by what it is in one provider; each driver's panel, readouts and actions (pull, hear as) in a provider of its own; `DRIVER_VIEWS` gone · proposed · → decisions/037-a-page-is-its-blocks-a-driver-is-a-provider.md
- 038 · Drops are declared as what a subject takes: a crate, an editable bundle and a tag take dropped pages; targets are tree rows and a view's head, which says what a drop would do; a ticked row carries every ticked page; a drop at a place stays its view's own · proposed · → decisions/038-drops-are-declared-as-what-a-subject-takes.md
- 039 · The person's cells pages read, filed, searched and rendered by cells in a worker: imported as cells writes them under `cells/`, filed as cells' learned layer, a fragment's facet its folder's (`cells/bass/`), the Cells view with neighbours and nearest presets, heard 8 s, rendered into `recordings/rendered/`; a provider of the shell; nothing re-parsed, the format unchanged · proposed · → decisions/039-cells-pages-read-by-cells-in-a-worker.md
