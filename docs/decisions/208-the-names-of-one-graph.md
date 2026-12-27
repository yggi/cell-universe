# 208 · The names of one graph

**Date:** 2026-12-27 · **Status:** proposed (from the table of names in [the proposal](https://claude.ai/artifact/AqadjPSbbLtxsXKNAht9uj) of [207](207-one-graph.md), the owner's go-ahead for its first steps of 2026-12-24; each word is the owner's to change on the pull request) · Builds on [137](137-names-settled-renamed-where-they-mislead-kept-where-context-tells.md), [156](156-a-tier-is-its-first-sub-page-a-setups-devices-routes-and-settings.md), [181](181-use-in-two-views-remote-and-setup.md) and [207](207-one-graph.md)

## Context

One graph lies under setups, a device's inside and plays, and each still had words of its own for it.
**Stage** was both the whole view and one processor in a chain; a **feature** was a node of the graph in `src/core/graph/` and what a firmware release brings.
The same two views were called Flow, Graph, Table and Rack, page by page, and **Setup** was a device's outside, a device's voices and a setup's page.

## Decision

1. **A stage is the whole of it alone.** A step of a chain is a **feature**: a processor, a group, an engine's or a device in a chain (`FeatureValues`, `engineOfFeature`, `GraphFeature`, `CROSSOVER_FEATURE`).
2. **What a firmware release brings is a layer**, as the code beside it already said (`firmwareLayers`, `driver.firmware.layers`), and a device's row counts its capabilities.
   A recording's features (its centroid, its flatness) keep the word: they never stand beside a stage's, and the agent's `recording_features` would break its clients.
3. **Net and Grid** are the two views everywhere: a device's stage, a play (its Graph and its Table) and a setup's Overview (its Flow and its Table).
   A folder's Table stays one: it lists pages.
4. **A device's page shows its Setup or its Stage**, its outside and its inside (its Setup or its Flow).
5. **A device's Use shows its Remote or its Voices** (its Setup), and so does this computer's; so Setup means one thing.
6. **A setup's routes are its Cables** on screen, its tier with them, and what a check probes between devices its audio paths; on a stage what joins two rows is a wire.
7. **A MIDI port is said in full** where a list or a filter names it; port alone is the graph's.

| Was                       | Is              | Where                               |
| ------------------------- | --------------- | ----------------------------------- |
| Flow (a device's)         | Stage           | a device's Overview                 |
| Setup (its voices)        | Voices          | a device's Use, this computer's Use |
| Graph, Table (a play's)   | Net, Grid       | a play's stage                      |
| Flow, Table (a setup's)   | Net, Grid       | a setup's Overview                  |
| Routes, a route           | Cables, a cable | a setup's tiers, a device's jacks   |
| a stage (of a chain)      | a feature       | the code, the format's page         |
| a feature (of a firmware) | a layer         | the code, a device's row            |

![A device's page: Setup or Stage, its stage as Net or Grid](208/a-devices-stage.png)

![A setup's Cables](208/a-setups-cables.png)

![A setup's Overview as its Grid](208/a-setups-grid.png)

The app on fakes of the devices, 2026-12-27.

## Kept

- **What is written in a page**: `routes`, `stage`, `its stage`, a kept voice's `stages`. A key is the format's, and the format changes with step 5 of cell-universe#475, where a route becomes a cable with its plugs.
  The code's `Route` goes with its key, and so do the agent's setup tools, which name both.
- **Old addresses**: `~routes`, `~routes/patch`, `~routes/clock` and `~control/remote/setup` lead where they led, and the view this browser kept is read under its old name.
- **`DeviceStage`**, what a driver declares, till the drivers declare graphs; that is the next pull request of this step.
- **Strip, send and bus** as a mixer's fields, **part** for a device's MIDI channel, **group**, and the names of what is set (knobs, chosen, values): they are fields of the stage's own model, which plays leave with step 4.

## Alternatives

- **Step** for a feature of a chain: a sequencer's step is in the same places.
- **Table kept for a setup's devices**, since it is one: the same switch would then have two names for its second view.
- **Everything at once, the pages' keys too**: a version of the format for words alone, and another for what step 5 changes.
