# The shape

The architecture as argued in the planning conversation of 2026-12-05, before any code.
What is decided has a record in [decisions/](decisions/README.md); what is open is in [questions.md](questions.md).

## A reconciler, not a file browser

Three things, kept apart:

- **An item** is what a thing is: a blob addressed by the hash of its bytes, or a cells fragment by its `e3:` identity (cells' decision 106), with metadata about it (tags, provenance, the format it was identified as).
- **A placement** is where an item is: "EP-133 #1, slot 017", "Circuit Tracks, synth 1, patch 23", "flow3r, `/sys/patches/…`".
- **A snapshot** is what a device held when it was read, as a list of placements, taken in one pass.

Every feature reduces to these:

- **Backup** is a snapshot pulled into the library.
- **Loading a device** is the library compared with its last snapshot, a plan, and the plan applied.
- **"Where is this kick?"** is a question over placements.
- **Restore** is a snapshot applied.

KO-Multitool's per-device cache of the EP-133's library, keyed by slot sizes, is a small form of a snapshot (KO-Multitool `README.md` @ 8b4b49e, read).

## The views

Views over facets, not folders: an item can sit on three devices, carry four tags and come from one pack.

- **Devices**: every device the owner has, as instances (not models), each with its snapshots.
- **Samples**: every sound file.
- **Patches**: every synth or effect description of every engine, cells instruments among them.
- **Configurations**: what doesn't sound: knob layouts, CC maps, templates, webmidi panels.
- **Sets and backups**: projects, packs and snapshots, which are neither sounds nor configurations.

A tree is one way to show a view; lists, grids and the similarity graph are others.

## Drivers, engines, transports

Three kinds of code ([decision 007](decisions/007-drivers-engines-transports.md)):

| Kind          | Owns                                                                                                  | Examples                                                                                                                                                           |
| ------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Engine**    | a sound model: its parameter schema, its patch codec, perhaps a simulation                            | DX7-style FM (M-VAVE FM-1, Dexed); Novation's Circuit synth engine (Circuit, Circuit Tracks); Zoom MS effects (MS-50G, 60B, 70CDR); logue units (NTS-1 mk2); cells |
| **Driver**    | a device model: its slots, capacity, accepted formats, quirks, the engines it hosts, its capabilities | EP-133, Circuit Tracks, FM-1, flow3r, a cells synth                                                                                                                |
| **Transport** | bytes in and out                                                                                      | webmidi's SysEx transport; a file; later serial or USB mass storage (flow3r)                                                                                       |

A driver declares **capabilities**, each a trait with a safety tier ([decision 004](decisions/004-writes-follow-others-and-need-a-way-back.md)):
`Reference` (the MIDI implementation), `ControlSurface`, `Audition`, `SampleStore`, `PatchBank`, `ProjectStore`, `OpaqueBackup`.

### The ladder a driver climbs

Each rung is useful alone, and the low rungs need no code:

- **L0**: the MIDI implementation as data, a parameter schema; gives a reference page, a CC map and a control surface.
- **L1**: SysEx dumps captured and sent back; opaque backup for any device that dumps.
- **L2**: a structured patch codec; an editor, comparisons, translation within an engine family.
- **L3**: samples and projects managed.
- **L4**: a simulation in the browser.

A driver is tested against recorded traces, never only against a device: ep133-sysex's trace schema and its confidence markers (`docs/conventions.md` @ ca8d819, read) are the starting point, and a hub contract when a second driver uses them.
A driver can then be written at a desk, by a person or an agent, and only its last check needs the hardware.

### The parameter schema

One file of data per engine or device: each parameter's id, label, group, range, and where it lives (a CC, an NRPN, a SysEx offset, a cells signature's parameter).
From it come the reference page, the control surface, the CC map and the editor's layout.
The control surface is a webmidi panel (webmidi decision 005, control panels as data); the device registry builds on webmidi's book of device profiles by port name (webmidi decision 002), not on a second registry (webmidi `docs/MEMORY.md` @ 7acb327, read).
The schema's format is the first candidate for a hub contract, since webmidi, the drivers and cells' signatures all meet in it.

## Formats in three levels

1. **Opaque**: bytes, a hash, provenance; saved, restored, named, tagged. Every format gets this.
2. **Semi-opaque**: the container understood, its contents not (a Circuit Tracks pack unpacked into its parts; a project listed but not edited).
3. **Structured**: a schema and a codec; the editor, comparisons, the control surface, simulation.

Translation between engines is lossy and is not promised; it is offered within an engine family only (FM-1 and Dexed; Circuit and Circuit Tracks).

## Samples: one source, many renditions

- The imported file is kept untouched.
- An edit (trim, gain, normalise, fade, reverse) is a **recipe** stored beside it, never applied to the source.
- A **rendition** is the source through its recipe in a device's format, cached by (source hash, recipe, target format): mono s16 at 46,875 Hz for the EP-133 (ep133-sysex, read), 48 kHz mono 16-bit for the Circuit Tracks (Novation's support pages, read).
- Renditions are made by a pure resampler, so a hub contract can hold vectors for it ([decision 006](decisions/006-no-tone-js.md)).
- Tags come in two layers: deterministic features first (duration, loudness, onsets, pitch, spectral centroid; one-shot or loop, kick, hat, tonal), a learned embedding later for "more like this" and the graph.

## Cells

The full record is [decision 003](decisions/003-cells-items-are-fragment-files.md); what follows is what cells offers, read at yggi/cells 0db98db.

| Wanted                                      | In cells                                                                                                 |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| a synth description                         | instrument and module fragments (`fragments/instruments/`, `fragments/modules/`, decision 067)           |
| its knobs                                   | the fragment's signature: optional parameters with defaults, a jack a share from 0 to 1 (decision 065)   |
| a bank                                      | a document of fragments: several signatures in one file, each part taken and hashed alone (decision 082) |
| arpeggiators, sequencers, euclidean engines | plugin-fragments: WASM with no imports, deterministic, writing `fill()` braid text (decision 085)        |
| hearing it                                  | the renderer: events in, samples out, pure, in a worklet; `writeWav` (decision 062)                      |
| identity                                    | `e3:`, a fragment's hash of its cells' identities; a rename changes nothing (decisions 075, 106)         |
| driving hardware                            | MIDI cards, `map=midi(10, 2)`; notes, velocities, bends; no CC and no program change yet                 |
| finding things                              | the repository: query by style, fit, learn, recognise (`@yggi/cells/repository`, decisions 041, 048)     |

What follows here:

- **A cells instrument is a fragment file**, in the instruments view beside Circuit and DX7 patches; its signature is its parameter schema, so its control surface is generated as any engine's is.
- **A cells synth is a virtual device** in the devices view, as webmidi makes the built-in sound an output (webmidi decision 004).
- **Rendering into samples is the bridge to hardware**: a cells instrument rendered to WAV is a recording like any other, loaded onto a device that has no engine for it.
- **Hosting plugin-fragments makes cell-universe a cells host**: their fills run in a worker, with cells' window (at least 4 s filled ahead, chunks of 8 s, 250 ms before a worker counts as hung; cells `engine/buffer.ts`, decision 085 §6).
- **cells' repository is stateless by design** (decision 048: the learned layer is plain data the frontend hands each query, never stored). Its algorithms stay in cells, which they read the language for; cell-universe is the store: the user's own fragments and pieces, their provenance and their sync ([decision 008](decisions/008-the-users-fragments-live-here.md)).

## Storage and sync

[Decision 005](decisions/005-the-library-is-a-folder-of-pages.md):

- The library is a folder: an item is a markdown page with frontmatter beside its attachment; a device, a snapshot and a set are pages too.
- A cells fragment is already such a page (cells decisions 047 and 051).
- The library's home is OPFS on every device; on the desktop a folder mirrors it both ways through the File System Access API ([decision 015](decisions/015-home-and-mirror.md)).
- A **remote** is a narrow interface (list, get, put by path with an etag): a folder first, SilverBullet's HTTP API second.
- Blobs addressed by content never conflict; only metadata is merged.
- **Repositories** are places outside the library, added as devices are and spoken to by adapters; the mirror becomes one, SilverBullet, cells' seed, a shared universe and web sources are others ([repositories.md](repositories.md), decision 040).
- The tablet holds a **field kit**, not the whole library: pinned collections, what is on the connected devices, blobs fetched on demand ([decision 002](decisions/002-desktop-first-tablet-in-the-field.md)).

## Surfaces

[Decision 002](decisions/002-desktop-first-tablet-in-the-field.md):

- **Desktop:** tree, list and inspector side by side; no compromise on a deep dataset.
- **Tablet, landscape, 10 inches:** the same two main panes, the inspector sliding over; the field surface, close to the desktop.
- **Phone:** one pane at a time; everything doable, nothing optimised for.
- Touch is first-class from the first screen: nothing on hover only, drag and drop by long press; keyboard shortcuts an extra.
- A deep dataset on a tablet: virtualised lists, waveform peaks computed once and stored, analysis in workers, expensive results (embeddings, renders) computed on the desktop and synced as data.

## The stack

Svelte 5, Vite and Vitest, as Cell studio, Jambot and KO-Multitool; Web MIDI through webmidi; synthesis through cells' renderer; no Tone.js ([decision 006](decisions/006-no-tone-js.md)).
Web MIDI exists in Chromium on desktop and Android, not in Safari on iOS.
