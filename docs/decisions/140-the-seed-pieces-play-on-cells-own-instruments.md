# 140 · The seed's pieces play on the instruments cells writes them for

**Date:** 2026-12-10 · **Status:** accepted (#160 rung 10; the owner, 2026-12-10: "take the new example pieces and instruments from cells")

## Context

Decision 105 performed four of cells' pieces on the seed's own five instruments, each part by its range, until cells wrote its pieces as a score and instruments of their own (yggi/cells#1076).
cells did (yggi/cells#1129, decision 131 there): engines (`drumkit`, `synthbass`, `acidbass`, `synthlead`, `synthstab`, `synthpad`, `synthfx`) and the patches its pieces take (`zell_bass`, `hypercell_hook`, `brothers_fx`, `wales_bleep`, …), and two new pieces on them, 42 Wales and the ensemble (yggi/cells#1127).

## Decision

- The seed takes six of cells' pieces: the four, 42 Wales and the ensemble.
- Every instrument of cells a seed piece takes is copied into the seed as a page of its own, `instruments/seed/cells-<id>.md`, its text and prose as cells writes them at the pin, its id `seed_<id>` so it never stands for cells' own.
- A piece's performance plays each part on the copy of the instrument its voice takes: the part's label is its voice's name (`pieceMidi` names a track by its voice), the piece's `references` name each voice's instrument.
- A copy is tagged `cells`, and `drums` where a piece's drum track plays on it; never `audition`, and an instrument picker lists those tagged `audition` first, so a part's first voice stays one of the seed's own (`cellsTargets`).
- A piece that takes no instrument (Bach's) keeps decision 105's performance by range on the seed's own five.
- A patch's settings a piece writes on its copy (an accent passed by reference, a wave) are the piece's, not the instrument's: the performance plays the instrument at its defaults.

## Consequences

The seed's pieces sound as cells means them, a knob of the instrument a knob of the part, and a new piece of cells needs only its key in `SEED_PIECES`.
The seed grows by 21 instrument pages (`SEED_VERSION` 8); a library that had version 7 gains them when it adds the seed again.
An engine a patch takes (`from synthbass(…)`) resolves in cells' library, which every compile here holds.
