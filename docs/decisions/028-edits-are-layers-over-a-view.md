# 028 · Edits are layers over a view

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "the situation is similar to pianoroll, putting an edit/interaction layer on top of the view-widget"; cell-ui holds all shared views and components).

## Context

The sample editor drew its own waveform in SVG, with its edges, fades and cuts on it; cell-ui v0.2.0 ships `Waveform`, `Spectrograph` and `Spectrum`, each with an `overlay` snippet given the plot's geometry, and `Waveform` and `Spectrograph` sharing one view in seconds.
The piano roll (yggi/cell-ui#11) has the same shape: a view that draws and an edit that drags.

## Decision

**A view draws, a layer edits, the app owns the values.**
The sample editor draws with cell-ui's `Waveform` and, under it, its `Spectrograph` or its `Scalogram` (v0.4.0; one view, zoomed and panned together), the `Spectrum` of what plays, or a `Harmonograph` of what plays, its forks tuned to the selection's pitch and a fifth above.
Its edit is cell-ui's edit layers in each view's `overlay` (cell-ui's decision 005, v0.3.0; at v0.3.1 a plot's labels keep clear of a handle at its edge and of each other, cell-ui#30, #31): `Region` for the selection, `Ramps` for the fades, `Markers` for the cuts, each a slider the keyboard steps; the values stay the editor's, in frames, given the layers in seconds.
They began here as `TrimLayer`, which took only the geometry, seconds and callbacks, so it moved to cell-ui as it was ([yggi/cell-ui#25](https://github.com/yggi/cell-ui/issues/25)); panning stays the widget's, and only the layers' handles stop it (`data-handle`).
Record shows the input's `Spectrum` and `Waterfall` under its scope, and each take's `Waveform` and `Spectrograph`.
`--cell-ui-*` tokens are mapped once, in `theme.css`; a view's look follows the theme (`theme.look`, `theme.tube`).
The app's components that know no library (the tree, notices, the dialogs' core, the palette's core, the tag editor's core) are lifted to cell-ui ([yggi/cell-ui#26](https://github.com/yggi/cell-ui/issues/26)), and this app moves to each at the tag that ships it.

## Why not the others

- **The editor's own SVG beside cell-ui's views**: two waveforms and two zooms, kept in step by hand.
- **The edit inside cell-ui's `Waveform`**: a view would learn an app's notion of a region, fades and cuts; a layer keeps the view knowing no app (cell-ui's rule).

## Consequences

- A tap on the waveform away from a handle pans; it no longer moves the nearer edge. The fields and Chop still place every value.
- Every handle is a slider: the arrows step it 1 % of the view, Shift 10 %, Delete removes a cut.
- `peaks()` in `src/core/audio/render.ts` is gone: cell-ui's `Waveform` reads its own columns.
