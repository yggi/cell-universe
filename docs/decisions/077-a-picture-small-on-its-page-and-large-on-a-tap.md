# 077 · A picture is small on its page and large on a tap

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "audio widgets and editors: smaller on the page for better overview; expand to a large modal on tap with detailed view- and edit controls. side-issue: bigger patterns on the Harmonograph, they are visible but tiny at reasonable levels. gain/compression/resonance, whatever is cleanest") · Amends [028](028-edits-are-layers-over-a-view.md)'s editor on the page and [025](025-cell-ui-draws-the-audio-views.md)'s roll

## Context

A recording's page opened with the whole sample editor in its centre: a 200 px waveform, a 160 px picture under it, the tools, the fields, the effect and the commit, so the page's facts, notes and relations were a long scroll away.
A score's page did the same with a 220 px roll above its performer.
The harmonograph drew at its unit size, so a sound at a reasonable level made a figure a fifth of its frame, and its size, levelling and resonance, which cell-ui's `Harmonograph` takes, had no control.

## Decision

1. **A picture is small on its page and large in a sheet** (`src/ui/Expand.svelte`): the small one is one button, its pictures seen and not touched, a tap opening a modal sheet near the whole screen (all of it on a phone), put away by Escape, the backdrop or its close button.
2. **The sample editor on the page is its waveform at 88 px, the take's spectrogram or scalogram as a 44 px strip under it when that is the chosen picture, Play and Stop, the selection's length and what the edit does in a few words**; the sheet holds the whole editor as it was, its pictures taller with the screen.
3. **A score's roll on the page is 96 px without its keys**; the sheet holds it at the sheet's height, its keys played and its view zoomed.
4. **What is small is not drawn while the sheet is open**, so a live picture runs once and each control is in one place.
5. **The sheet is put away by New and Overwrite**, so their toast and its Undo are seen on the page, and by another page.
6. **The harmonograph is levelled with cell-ui's soft knee by default, at twice its size**, and its sheet has Size (×0.5 to ×4, by octaves), Resonance (cell-ui's `qOf`, Q 15 to 825) and Level, kept for the session.
7. **A selection's pitch is what half its windows agree on within 50 cents, at a clarity of 0.5** (`src/app/selection-pitch.ts`), no longer a clarity of 0.8: in broadband noise a tone's clarity falls to its share of the power (0.77 at 5 dB above the noise), so a tone in hiss tuned no forks, while noise alone, white or low-passed at 200 Hz, stays under 0.45 and wanders by octaves between windows.

## Why

- **Overview first**: a page says what a thing is and how it relates; the editing is one tap away, and gets the whole screen when it comes.
- **One component**: the same small-and-large holds for every picture a page shows, and knows no app, so it waits in `src/ui/` for cell-ui (decision 061).
- **Levelling over gain alone**: the soft knee frames a quiet sound and a loud one alike without flattening how hard it was played; size and resonance are there for the rest.

## Why not the others

- **A collapsible section**: folded, it shows nothing of the sound; unfolded, the page is as long as before.
- **The editor on its own route**: a page and its edit are one thing, and the sheet keeps the person where they were.
- **A higher gain alone**: a loud sound leaves the frame and a quiet one is still small.

## Consequences

- `src/app/selection-pitch.test.ts` finds a 220 Hz tone in noise 5 dB and 2 dB below it within 5 cents, and none in noise low-passed at 200 Hz or in pink-ish noise.
- `node tools/editor/e2e.mjs` opens the sheet from the small editor, finds the harmonograph's size and its levelling on, its forks tuned to the take's 220 Hz through its noise, sees New put the sheet away, and tells the overwrite's question from the sheet; `tools/page/e2e.mjs` times the small waveform's first draw and opens the sheet for the analysis; `tools/record/e2e.mjs` opens the sheet before it edits.
- Record's live pictures and the audio tab's are not changed: Record is a view of its own and the tab is already small.
