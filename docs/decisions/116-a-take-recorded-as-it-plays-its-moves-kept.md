# 116 · A take recorded as it plays, its moves kept and rendered again headless

**Date:** 2026-12-09 · **Status:** accepted, built ([#156](https://github.com/yggi/cell-universe/issues/156)'s second rung, epic [#160](https://github.com/yggi/cell-universe/issues/160); the owner, 2026-12-09: "do the rest of 156") · Builds on [088](088-a-recipes-channels-and-recording-in-the-background.md), [105](105-instruments-of-cells-with-knobs-and-pieces-performed-on-them.md), [114](114-a-performance-played-live-on-cells-shell.md) and [115](115-a-controllers-knob-learned-onto-a-performances.md)

## Context

Decision 114 played a performance live on cells' shell, its knobs turned as it plays; decision 105 rendered it headless with its knobs at rest.
The owner asked for a performance recorded into the library "headless or live", its sweeps with it.
#156 bounds a live take: equal to the headless render of the same moves within −60 dB, its length within a block.

## Decision

1. **A take is played live and recorded from the piece's first frame** (the Performer's record button): the capture worklet joined to the app's own output on its own context, so nothing is resampled or delayed, its blocks written by the background recorder's worker (decision 088) as a stereo 32-bit float WAV in OPFS (`src/web/recorder/output.ts`).
2. **It ends where Stop is pressed**: the worker writes up to that frame of the context and no further (`stop`'s `at`), so the take is as long as what played.
3. **Every move is kept by the frame it is heard from**: a knob turned in place by the frame the shell says it holds from, a piece loaded anew by the second it is heard from; the piece it began with beside them (`Take`, `src/core/cells/take.ts`).
4. **Kept as a recording page** in `recordings/performed/`, tagged `performed` and `live`, its source the score; its body says what was heard (the parts on this browser's synth, the parts played on a device and not in it), how many quanta played late, how long its turns waited to be heard, and every move as a line.
5. **Its moves render again headless** on the player cells' shell runs, with its window and its blocks, each move made where it was made live (`replayTake`, in cells' worker), as a recording of its own beside the take; its page says how far the two are apart: the loudest difference against the loudest sample, in dB (`differenceDb`).
6. **The take is in this visit's memory, not the page's frontmatter**: its piece and moves render again while the app is open; written as prose on its page they stay readable, and the library's format is unchanged.
7. **The shell's ring is 2048 frames** (`LIVE_RING`, cells' default 3072): a turn is heard within 46 ms at 44.1 kHz, 43 ms at 48 kHz, under #156's 50 ms; a quantum played late is counted on the take's page, so a machine too slow for it says so.
8. **A device's MIDI is laid on the moment the output is heard** while voices of cells play live: webmidi's `clockOffset` of the app's context against the page's clock, read again every 100 ms (`heardAt`, `src/app/audio.ts`).

## Consequences

- A take of cells' voices alone, with no quantum played late, is its moves rendered headless sample for sample: the unit test runs the shell's sequence block by block, and the seed's end-to-end run in headless Chromium (2026-12-09, `TAKE_SECONDS=60`) kept a 60.3 s take of Zelluläre Aktivität's four pitched voices, a controller sweeping the cutoff 25 times a second and a knob a load moves turned each second, with no quantum late, its length the frames that played to the frame, its turns heard within 49 ms, and its headless render the same to the sample.
- The 50 ms is from the turn to the frame leaving the worklet; the output's own latency (tens of ms, a Bluetooth headset's hundreds) comes on top, and Android is not measured (yggi/cells#1091).
- A part played on this browser's synth is in the take and not in its headless render, and the rendered page says so; a kit's recordings are in both (yggi/cells#1097): a 40 s take of Zelluläre Aktivität, its kit entering at 34.3 s, was its replay sample for sample.
- A device's parts are heard on the device, not in the take.
- A take's moves are not yet kept in a performance as sweeps: that is #159 (yggi/cells#1078, a take written).
