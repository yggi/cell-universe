# 002 · Desktop first, the tablet in the field, the phone in a pinch

**Date:** 2026-12-05 · **Status:** accepted (the owner, in the planning conversation of 2026-12-05): "desktop-first (no compromises on diving into and managing a deep dataset), tablet-oriented (Chrome on a 10-inch Android tablet will be the primary surface in the field; it should be a close match to the desktop experience), phone-aware (everything should be doable, the UI should work, but it's more 'in a pinch')".

## Decision

- **Desktop:** tree, list and inspector side by side; the whole library.
- **Tablet, landscape:** the same two main panes, the inspector sliding over; not a separate mobile app.
- **Phone:** one pane at a time; everything reachable.
- **Touch is first-class from the first screen:** nothing on hover only, drag and drop by long press; keyboard shortcuts an extra.
- **The tablet holds a field kit:** pinned collections, what the connected devices hold, blobs fetched on demand; expensive results (embeddings, renders) are made on the desktop and synced as data.

## Consequences

- Sync between desktop and tablet is core, not optional: the library's home is OPFS, which every Chromium has, and a desktop folder is a mirror.
- Lists are virtualised and waveform peaks are stored, so a deep library stays fast on the tablet.
- Web MIDI on Android Chrome is proven by KO-Multitool (its `ROADMAP.md` @ 8b4b49e, a Pixel); several devices on one tablet need a powered hub, to be tested early.
