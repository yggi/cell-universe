# 122 · An instrument is played from its page

**Date:** 2026-12-09 · **Status:** proposed (the owner, 2026-12-09, on the saw bass's page: "hear (this should be from audition, with baseline by default and the others available in a drop-down) … saw bass should have its two controls here, cutoff and res … audition (not needed down here anymore … on this page, we want to audition the page's instrument, nothing else)") · Builds on [042](042-views-are-screens-and-the-app-has-a-face.md), [049](049-the-seed-and-the-tools-on-it.md), [105](105-instruments-of-cells-with-knobs-and-pieces-performed-on-them.md) and [114](114-a-performance-played-live-on-cells-shell.md)

## Context

An instrument of cells' page offered its fragment heard alone (8 s of cells' host), a line saying what a cells page is, its text open, and at the bottom an Audition whose list of voices could send the auditions anywhere.
Its knobs were only reachable in a performance, and its Audition's picker made the page about every voice but its own.

## Decision

1. **Its Hear plays it over an audition** (`src/app/instrument.svelte.ts`): the page's own panel names which, a list of the auditions (a kit's: the drum scores) whose default suits its tag (a bass over the bassline, a lead over the melody, a pad over the chords, keys over the arpeggiator), looping, as a performance of one voice on cells' shell.
2. **Its knobs are on its page** (`src/app/InstrumentPanel.svelte`): its signature's optional parameters as cells reads its panel, each a slider heard as it turns where cells moves it live, else loaded on its beat; kept for the visit, never written to the page.
3. **The Audition below it is gone**: on an instrument's page only that instrument is heard; a device's page keeps its Audition with its voices.
4. **A cells page's text is folded under its signature** (the line naming what it takes `from`), open while it is edited or cells finds an error; the line that only said what a cells page is, is dropped.
5. **"Its neighbours in Cells" is "Similar in Cells"**, and the Cells view says what its neighbours are, each heard there or opened at its page.

## Consequences

- One instrument page is the place to hear and shape a sound; a performance still keeps knobs, this page does not.
- What comes next on the page (a piano where it can be played, its preconditions on a device, rendering it as samples, its place in a setup's chain) is tracked by the issue this decision's pull request opens.
