# 093 · The tree starts at home, and a pack is composed from its pages

**Date:** 2026-12-07 · **Status:** accepted (the owner, 2026-12-07: "left sidebar needs a home button at the top"; "create a pack should not be a top-level entry. it belongs to circuit tracks do/edit and as a context operation, e.g for a crate of samples")

## Context

The tree's only way home was the signet in the bar, which a phone's drawer hides; and "Compose a pack" stood at the tree's foot and in the home's actions beside Record and Import, though a pack is the Circuit Tracks' alone.

## Decision

1. **Home is the tree's first row**, its icon a house, chosen while the home is open; gone while searching, as the foot's views are.
2. **Composing a pack starts where its pages are**: a Circuit Tracks' Do, Edit (since decision 091), the Bundles view's head, a crate holding a WAV recording or a Circuit Tracks instrument or project ("Compose a pack of it"), and ticked pages ("Compose a pack"); never the tree's foot or the home's head.
3. **A crate or ticked pages make a new pack** (`addTo` in `src/core/library/compose.ts`): each page in the next empty slot of its kind in order, one already there, one that fits no slot and one past a full list left out and counted in a notice; unsaved changes to another pack asked about first, as opening a pack does.

## Why

- A view that serves one device belongs with that device; the tree's foot is for what any library does.
- A crate is how a person gathers samples; making it a pack in one step saves placing 64 slots by hand.

## Consequences

- The composer is still a view of its own (`#/compose`), reached from the palette and the places above.
