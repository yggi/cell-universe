# 024 · Record: gain, trigger and release, previewed until armed, the take raw beside its recipe

**Date:** 2026-12-05 · **Status:** proposed (the owner, 2026-12-05: "ep-133-like recording samples with gain and trigger level"; on the issue: three settings, gain, trigger and release; the level after the gain and the trigger shown; the take's state previewed unless armed, recorded when armed; "don't be too detailed about the EP-133's exact behaviour"; 32-bit float the default, 24-bit optional, another rate an edit; the UI never blocks audio).

## Context

A sampler records the way the EP-133 does: the level is set by ear and eye, a take waits for a sound over a threshold, and it stops when the sound does.
The library had imports only ([decision 010](010-renditions.md)); a microphone or a line input had no way in.
A browser page's main thread stalls (a layout, a garbage collection, a tab in the background), and a recorder fed through it drops audio when it does.

## Decision

**Three settings, one machine** (`src/core/audio/take.ts`, pure, its tests in `take.test.ts`):

- **Gain**, ±24 dB, applied to what the meter shows and what the trigger hears; the file keeps the input as it came, the gain goes in the page's recipe (`gain:`), so a take can be made quieter or louder again without loss.
- **Trigger**, −60 to 0 dBFS, or off: a take starts on the first sample at or over it after the gain, with 50 ms of what came before; off, a take starts on arming.
- **Release**, 50 to 5000 ms, or off: a take ends that long after the last sample over the trigger; off, it ends on disarming or at its length (1 to 600 s, 30 by default).
- The machine runs whether armed or not: **unarmed it previews**, reporting the start and the end it would record and keeping nothing; **armed it records** the same take, sample for sample; it stays armed for the next take until disarmed, and a direct take ignores the trigger and the release ([decision 031](031-takes-are-saved-as-they-end.md)).
- The page counts its arms and disarms and the worker echoes the last it applied in each state, so a state sent before the worker saw an arm is not taken for its take's end (#20: it disarmed the page in 2 cold runs of 60 while the worker recorded).

**Audio never passes the page** (cell-ui's decision 004): an AudioWorklet batches the input into 512-frame blocks and posts them on a port of their own to a recorder worker (`src/web/recorder/`), which runs the machine and, armed, writes the take as a WAV into OPFS (`takes/`) through a synchronous handle: the header first, the samples as they come, flushed each second, the header rewritten at the end.

A refused microphone says which of three refusals it was, from Chromium's message and the permission's state, and where to allow it (`src/web/recorder/refused.ts`, #30): the system's (Android hasn't given the browser the microphone), the site's (blocked for the whole host, `yggi.github.io`, which every app served there and the installed app share, so a block made in one counts in all), or a question closed unanswered.
The page sends settings and gets the state at most 30 times a second; the meter and the scope pull from cell-ui's tap (decision 025).
A take a tab closed on is found in `takes/` the next time Record opens, its header mended from the file's size.

**The file is 32-bit float** by default and 24-bit on request (rounded, what clips counted); it is recorded at the input's rate, 44.1, 48 or 96 kHz, and another rate is an edit, not a setting.

**A take kept is a recording page** under `recordings/takes/`, tagged `recorded`, its source the input's name, saved as it ends and listed in the view ([decision 031](031-takes-are-saved-as-they-end.md)).

## Why not the others

- **The gain baked into the file**: a take recorded too hot or too quiet would be lost to it; the recipe keeps the choice open, as decision 019 keeps every edit.
- **MediaRecorder**: compressed, its start not sample-exact, and fed by the page.
- **A ScriptProcessorNode, or the worklet posting to the page**: the main thread in the path; a 2000 ms stall drops 2000 ms.
- **Preview as a separate mode**: the same machine in both is what makes the preview honest.
- **The EP-133's every detail** (its exact meter ballistics, its threshold's hysteresis): the owner asked for its way of working, not a copy.

## Consequences

- `node tools/record/e2e.mjs` records from Chromium's fake microphone with the main thread blocked 2000 ms in the take, and requires the take to follow the file at one lag in every 20 ms, its pre-roll and length as set, and previewing to write nothing; it runs by hand, not in verify (2026-12-05, headless Chromium: 3.350 s, pre-roll 50.0 ms, 148 windows at one lag, the weakest correlating 0.875).
- The fake microphone is driven by a timer, and on a loaded machine one of its 10 ms buffers can come late: a buffer of silence goes through its resampler first and the late one follows, nothing lost (1 cold run in 20, #20). The check names each such run of quiet inside the noise and holds every stretch between them to one lag; a dropped or repeated block still fails it.
- The fake microphone band-limits what it plays, so that the keep is sample-exact is shown by `take.test.ts` and `wav.test.ts`, not by the browser.
- A waterfall and a spectrograph of the input wait for cell-ui's #7.
- Record writes to the library only; nothing is written to a device (decision 004).
