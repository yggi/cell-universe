# 076 · The side pane is four tabs of the bar's icons

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "a frontend ui / ux round on the right sidebar: we join it up with the header icons. it gets a tab for each of them: context, audio (device audio and connected audio in/out settings, visualizer), midi (devices and midilog, midi-clock, midi-transport etc), log (notifications, task progress, errors, performance report, ...)") · amended 2026-12-07 (the owner: "build info (version, timestamp, ...) in the log sidebar. rename log sidebar to system-sidebar. it should also be an entrypoint for settings") · Amends [017](017-three-panes-and-a-dark-instrument.md)'s context pane, [023](023-the-library-is-worked-in-place.md)'s bell and [067](067-one-playback.md)'s speaker

## Context

The bar had grown four things that each opened their own popover or went elsewhere: an info button for the context (only on a narrow screen), a MIDI chip linking to the devices, a speaker with the output and a picture, and a bell with the notices and the changes.
The right pane showed the context alone, and only where a provider had something to say, so it came and went with the page.
What the app was doing (its tasks, a pull, the agent's link), what went wrong, and how long things took had no place beyond the bar's one line and its toasts; a MIDI clock a device sends had none.

## Decision

1. **The right pane has four tabs, and the bar's icons are them** (`src/app/sidebar.svelte.ts`, `src/app/side/`):
   - **context** (info): the providers' sections for where the person is, as decision 034 has them;
   - **audio** (speaker, lit while something plays): what plays and where it is heard, with its readhead and Stop; the output chosen (decision 046); the audio interfaces plugged in, each with its device's page or an Add; and the picture of what is heard (decision 067), listened to only while the tab shows;
   - **MIDI** (the DIN socket, its light and how many are online, amber while the log records): the connection; the devices on MIDI with their pages or an Add; each input's **clock followed, with its Start, Stop and place**, its tempo, whether it runs and where it is in bars, beats and sixteenths (`src/core/midi/clock.ts`); the MIDI log's last messages, listened to, paused and recorded from here, the whole log a link away;
   - **system** (Settings' sliders, how many notices came since it was read; the log until the owner renamed it): the way to Settings, each of its groups a link and the theme a switch; what is running (the tasks, a device read or pulled with its Stop, a render, the agent's link and its calls); the problems, dismissed from here; the notices; the library's changes with their Undo (decision 062); and a performance report: the long tasks the browser saw, the library's pages, storage and memory where the browser says, and how long each of the last tasks took (`src/app/perf.svelte.ts`); and the build: its version, its commit and branch and whether it had changes, when it was committed and built, the format, seed and rendition it writes and the siblings' tags it was built with, copied in one line for a bug report (`src/app/build.ts`, written by `vite.config.ts`).
2. **An icon opens its tab, or closes the pane when its tab already shows**; the tab and whether the pane is open are kept in this browser, the pane open by default.
3. **A screen without room for the pane (below 900 px, as the tree; it was 1360 px until the person found the drawer blocking the view at a hardware round, cell-universe#60) opens it as a drawer**, which carries the four tabs with their names, since it covers the bar.
4. **The popovers go**: the speaker's, the bell's (`NoticeBell` gives way to `NoticeList` in `src/ui/`) and the MIDI chip's link; the theme switch goes from the bar too (the owner, 2026-12-07), light or dark switched in Settings and the palette.
5. **Everything in the MIDI tab only listens**: the clock is read from what devices send; nothing sends a clock, a Start or a Stop.

## Why

- **The build where the app's own state is**: which commit a tab runs answers half of any bug report, and Pages serves the last push; one tab holding what the app is and does is where Settings is looked for too.
- **One place per concern**: what you hear, what goes over MIDI and what the app did each had a corner of the bar and a popover that closed as soon as the view was touched; as tabs they stay beside the work.
- **The icons are the tabs**: nothing new to learn in the bar, and the pane's state is said where it is chosen.
- **Kept open**: a pane that came and went with a page's context moved the view under the person's hand.
- **Clock followed, not sent**: sending a clock, a Start or a Stop is new traffic on the wire, a decision of its own (the follow-up below).

## Why not the others

- **A tab strip in the pane beside the bar's icons on a wide screen**: two sets of the same buttons a few pixels apart.
- **The popovers kept and the pane left alone**: the picture of what is heard and the system's lists need more room than a popover, and a popover can't stay open while the person plays a device.

## Consequences

- `src/core/midi/clock.test.ts` holds a tempo read from 24 clocks a quarter, a late clock not swinging it, a clock gone forgotten, Start, Stop, Continue and Song Position followed, and a position said in bars.
- `node tools/seed/e2e.mjs` opens the audio tab from the bar while the band plays, chooses its picture and sees what plays; `node tools/mcp/e2e.mjs` finds the agent's changes in the system tab.
- Sending a MIDI clock from the app, with Start and Stop (a tempo for the devices to follow), is a follow-up needing its own decision, with its impact under decision 073.
