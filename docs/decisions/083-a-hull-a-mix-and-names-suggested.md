# 083 · A recording's hull, a multitrack's mix, and names suggested

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "build out the naming to a general-purpose name (and tag) suggestion engine, check for other places to use it. check if we can use the chromatic hue in the waveform viewer. note pitches cast a shade in their hue, noise mixes to grey/white naturally. also, a system of markers for peaks, clipping etc. also, a generalized fade/hull-curve system. add points to control the gain. also, have a look how it works for stereo and multi-track, think about creating a stereo mix from a multi-track recording, as a mutable recipe and rendered into a bounce (project/multi-track format of the L6max as starting point)"; format version 6 and a mix page chosen by the owner when asked) · Amends [075](075-an-effect-in-a-recipe-and-a-file-overwritten.md)'s recipe, [082](082-the-editor-held-in-view-its-cuts-named-by-sound.md)'s names and [033](033-tags-suggested-from-features.md)'s suggestions

## Context

A recipe's fades were straight lines and its gain one number; a sound swelling, ducking or fading by a curve needed a bounce from another tool.
A slice's name came from its sound (decision 082), but nothing else was named so: a take is its time, an import its file's name, and a file's words (`BD_808 120bpm`) said nothing to its tags.
The waveform was one colour, the spectrogram alone told a note from noise, and a clipped or silent stretch was found by eye.
Every rendition and bounce is mono (`applyRecipe` sums the channels), and a recorder's multitrack project (the Zoom LiveTrak L6max's) came in as unrelated files.

## Decision

1. **Format version 6** adds to a recipe `fadeInCurve` and `fadeOutCurve` (`linear`, `power`, `exp`, `log`, `s`, `hold`) and `envelope`, a list of points (`at` a frame of the recording, `db`, `curve` from the point before); and to a bundle `mix` (the master's `gain`, each track's `gain`, `pan`, `mute`, `solo`). Before version 6 each is a problem saying to upgrade; the migration writes the library's page only. `RENDITION` is 2, since a rendition's steps changed.
2. **The hull is drawn and edited on the waveform** (`src/app/editor/ShapeLayer.svelte`): each fade along its curve, the envelope a line through its points; with Gain (G) on, a tap places a point at its time and the envelope's level, a point is dragged, double-clicked or deleted off, the arrows move it; the Edit tab sets the fade curves and the chosen point's level and curve, and the Changes tab lists them.
3. **Markers** (`src/core/audio/markers.ts`, `src/app/editor/MarkLayer.svelte`): the peak, clipped runs, silences (50 dB under the peak for 200 ms), the starts of sounds and an offset from zero, chosen in the Marks menu (peak and clipping by default), found five seconds at a time so no task holds the page (`MarkerJob`); a span or a peak tapped is zoomed to, a start tapped is cut at.
4. **Pitches cast their shade** (`src/core/audio/hue.ts`, `src/app/editor/HueLayer.svelte`): each 3 px column of the waveform filled in its pitch's hue by the hub's pitch-colour contract (through cell-ui's `pitchHue`), saturated as far as the pitch is clear (McLeod's clarity from 0.6 to 0.95) and the column loud (40 dB under the view's loudest is none), blended by colour so the waveform keeps its brightness and noise goes grey; measured a few columns at a time, 8 ms a turn, after the view rests 120 ms. On when the pictures colour by pitch, and in the Marks menu.
5. **One engine names and tags** (`src/core/library/naming.ts`): a sound's word (`kick`, `snare`, `hat`, `bass a2`, `pad c3`, `pluck a4`, a note, `hit`, `noise`) from its features; titles from what a page is part of, its place, its sound and its file's name cleaned, unique among the library's; tags from its features (decision 033) and from its name's words a vocabulary knows (`bd`, `hh`, `vox`, `fx`, `120bpm` as `bpm/120`). Used by a chop's slices, a recording's suggestions (titles to take with an Undo beside its tags), the batch pass and the editor's title.
6. **A multitrack is a bundle** of layout `multitrack` (`src/core/library/multitrack.ts`): its `tracks` a recording each in channel order, its `master` the device's own mix, its `mix` the person's. Import reads a project folder or its WAVs; a LiveTrak's names are read as Zoom's manuals give them (below), others are tracks in the order of their names; a file already in the library is linked, not copied.
7. **The mix is rendered in stereo** (`src/core/audio/mix.ts`): each track through its own recipe, channels kept (`applyRecipeChannels`), resampled to the first track's rate; a mono track panned by equal power, a stereo one balanced; solo and mute as a desk has them; the master's gain last. The bundle's page shows a mixer (`src/app/MixerView.svelte`): the mix heard as it stands, kept with an Undo, and bounced into a 32-bit float stereo recording beside it, its `source` the bundle, the mix kept first.

What the L6max writes, read from Zoom's L6max Operation Manual (E_L6max.pdf, pp. 87, 97–99; not run on hardware): a project folder `RECORDER/yymmdd_hhmmss/` holding `TRACK01_01.wav` to `TRACK04_01.wav` (mono), `TRACK05_ST_01.wav` to `TRACK08_ST_01.wav` (stereo) and `MASTER_01.wav`, all 48 kHz 32-bit float, the last number the take, a file over 2 GB split with a further `_01` to `_99`, beside `L6maxPRJDATA.l6maxprj`. The L6 (E_L6.pdf, pp. 74–76; read) writes `TRACK01.WAV`, `TRACK02.WAV`, `TRACK03_ST.WAV` to `TRACK06_ST.WAV` (or `_L` and `_R` when set to mono) and `MASTER.WAV`.

## Why

- **The hull is the recipe's, not the file's**: a curve and a gain point are edits a person changes again, so they belong where the trim and the fades are, kept and undone the same way.
- **A mix is a recipe of recipes**: mutable on its page, rendered when heard or bounced, as a recording's edits are.
- **One engine** so a take, an import, a slice and a track are named by the same rules, and a rule improved improves every place.
- **Colour by the hub's contract**: a note's hue here is the same as on the spectrogram, the roll and the other projects' pictures.
- **Marks are suggestions**: nothing is cut, trimmed or normalised by finding them.

## Why not the others

- **The mixer settings from `L6maxPRJDATA.l6maxprj`**: Zoom does not document it; reading it would be a guess (decision 004's spirit for files).
- **A `multitrack` kind**: a bundle already holds pages in slots and is moved, crated and deleted as one; a layout says the rest.
- **The envelope in output time**: a point stays on the sound it was placed on when the trim moves.
- **Effects per track in the mix**: cells renders mono today; a track's own page carries its effect, and the mix sums what each renders without it until cells takes two channels.
- **Hue over the whole picture by blend alone**: it would tint the background in the light theme; the shade is drawn only where the waveform is.

## Consequences

- `src/core/format/library.test.ts`, `src/core/audio/render.test.ts`, `mix.test.ts`, `markers.test.ts`, `src/core/library/naming.test.ts` and `recipe-changes.test.ts` hold the keys, the curves, the mix, the markers, the shade and the names.
- `node tools/multitrack/e2e.mjs` imports an L6max-named folder, checks its bundle, keeps and undoes a mix, and bounces it in stereo.
- Every other rendition and bounce is still mono; a stereo recording's own edit sums it, as before.
- A track's effect in a mix waits on cells' stereo.
