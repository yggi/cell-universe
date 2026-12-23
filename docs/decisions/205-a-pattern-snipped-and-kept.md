# 205 · A pattern snipped and kept

**Date:** 2026-12-23 · **Status:** proposed, built (the owner, 2026-12-23: "tool for universe to snip a pattern from a bigger score", and on the proposal: "decision: all as recommended")

## Context

A sequence took its steps from a score of one part, its first bars where it had more than fit (decision 200).
A band's bass line, or the second half of a melody, could not be taken, and steps drawn or played in lived only where they were made.

## Decision

1. **Any part of a score, and any bars of it.**
   A score of one part that fits is taken at once, as before.
   Any other opens what is taken under the head of the sequence: the part, from which bar, how many bars (8 at most), and the steps they make, drawn before they replace anything.
2. **A snip is what starts in its bars.**
   A note held on from before is left out and said so; one that runs past the end stops there.
   Drums are no part to take: a sequence plays one instrument.
3. **Keep** puts the steps, their rate, swing and transposition in the library as a page of their own, named after what they came from.
4. **A pattern is a processor of cells**, cells' Sequencer with the steps written in, tagged `pattern`.
   It runs by itself on any stage, and every sequence offers it beside the scores.

Snipping is `src/core/perform/score-steps.ts`, a pattern's page `src/core/cells/pattern.ts`, the choice `src/app/stage/SnipPattern.svelte`.

A page whose file is unchanged now keeps it when the library is read again (`src/app/opened.svelte.ts`): keeping a pattern from a score's page closed the stage it was drawn on.

## Why

- **A page of cells, not a kind of its own**: the library's format stays as it is, and what plays a processor plays a pattern.
- **Seen first**: which bars hold the line wanted is found by looking, and the steps there may be a hand's.

## Limits

- Bars are counted by the score's first meter.
- A pattern taken is a copy: changed later, it changes no sequence that took it.
