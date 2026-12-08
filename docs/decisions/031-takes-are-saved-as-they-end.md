# 031 · Takes are saved as they end: a take each trigger, a direct take, a monitor, the session's takes in the view

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06, #31: "the record view can hold multiple takes, one per trigger activation"; "second direct record button: ignore trigger and release, just record"; "monitoring toggle and volume"; "every take is immediately saved as a file (with timestamp as name), so a refresh with 'unsaved' takes does not lose a recording. 'save' on a take becomes rename/edit"; "transport control at the top, the sessions takes below, newest at the top").

## Context

Decision 024 recorded one take an arming and held it as a pending take until Save, so a reload, a crash or a forgotten Save between the take and the page lost it or left it in OPFS for recovery.
A phrase-by-phrase session (sing, stop, sing again) had to be re-armed after each phrase.
The owner wants Record as a working tool: the transport in reach, the takes of the session listed, each one played, chopped, renamed or dropped where it was made.

## Decision

**Armed stays armed** (`src/core/audio/take.ts`): the machine keeps a take each time the trigger fires and waits for the next after the release, until it is disarmed.
A take never starts in the block where another ended, and its attack is in the pre-roll all the same (the pre-roll ring is sized for its longest, 1000 ms, so the pre-roll can change while the input is open).
With the trigger off, arming is still one take, to its length or until disarmed.

**A direct take** (Record, `R`) ignores the trigger and the release: it starts at once, ends when stopped or at its length, and the machine is disarmed after it.

**Each take is a recording page the moment it ends** (`src/app/record.svelte.ts`): titled by its time to the second (`Take 2026-12-06 08.03.17`), a free name found if two end in one second, in `recordings/takes/`, tagged `recorded`, its gain in the recipe as before; its peaks kept beside it (decision 030) from the ones the worker made as it wrote, so its waveform is drawn without reading the file; its file in the recorder's OPFS `takes/` dropped once the page holds it.
Saves run one after another, so two takes close together are never written at once.
A take a closed tab left in `takes/` is saved the same way when Record next opens, marked recovered.

**The session's takes are a list in the view**, newest first, kept in `sessionStorage` by page name, so a reload keeps the list and the pages are the library's: Save becomes the title, which renames the page (decision 023's `retitle`); Drop deletes it with the toast's Undo; Play plays its file; Chop places cuts on its waveform and makes each slice an edit beside it (decision 019); Open goes to its page; Clear the list forgets the list and leaves the pages.
Only the newest take, or the one playing, draws its waveform whole; the rest show a small outline in their head, so a session of takes stays a list one can read.

**The take under way is drawn as it comes**: the worker posts the new peaks with each state, at most 30 times a second, and the view draws them in a window that grows by 10 s.

**A monitor** sends the input to the speakers through a gain at the chosen volume, ramped so switching it makes no click; it is off by default, since a microphone near a speaker feeds back.

**The view's order is the work's**: the transport (the input, Arm, Record, the monitor, the state in words), the deck (the meter with gain and trigger on it, the three main sliders, the length and pre-roll folded, the input's scope, spectrum and waterfall), then the takes.
The meter (cell-ui's `LevelMeter`, v0.5.0) says armed or preview, the state, the release counting down and a latched clip, the input's own or the gain's.
A refused microphone shows why and the steps for the system and browser it was refused in (#30).

## Why not the others

- **A pending take until Save**: the take lives only in the page until a button is pressed; a reload loses the list, and the file waits for recovery.
- **One page for a session, takes as its slices**: a take is a recording like any other, found, tagged and dragged into a bundle by itself; slices are what Chop makes.
- **The list in the library** (a crate per session): the session's list is a view's memory, not a thing to keep; a crate is one Select away when wanted.
- **The monitor through the worklet**: the graph already has the input; a gain node to the destination is the shortest path and costs the worker nothing.

## Consequences

- `node tools/record/e2e.mjs` checks that the recorder stays armed after a take, that the take is a page with no file left in `takes/`, that the take under way is drawn, a direct take and a rename, then opens the first take in the sample editor (2026-12-06, headless Chromium: 3.350 s, pre-roll 50.0 ms, 148 windows at one lag, the weakest correlating 0.867).
- A take dropped by mistake is back with Undo; a take never lands only in memory.
- The monitor's latency is the browser's output latency; it is for listening, not for playing along tightly.
- Record writes to the library only; nothing is written to a device (decision 004).
