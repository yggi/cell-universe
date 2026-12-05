# 001 · A library of its own

**Date:** 2026-12-05 · **Status:** accepted (the owner, in the planning conversation of 2026-12-05)

## Context

The owner wants one place for every musical device and format: samples, patches, projects, configurations, without gaps between ecosystems and without the manufacturers' apps.
KO-Multitool is a phone-first, read-only EP-133 tool; webmidi is the MIDI layer; cells is the language with a repository of fragments; SilverBullet was named as a possible sync backend.

## Decision

- **A new app, `yggi/cell-universe`**, named after Cell studio and *musica universalis*: it is directed at all devices and formats.
- **A frontend of cells, webmidi and ep133-sysex**, each at a tag; none of them imports it.
- **Not KO-Multitool grown:** KO-Multitool stays the phone-first EP-133 tool, and the EP-133 driver both need moves to a core when the second consumer needs it (the charter's rule 6).
- **Not a SilverBullet plugin:** SilverBullet can open and sync the library ([005](005-the-library-is-a-folder-of-pages.md)), and cell-universe runs without it.

## Consequences

- One more frontend for cells, webmidi and ep133-sysex to keep working at their next tag.
- KO-Multitool must move from `file:../ep133-sysex` to a tag before the two can share a driver.
