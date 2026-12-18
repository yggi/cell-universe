# 175 · Attention declared once, and a page's story

**Date:** 2026-12-18 · **Status:** accepted, built (the owner, 2026-12-18: "go for 332 now"; #332's steps 1 and 3, from the brief of 174: "it highlights anything that needs attention … be it temporarily … or permanent", "rich history and recipe intro for recordings") · Builds on [062](062-one-history-of-the-librarys-changes.md), [080](080-the-clock-followed-led-sent-and-kept-on-a-setup.md), [089](089-grey-a-chromatic-hairline-and-the-home-a-control-room.md), [139](139-three-tiers-device-configuration-and-state.md) and [174](174-the-home-a-status-grid-its-history-in-the-context.md)

## Context

Lamps say how things stand; nothing said what had just changed, and each view decided alone what to light (the tree its missing devices, the setup's plates their offline ones).
A recording's page kept where it came from (`source`, `added`), its recipe and the slices cut beside it, but nothing told it as a story.

## Decision

1. **Attention is declared once** (`Provider.attention`, `Attention`, `src/app/contrib/attention.ts`): conditions that hold now, each its subject (a page's name), its domain (`status`, where we are; `options`, what we have), its tone (`normal`, `live`, `look`, `warn`), its words, and the tile it lights. Declared now: a device online, a device the setup needs not here, a device sending its clock and its transport running (as heard, decision 080), the clock this computer runs, a background recording, a wire that failed its check, a page that can't be read.
2. **A condition beginning or ending is a moment** (`src/app/attention/`): in its own words (`came online`, `started (Start)`, `stopped sending its clock`), said for 8 s, one a subject a second at most, the newest 50 kept for this visit. The first look is what holds, no moment.
3. **Every view lights what it draws from the same place**: the status grid's tile on the bright hairline while its moment is said; the setup's plate (a moment on the hairline, a lasting look amber, a warning red); the tree's row on the hairline; the status block says the latest moment in one line that is always there, so nothing moves; the context's History lists the moments among the changes, scoped to their subject. The clocks devices send are heard while the home is open.
4. **A page's story from its own facts** (`storyOf`, `src/core/library/story.ts`), first in its History: recorded from a device or an input, added, an edit of another page or chopped from it with its sibling slices (same source, same file), bounced or made from another, its recipe's edits in the editor's words (`recipeChanges`), and the pages made from it; each line its time where the page keeps one and its pages linked. No format change.

## Why

- **One declaration, every view**: a device going away is drawn the same on the tile, the plate and the row, and adding a condition lights them all.
- **Moments from conditions** keep providers simple and honest: they say what holds; the store alone says what changed, so nothing is told twice or missed between views.
- **The story is already in the pages**: `source`, `added` and the recipe say it; telling it needs no history kept, and works for every page ever made.

## Consequences

- Not declared yet, waiting on what drivers know: a sequencer or an arpeggiator running on a device (`Driver.sequencer` says what a device has, not what runs), a file a page names that is missing beyond the library's problems.
- Moments last this visit, as the changes do (062); keeping them and the changes across reloads changes where the library's history lives, a recommendation in #332.
- `tools/home/e2e.mjs` holds a device's Start and clock heard as a moment, its tile and plate lit and the moment in the History; `story.test.ts` and `moments.test.ts` the rest.
