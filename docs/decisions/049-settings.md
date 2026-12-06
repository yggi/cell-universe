# 049 · Settings: taste kept with the library, the machine's in the browser, one view

**Date:** 2026-12-06 · **Status:** accepted (the owner, 2026-12-06, on the proposal of a Settings view, `settings.md` for taste and the browser for the machine, and a link from each picture: "yes, as proposed. format change accepted").

## Context

The app's settings were each in a place of their own: light or dark an action behind ⋯ (decision 017), the audio output a section of the devices' context (decision 046), the sample editor's picture reset on every page, and a picture's look nowhere but the theme.
cell-ui's views take a look, a colouring and a tuner's reference that the person had no way to choose.
The owner asked for settings, visualisation's first, and a good place for them.

## Decision

1. **A setting is declared once by a provider** (`settings` and `settingGroups` on a provider, decision 034): its key, its group, its label, its shape (a choice, a number with its range and unit, a switch), its default, and where it is kept (`src/core/library/settings.ts`, `src/app/contrib/settings.ts`).
2. **Taste is kept with the library**, in `settings.md`'s frontmatter under `settings:`.
   The page is written on the first change and holds only what differs from a default; a reset takes the key out, and `settings:` with its last key.
   Each change is written with an Undo, a number when its slider is let go.
   A value a setting doesn't take is set aside, the default used and the problem said; a key the app doesn't know is kept through every change.
3. **What belongs to this machine stays in this browser**: which of Record's pictures run, beside light or dark (decision 017) and the audio output (decision 046), which keep their own stores and are shown in the same view.
4. **One Settings view** (`#/settings`, a declared screen, decision 042), each group in its order, every setting saying where it is kept and offering Reset where it differs; opened from ⋯, the palette, `settings.md`'s page, and a link by each picture to its group (`#/settings/record`, `#/settings/editor`, `#/settings/pictures`).
5. **The first settings**: the look of still pictures and of live ones (as the theme, flat, amber, phosphor, p7, ink), colour by pitch, which of Record's four pictures run, the picture under a recording's waveform, the tuner's A4 (415 to 466 Hz, 440) and its band (1 to 10 cents, 3).
   Every cell-ui view asks `pictures` (`src/app/pictures.svelte.ts`), which reads them.

## Why

- **The library is its files** (decision 005): taste set on one machine is the same on another, through the mirror, and SilverBullet shows and edits it, as it keeps its own settings in a page of the space.
- **Only what differs is written**: a default improved in the app reaches every library that never changed it, where a page of every default would freeze them.
- **A machine's limits are not taste**: a phone that can't run four live pictures shouldn't turn them off on the desktop.

## Why not the others

- **Everything in the browser**: nothing to migrate, but it would not travel, the reason decisions 040 and 044 put repositories and views in pages.
- **Settings on `universe.md`**: the library's own page says its format; a reader that checks it shouldn't meet the app's taste.
- **One page per group, or per setting**: more files for a handful of keys; one page is one place to look.
- **The page written with every default on a library's first opening** (as the views are, decision 044): it would freeze the defaults; the Settings view, one click away, shows them all.

## Consequences

- `node tools/settings/e2e.mjs` (2026-12-06: passes): a fresh library has no `settings.md`; a look chosen writes it alone and Undo takes it out; A4 dragged to 442 is written on release; a hand-written `a4: 500` is set aside and said, a key `mine` kept through the next change; a picture turned off for Record is kept in this browser and leaves the page alone; the editor's picture chosen is what a recording's page opens with; its link opens the editor's group.
- `settings.md` is no kind and adds no version of the format: an older reader reads a note.
- A driver may declare a group of its own, the same way.
