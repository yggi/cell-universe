# 190 · The stage as a rack, and a ministage

**Date:** 2026-12-21 · **Status:** accepted, steps 1 to 3 built (the owner, 2026-12-21: "we should turn the table by 90 degrees. columns/tabs for parts, data flow from top to bottom ... on wide screen it's a table, on narrow screen the columns are tabs. rows have summary/expand. score page holds the stage directly, view toggle at the top. instrument and processor pages has a 'ministage' ... it offers 'new play' and 'use in play' ... one should not be able to build out an instrument page itself to a full score arrangement"; then "each element with a face has a 'frontpanel' toggle ... all faces with panel toggled on are shown in the frontpanel-rack, between the stage table/graph and the keyboard/pads control surface ... an extension of the surface mechanism itself"; "panel toggles saved in the play"; on the proposal: "go ahead. your 'input' is better than my 'control'", the ministage even smaller, with no "Hear it" wrapper, its input and output chosen in its rows, only the rows that apply shown, the subject's face and its level on the front panel, accompanying kept as a quick choice) · Builds on [184](184-parts-chains-and-the-mix.md), [185](185-one-stage-for-every-page-that-plays.md) and [189](189-the-stage-as-a-graph.md)

## Context

The stage's table (decision 185) read a part a row and what it goes through left to right. A play's notes go one way, from the score down to the outputs, and a rack of gear is read that way: each part a column, what it passes through stacked under it. An instrument or a processor page held a whole stage too, so it could be built out into an arrangement that belongs on a play's own page.

## Decision

1. **The table turned by 90°**: a column a part (the score's, then its audio parts and live parts), its rows top to bottom as its notes go: Input, Events, Voices, Audio, Mix; the play's own processors a row above the parts, across them. Table | Graph stays the lens.
2. **Rows shut to their summaries** for every column at once, so the columns stay level: a shut row shows its cards' names and a strip's level, no faces and no "+". Which rows are shut is kept in this browser (`stage.rows.shut`), as the lens is. A row no part uses is a thin line with its "+" in its head.
3. **Narrow (640 px or less), the columns are tabs**: one part at a time, its rows as they are; choosing a score part's tab chooses the part.
4. **The score page holds the stage** directly under its head, the lens at the top (step 2).
5. **A ministage on instrument and processor pages** (step 3): the page's subject fixed; only the rows that apply shown; its input (a score's part, the keys) and its output, and a processor's instrument, chosen in their rows; free elements chosen straight from their row; the subject's face and its level on the front panel, not in its row; accompanying ("with …") kept as a quick choice where it applies.
6. **Kept on the page** (step 4, library format 11): a ministage's values as the page's audition (`audition:`), and on a play each stage's front-panel toggle (`panel: true`).
7. **New play, Use in play** (step 5): a new play page made from the ministage (replacing "Keep as a play"), or the subject put into a slot of a play that exists, chosen from those it fits.
8. **The front panel** (step 6): a face toggled onto it is shown between the stage and the keys or pads, the face of what the keys play always; built in cell-ui as an extension of its surface (numbered control slots beside the note regions), then drawn here.

## Why

- Top to bottom is how the notes go and how a rack is read; a part's column keeps everything that shapes it together, and a phone shows one column as a tab.
- An instrument or processor page auditions and chooses; building beyond that is a play's own page, reached by New play or Use in play.

## Consequences

- Built (step 1): [the band's rack](190/built-rack.png), [Voices and Mix shut](190/built-rows-shut.png), [a phone's tabs](190/built-narrow.png). The rack is today's table's markup laid out by CSS grid (a part and its line `display: contents`, each cell placed by its row and its column `--at`), so its cards, faces, "+" and strips are unchanged, and so are the end-to-end runs' selectors.
- Built (step 2): [the score page](190/built-score-page.png): the transport first, Table | Graph at its end, then the score's roll and what it says as the rack's Score row (a `score` snippet the score view hands the stage, above the graph too), the parts, and the mix's block as its Master row, the main chain into the output. The voices' faces still open on the part chosen.
- Built (step 3): [an instrument's ministage](190/built-instrument.png), [with drums](190/built-instrument-with-drums.png), [a processor's](190/built-processor.png). `Stage` with `mini`: no graph, no Mix row, no "+" beside its rows, a row shown only where it holds something (Events, Audio, Voices beside the subject), the parts' heads only where there are several; its output alone below it (`Its output`), else the mix's block where it has a main chain. The page fills a part's Input cell (`input`): an instrument's score ("Auto-play over"), "with drums" or "with a melody" as a quick choice, and the accompaniment's score, Play along and ✕ in its own column, its voice chosen in its Voices cell (`onpin`); a processor's score ("Over"). The front panel: on an instrument's page its knobs (`InstrumentPanel`, no longer a block of its own) and its level; on a processor's, its controls opened as the page opens and not again on its card, the level of the parts it runs on, and the face of the voice the keys play.
- The lead's parts are those pinned to the page's instrument: a score the accompaniment can't be laid beside leaves the lead without a column, and its chooser goes in the first.
- Steps 4 to 6 follow in their own pull requests; step 4 is the format change, step 6 starts in cell-ui.
