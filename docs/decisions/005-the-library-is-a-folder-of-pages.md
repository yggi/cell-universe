# 005 · The library is a folder of pages

**Date:** 2026-12-05 · **Status:** accepted (the owner, in the planning conversation of 2026-12-05): SilverBullet "can be both [sync and UI]; we can use it to avoid reinventing the wheel, but we should not lean on it too much; it is not a plugin for SilverBullet".

## Decision

- **The library is a folder:** an item is a markdown page with YAML frontmatter beside its attachment (a WAV, a SysEx dump, a pack); a device, a snapshot, a set and a configuration are pages too.
- **A cells fragment is already such a page** (cells decisions 047 and 051), so it is stored as written.
- **The format is ours, written down and versioned**; that SilverBullet can open it is a property kept, not a dependency.
- **In the browser** the folder lives in OPFS; on the desktop it can be mirrored into a real folder.
- **A remote is a narrow interface** (list, get and put by path, with an etag): a folder first, SilverBullet's HTTP API second.
- **Blobs are addressed by content and never conflict**; only frontmatter is merged.

## Consequences

- A SilverBullet space opened on the library browses, queries and annotates it, and cell-universe reads frontmatter edited there back.
- SilverBullet's API differs between its versions and its handling of attachments is limited (its own docs, searched 2026-12-05), so its remote is tested against a pinned version.
