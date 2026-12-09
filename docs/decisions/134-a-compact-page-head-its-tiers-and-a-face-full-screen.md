# 134 · A compact page head, its tiers in one row, and a face full screen

**Date:** 2026-12-09 · **Status:** accepted, built (the owner on #222, after 130: "take 222 in a wide sense, the page head as a compact and informative unit"; on #220: "library format change accepted for 6, introduce genre") · Builds on [091](091-a-device-is-a-page-with-parts.md), [102](102-a-device-has-roles.md) and [130](130-a-devices-page-its-face-and-roles-its-control-page-its-tools.md)

## Context

On a tablet held sideways, a Circuit Tracks' remote control under 130's head took half the screen for headers: the head's title, its actions on two lines, its line of kind, facts, roles and tags, the parts' tabs, then the Control part's own tabs with the roles and the actions again.
The face was pushed off the screen, and 130 had folded 091's Edit tier into Control, so a tool said it was preparation only by a word beside its tab.
The owner asked for the head as a compact and informative unit, the tiers kept, the face full screen with no scrolling, and the page never pinched to zoom except what zooms itself.

## Decision

1. **The head is one row** (`ViewHead`'s `compact`, `src/app/item/PageHead.svelte`): the picture, the title, how it stands, and the actions at its end.
   - Where the row runs out of room, an action with an icon shows its icon alone, with its name as its title and accessible name.
   - How it stands is then its dot alone.
   - The line of kind, facts, roles and tags takes a slim row under it, cut and faded where it runs out; the context pane holds all of it.
2. **091's tiers are parts again** (`partsHere`, `src/app/contrib/index.ts`): Overview, Control (while performing), Edit (while preparing), On it, For it, Manage (never in front of an audience).
   - An Edit tool's address is `edit/<id>`. 130's `control/<id>` for one is led there, as 091's `do/<id>` still is (`movedPart`).
3. **One row of tabs under the head** (`src/app/device/SideNav.svelte`).
   - The open tier lays its tools out after its name in that row, and the others stay a name, a tap from their first tool.
   - Wider than its room, the row scrolls sideways inside itself.
   - The tool open fills the rest (`ControlPage.svelte`), with no second row of tabs and no chips or actions repeated from the head.
4. **The face drawn whole** (`src/ui/Fit.svelte`): scaled down to the room it has, never below 0.55 of its size (then it scrolls); the remote control's border and header line slimmer.
5. **The face full screen** (`RemoteControl.svelte`): a modal dialog of the whole viewport holding its name, Close and the face alone.
   - The face is scaled to fit, up to 2.5 times its size.
   - Nothing in it scrolls, a question before a send shows over it, and Escape or Close leaves it.
6. **The page is not zoomed** (`theme.css`, `src/app/nozoom.ts`, `index.html`).
   - `touch-action: pan-x pan-y` on everything, and the viewport's `user-scalable=no`.
   - Safari's gestures, a multi-touch move and a trackpad's pinch (a wheel with Ctrl) are refused outside an element marked `data-zoomable`.
   - Those elements zoom themselves: a take's waveform and graphs (`pinch.ts`), the atlas and a setup's graph.
   - The keyboard's Ctrl + and − are left to the person.
7. **A patch's genre on its page** ([format.md](../format.md)): `genre`, a number (a Circuit patch's byte 17), written beside `category` by a pack's import, a synth kept and a new or edited patch.
   - It is optional, so format 7 is kept.
   - It is shown as its number in the instruments' table, a patch page's facts and the Patches tool: Components' names for the genres have no source here yet (the file that names the categories names none).

## Consequences

- A head is about 75 px and the parts' row 32 px on a tablet held sideways, where they were about 280 px; the Circuit Tracks' face is whole under them with the context pane open.
- The tree lists Control, Edit and Manage each with its tools.
- The e2e runs address Edit tools at `edit/<id>`.
- A page head in the ui layer (#222's first item) was moved there by [135](135-a-pages-head-its-cards-and-actions-shared.md), with its cards, actions and facts.
- Pinch zoom is no accessibility setting here: a browser's own "force zoom" still wins, and the text size follows the browser's.
