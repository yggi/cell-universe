# 138 · The home's mimic is its setup

**Date:** 2026-12-10 · **Status:** accepted (the owner, 2026-12-10: "go with setup instead of mimic, that's what it shows") · Builds on [089](089-grey-a-chromatic-hairline-and-the-home-a-control-room.md) and [137](137-names-settled-renamed-where-they-mislead-kept-where-context-tells.md)

## Context

Decision 089 drew the home's setup as a control room draws its plant and called it a **mimic**, the control room's word.
Decision 137 left the word open: the owner didn't like it.

## Decision

1. **It is the setup**: its block's heading and name to a screen reader are "Setup", its component `SetupDiagram.svelte` (was `Mimic.svelte`), the control room's area `setup` (was `mimic`).
2. **A home written before keeps working**: a layout's `aliases` read an area's old name as its own (`areaIn`, `src/app/contrib/index.ts`), so ` ```setup area=mimic ` is placed in `setup`; the person's page is never rewritten (decision 044), and a new home is written with `area=setup`.

## Consequences

- No format change: an area's name is the layout's, read by the app, not by the format's reader.
- The hub's glossary's _mimic_ row says the word is no longer used.
