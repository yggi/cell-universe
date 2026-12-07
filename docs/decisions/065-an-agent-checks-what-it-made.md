# 065 · An agent checks what it made

**Date:** 2026-12-07 · **Status:** accepted (decision 057's next step, the owner's "check what else is left or should be added to round it out", 2026-12-07).

## Context

Decision 057 left one step: an agent that records a sweep can't tell whether the sweep did anything.
The app already measures a recording (decision 033): its level, envelope, spectral centroid, flatness, low share and pitch, in a worker, kept by its file's hash.
The owner's example is a sweep of the EP-133's knob X with its filter chosen: a low-pass cutoff moving, so its takes' centroids moving in step.
Beside it, an agent could add a route to a saved setup (decision 064) but not save one, take one off or use a jack in another mode, so a setup it diagnosed needed the person's hands for the rest.

## Decision

1. **`recording_features`** (`src/app/contrib/agent-features.ts`) measures recordings as the suggested tags do, at most 64 a call, by page or a crate's members in its order: each one's features and the tags they suggest.
2. **One measure followed across them** (`trendOf` in `src/core/agent/trend.ts`, pure): Spearman's ρ against the takes' order or the values set for each; rising or falling at |ρ| ≥ 0.8, flat where its spread is under 2% of its mean, else mixed.
3. **A setup's page changed as the person changes it**: `setup_save` saves the current one, `setup_remove_route` takes a route off by its wire's key, `setup_set_mode` uses a jack in a mode its driver declares; each the agent's change, by the same rule the Setups view's buttons use (`setups.saved`, `routeRemoved`, `modeChanged`).
4. Decision 064 is accepted with the owner's merge of #75, learned controls sent with it.

## Why

- **Ranks, not sizes**: a knob's steps and a filter's response aren't linear, but a cutoff closing moves the centroid one way; ρ asks only that.
- **Against what was set**: a sweep's takes may come in any order, and the values the agent set are what the sound should follow.
- **One rule for the person's buttons and the agent's tools**: what a change writes is the same text either way, so its Undo and the page read the same.

## Why not the others

- **A verdict on the sweep itself** ("the filter works"): what a centroid moving means is the agent's to say, with the guide's word for what knob X does.
- **Features of a device's live output** without a take: a take is a page, measured and kept; a stream measured once is gone.

## Consequences

- `src/core/agent/trend.test.ts`: rising, falling, flat and mixed by rank, against values set, and what it can't say.
- `node tools/mcp/devices-e2e.mjs` (2026-12-07: passes): three takes of Chromium's fake sine in a crate, their centroid measured flat; a page that isn't a recording refused.
- `node tools/mcp/setups-e2e.mjs` (2026-12-07: passes): the setup saved by the agent, its MIDI Thru used as a duplicate, a mode not declared refused, a route taken off and each undone.
- That knob X is the filter's cutoff when the filter is chosen is still the owner's word on hardware, not read in TE's guide (cell-universe#60).
