# 033 · Tags suggested from a recording's features, each with its reason, taken by the person

**Date:** 2026-12-06 · **Status:** proposed (the roadmap's Phase 0: "Samples still: … tags suggested from features"; the owner, 2026-12-06: "go ahead with the roadmap. take big steps again").

## Context

A library of hundreds of samples is found by its tags, and a person tags few of them by hand.
What a recording sounds like can be measured: how loud, how it starts and falls, where its energy sits, whether it has a pitch.
A measure is a fact; what it means (a kick, a hat) is a guess, and a tag put on by a guess the person didn't see is a wrong tag kept.

## Decision

**Features, measured** (`src/core/audio/features.ts`, pure, its tests on synthetic sounds whose answers are known): over the mono mix of a file's first 60 s, its length; its peak and the RMS of its sounding part (frames within 40 dB of the loudest); its envelope on 10 ms frames (ms to the loudest, dB fallen in the 500 ms after it, the last 50 ms against it, the share held within 10 dB); its spectrum over up to 32 windows of 4096 (the centroid, the flatness from 40 Hz to 16 kHz, the share under 150 Hz); its pitch where at least half of up to 32 windows find one at a clarity of 0.85 (cell-ui's McLeod estimator, as decision 028's harmonograph); runs of three or more samples at full scale.

**Tags, suggested from them** in a fixed vocabulary, each with the measure behind it: `clipped`, `quiet` (peak under −20 dBFS); `one-shot` (under 2 s, ending 30 dB under its loudest), `long` (over 10 s); `percussive` (loudest within 30 ms, falling 20 dB in 500 ms) or `sustained` (half its sounding part within 10 dB of its loudest); `pitched` and `note/<name>` (a sharp spelled `s`, `note/cs4`, since a tag keeps letters and digits), `tonal` (flatness under 0.05), `noisy` (no pitch, flatness 0.25 or more); `low` (half its energy under 150 Hz) or `bright` (centred at 4 kHz or more); and for a short percussive sound, `drum` and a guess: `kick` (low), `hat` (centred at 7 kHz or more, noisy) or `snare` (centred at 700 Hz or more, noisy).
A guess says it is one.

**The person takes them.** A recording's context shows its fresh suggestions under its tags, each a chip that adds it, its reason on hover and under Measured, which also lists the numbers; Add all takes the measures and leaves the guesses.
The recordings view's ✦ Suggest tags measures the ticked recordings, or every one the filter shows, one after another, and lists each with its suggestions, the measures ticked and the guesses not; Add takes every ticked tag at once, with one Undo.

**Measured off the page**, in a worker (`src/web/features.worker.ts`), kept for the session by the file's hash, so the page never waits on a measure and nothing is measured twice; nothing is written but the tags taken, so the library's format is unchanged.

## Why not the others

- **Tags put on at import**: a guess written without being seen; the person would have to find and take off the wrong ones.
- **Learned embeddings** (the roadmap's similarity graph): a later phase; these measures are explainable now, and stay useful as its labels.
- **Features kept in the page's frontmatter**: a change to the format for a cache; they are measured again in well under a second a file.
- **A finer drum vocabulary** (tom, clap, rim): the measures here don't tell them apart reliably; a guess the measures can't back is not offered.

## Consequences

- `node tools/features/e2e.mjs` imports a kick, a held A3 and a hat, runs the batch pass, takes the guesses by hand and adds the rest, and checks each page's tags and the A3's measured pitch, with no long task over 50 ms while measuring (2026-12-06, headless Chromium: 0 long tasks, 18 tags added, 220.0 Hz).
- The thresholds are tuned on synthetic sounds, not on a library of real ones; a real library will move them, and each move is a change to this decision's numbers.
- A tuned kick has a pitch, so it is suggested `pitched` and a note too, which is true.
