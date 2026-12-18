# 174 · The home a status grid, its history in the context

**Date:** 2026-12-18 · **Status:** accepted, built (the owner, 2026-12-18: "improve the status grid … (smart) icons, goto, quick action, more … per tile, grouping of tiles in subsections (use-edit-manage) … number of library pages goes to storage tile, one tile per main head", "problem header shift page down … notification must not shift the layout", "duplicate info between annunciator and grid … merge into one powerful status grid widget", "journal goes to the context, as history", "folding sections in context with summary/details", "'Library' in title turns 'Home'") · Builds on [034](034-the-shell-asks-providers-answer.md), [044](044-views-are-pages-and-a-repository-lists-its-own.md), [061](061-a-ui-layer-staged-for-cell-ui.md), [062](062-one-history-of-the-librarys-changes.md) and [089](089-grey-a-chromatic-hairline-and-the-home-a-control-room.md); amends 089's control room

## Context

The home (decision 089) drew the setup, an annunciator of lamps, a journal and a row of gauges; four of the lamps (clock, wires, library, storage) were drawn twice, once as lamps and once as gauges.
Problems were a banner over the view, so one appearing pushed the page down and gave a tablet's home a scroll; they could only be dismissed all at once.
The journal sat in the centre though it is a history of the library, not a reading of how things stand; the context's sections could not fold.

## Decision

1. **A problem never moves the view.** The banner is gone: a new problem is told as a toast offering Show (the system tab), one an alarm raised told once, as its error; the bar's system icon carries its count as before.
2. **A problem has what can be done about it** (`ProblemList.svelte`): a page's names its page and line and offers Take away (asked, undone as any change, 062) and Ignore; an action's Ignore puts it away. A page's ignored problem is kept in this browser by its words, so it is said again once it changes; Ignore all, and Show again.
3. **One status grid** (`src/ui/StatusGrid.svelte`, staged for cell-ui): every lamp once, as a tile: its icon (chosen by how it stands where that says more: play or playing), its word and reading; a tap goes where it leads, its quick action beside its reading, ⋯ holding the way there and every action (`Lamp.icon`, `Lamp.actions`). Those named `large` draw their reading large, its level a bar, two columns wide. The ` ```status ` block draws it with Acknowledge, the lines that ask for a look and the problems with their actions under it. ` ```lamps `, ` ```gauges ` and ` ```journal ` stay for a page that names them.
4. **Its tiles in sections** (`Lamp.group`), decision 139's tiers over the status: **Use**, what things are doing (clock, play, work); **Edit**, how they are set up (the setup loaded, its devices here of those it needs, and its wires); **Manage**, what they are (storage, MIDI, problems, notices, sync, update, agent); then **Library**, the options: one tile a head of the library (recordings with their length, scores, instruments, processors, bundles, crates, setups, repositories, data and notes, tags), each its count and its kind's icon, Record or Import or New crate its quick action. The library's page count is on the Storage tile, with its format where an upgrade waits; the Library lamp is gone.
5. **The home is the setup beside the status** (the layout `home`: `setup status`, the status first on a phone); its title is Home, the library's name in the line beside it, and the view is Home in the crumbs and the palette.
6. **A home still as the app wrote an older one is drawn as the home is written now** (`PAST_HOME_BODIES`, `isPastHome`), and Edit the home writes the new one over it: it was never the person's (044); one the person changed is theirs and drawn as it is.
7. **The journal is the context's History**: the library's on the home, a page's and its subtree's on a page (the changes that touched its file or one under it, the pages added under it), a folder's on a folder (`src/app/journal/`).
8. **The context's sections fold** (`Section`'s `folds`, `summary`): a folded section is its head and a line of what it holds; a section may start folded (`folded`); each stays as the person left it, in this browser.

## Why

- **A notice over the view, never in its flow**: a layout that moves under the hand is worse than one that waits a tap away; the count is already in the bar.
- **Each reading once**: two places for the clock disagree as soon as one of them lags; a grid with a few readings large keeps the control room's hierarchy without the duplicate.
- **Attention in the view for it**: what is wrong is listed where the person looks at how things stand, with the way to deal with it beside it.
- **History beside what it is about**: the centre is the present (how things stand, what we have); the context is where a subject's past belongs, scoped to it.

## Consequences

- The home's two domains (status: the setup, devices, where we are; options: the library, where we can go), what asks for attention highlighted in each, a recording's rich history (recorded from, chopped, recipe) and a history kept across reloads are planned in [#332](https://github.com/yggi/cell-universe/issues/332), not built here.
- `tools/home/e2e.mjs` holds the status grid with each reading once, the History in the context, a page that can't be read listed and ignored with nothing moved, and the new home's page.
