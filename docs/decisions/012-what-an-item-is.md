# 012 · What an item is: five kinds by what flows in and out, a bundle and a crate, one relation that says what reads or made each, links SilverBullet indexes

**Date:** 2026-12-05 · **Status:** accepted. The names and the model are the owner's rulings (2026-12-05, after a naming round across the family): "crate is good, processor is good. one kind with stream. snapshot as a bundle with a device, similar as engine of instrument, source of sample, driver of device"; snippet dropped "until we really need it"; "device and data stay". The SilverBullet details (section 5): "details look good" (the owner, 2026-12-05).

## Context

Version 1 of the format ([format.md](../format.md)) had a kind per thing a device happens to hold: sample, patch, project, config, set, snapshot.
The owner asked for a systematization by what an item does, then for a true-names round, so that each word means one thing across the family (the hub's practices: "a general word is never a name on its own").
The round read cells (733a753), the hub's glossary, webmidi, ep133-sysex and KO-Multitool, and found:

- **"sound"** means two things already: cells' "a sound" is a voice, a kit or a mix (its decision 064); the EP-133's sounds are its samples. A third meaning would be a third.
- **"module"** is cells' processor after its voices (its decision 067), and a modular synth's module is any unit, a source too; cells' own `lfo` module is one.
- **"engine"** is cells' and jambot's code (`src/engine`, `packages/engine`), and here a sound model ([decision 007](007-drivers-engines-transports.md)).
- **"score"** and **"instrument"** mean here what cells means: the conductor's half that instruments play (its decision 063), and a fragment that defines voices (its decision 054).
- **"collection"** is cells' fragment with no signature (its decision 075); **"patch"** is webmidi's patchbay, flow3r-aeiou's JSON instrument and cells' text edit.
- **"project"** on the EP-133 and the Circuit Tracks is the device's bundle of score, instruments and samples, not audio; version 1 filed it apart, a first draft of version 2 filed it as sound, wrongly.

## Decision

### 1. Five kinds of item, by what flows in and out

| Kind           | In → out                                                                 | Its relation                                              |
| -------------- | ------------------------------------------------------------------------ | --------------------------------------------------------- |
| **recording**  | → audio, static                                                          | `source`: where it came from (a device, a bundle, a page) |
| **score**      | → events, static                                                         | `source`                                                  |
| **instrument** | events → audio                                                           | `engine`: what reads its parameters                       |
| **processor**  | audio → audio or events → events, by `stream: audio` or `stream: events` | `engine`                                                  |
| **data**       | unknown                                                                  | none                                                      |

- Every item has a `format` (wav, midi, syx, cells, ncs, cc-map …); a static kind has a format alone, a kind that transforms has an engine besides.
- A sample is a short recording; a view may filter them, the format doesn't name them.
- An arpeggiator, a sequencer or a cells performer is an event processor; a filter, a delay or cells' `lowpass` module is an audio processor.

### 2. Two kinds that hold others

- **A bundle** holds its parts in **slots**, by a **layout** a driver defines (`circuit-tracks/pack`, `circuit-tracks/project`, `ep-133/project`), and loads or plays as one.
  Bundles nest: a pack is a bundle of projects, instruments and recordings.
  A bundle may carry its native file as its attachment (an `.ncs`); its slots are what the library knows of its parts.
- **A snapshot is a bundle with a `device` and a `taken`**: what a device held at a time, its layout the device's.
- **A crate** is a list of pages, by the owner's choosing: no layout, its order the owner's; a page may be in many crates.

### 3. A device, and its driver

A **device** is a page with a `driver` (decision 007's device model); what it holds now is its latest snapshot, derived, never written.

### 4. Each page names one thing that reads or made it

An instrument's or a processor's engine, a recording's or a score's source, a device's driver, a bundle's layout and a snapshot's device: one relation per kind, its key the relation's name.
Engines, drivers and layouts are names the code knows; a source and a device are pages.
Everything else (what a device holds, which crates hold a page, duplicates by hash) is derived from these and the slots, never written.
They are not one key (an `origin`): an engine, a driver and a layout are what reads a page, names the code knows; a source and a device are where it came from, pages; one key would hold both and say less (the owner: "only if it brings actual benefit").

### 5. The frontmatter is the store, and SilverBullet indexes it

SilverBullet 3.0.1 (its docs and `plugs/index/relation.ts` at 353bbae, read): a frontmatter key's value is a page attribute; a wiki link in a top-level value, or a nested value that is exactly one link, is indexed as a relation whose kind is the key; file metadata (`name`, `created`, `lastModified`, `perm`) wins over a frontmatter key of the same name; `tags` are its user tags.

- **A link to a page is a quoted wiki link with its full path**: `device: "[[devices/circuit-tracks]]"`, a crate's `members: ["[[sounds/kick]]"]`, a slot `- "[[instruments/acid]]"`; SilverBullet's graph, backlinks and queries then see every relation the library writes, with nothing of ours installed.
- **A name the code knows is a plain string**: `engine: circuit`, `driver: circuit-tracks`, `layout: circuit-tracks/pack`, `format: wav`.
- **`created` becomes `added`** (when the item entered the library), since SilverBullet's own `created` hides ours; `name` stays unwritten (the title is `title`).
- **`kind` stays a key, not a tag**: exactly one per page, read without guessing among tags, queried in SilverBullet as `where _.kind == "recording"`; `tags` stay the owner's.
- **An attachment stays a file's name beside its page**, and the body embeds it (a Markdown embed of the bare file name, relative to the page), so SilverBullet plays it and links it.

### 6. Version 1 is read, and migrated by a line or two a page

sample → recording, patch → instrument, config → data (its `scheme` the `format`), project → bundle (its layout from its format, its file attached), a set with slots → bundle, a set without → crate, snapshot → bundle with its device; `created` → `added`, a page name in a relation → its wiki link.
A cells fragment reads as an instrument or a score by its facet, as before; whether it is a fragment or a whole piece is cells' and stays in `cells.role`.

## Why

- **By what flows**, the kinds are a signature each (static audio, static events, events to audio, same to same), so a new thing finds its kind by asking what it takes and gives, not by which device holds it.
- **The names are the family's**: score and instrument mean what cells means; recording, processor, bundle and crate are free in every project read; module, sound, collection and patch stay with the projects that use them.
- **One relation per kind** is the smallest structure that answers what a library is asked (what plays this, where did it come from, what is on the device), relational without a schema of schemas.
- **Links SilverBullet indexes** cost a pair of brackets and give the owner's other tool the whole graph; the format stays ours (decision 005).

## Consequences

- The hub's glossary gets rows for recording, processor, engine, bundle, crate and layout, and cell-universe's patch row becomes an instrument row.
- `src/core/format/` reads both versions and migrates; the views follow the kinds; a pack composes into a bundle.
- No snippet kind until one is needed; a score fragment is a score.
