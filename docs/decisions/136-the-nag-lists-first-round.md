# 136 · The nag list's first round: deletes say what goes, kinds as icons, Use for Control

**Date:** 2026-12-10 · **Status:** accepted, built (the owner's nag list, #229) · Builds on [022](022-documented-is-done-persistent-is-asked-risky-is-off.md), [044](044-views-are-pages-and-a-repository-lists-its-own.md) and [135](135-a-pages-head-its-cards-and-actions-shared.md)

## Context

The owner went through the app and wrote down what bothered them (#229).
A crate's delete asked nothing unless another page linked to it, so it never said that its members stay.
The kinds were three-letter codes (REC, SCO, INS) in the tree, the head, tables and pills.
A kind's view opened on a line of prose over its list, while the context pane beside it said nothing.
A recording's page said its rate, channels, depth and length in its head and again under its waveform.
The Notes head listed the app's own pages under `views/` as if they were the person's notes.
A device's first tier was called Control, the same word as the controller's role (`roles.ts`).

## Decision

1. **Every delete asks, and says what goes and what stays** (`deletionOf`, `src/core/library/pages.ts`; `askDelete`, `removeAll`): the files that go, the pages a deleted page holds or names that stay (a crate's members, a bundle's slots, a setup's devices, a copy's source), and the links left pointing at nothing; one page or many alike, Undo as before.
2. **A kind is its icon** (`KIND[k].icon`, `src/app/KindTag.svelte`), coloured by its group as the code was; the code and the kind are its title and its name to a screen reader; a snapshot has its own (a camera).
3. **What a kind's view is goes in the context pane** (an About section), no longer over its list; the query stays over it, a tap away from its page.
4. **A recording's facts are said once**, in its head; under its waveform only what its page doesn't say (a page written before `rate` was kept).
5. **`views/` is internal in the tree**: one faded folder at the end of its kind's head, folded, the person's notes by folder before it.
6. **The first tier is Use** (the owner: "control/edit/manage becomes use/edit/manage"); its id and address stay `control`, so no bookmark breaks.

## Consequences

- A delete always takes one more tap; the owner asked for the warning.
- The rest of the nag list is tracked in #229 and the issues it links.
