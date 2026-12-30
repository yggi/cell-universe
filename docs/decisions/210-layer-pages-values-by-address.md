# 210 · Layer pages, values by address: format 16

**Date:** 2026-12-30 · **Status:** proposed (that a play keeps its `parts` and `mix` chosen by the owner, 2026-12-30) · Builds on [145](145-a-devices-knobs-kept-as-a-preset-and-no-page-takes-anothers-place.md), [201](201-open-changes-kept-on-a-page-or-as-a-layer.md), [207](207-one-graph.md) and [209](209-cables-with-plugs-format-15.md)

## Context

A value laid over a page is written five ways: a device preset's `parameters`, an instrument's `audition`, a setup's `changes`, the setup under it (`base`) and the plays it arms (`stage`).
Each names what it sets in words of its own, so none can be put over another, and nothing says in one place what is set and by whom.
One graph has layers over it ([207](207-one-graph.md)); the pages have no word for one.

## Decision

1. **A page of `kind: layer` sets values on other pages**: `set`, a map, each key the value's address.

   ```yaml
   set:
     '[[devices/l6max]].level-1': 96
     '[[devices/l6max]].aux-1-1': 32
   ```

2. **An address is a link, a dot and a place in that page**: on a device its parameter by its driver's id, on a play the path in what it writes.
   A place's own dots are its own: `synth1.macro1.position` is one parameter.
3. **The address is the key**, so a value is set once in a page and takes one line, and a page that moves takes its addresses with it.
   It is quoted, which the subset of YAML now reads for an address and for nothing else.
4. **A device preset is a layer over its device**, tagged as before, its driver's id among its tags so that it says what it is for when its device is gone.
   It is sent to another device of the same driver too; a layer that isn't tagged a preset sets only the devices it names.
5. **A play becomes a layer and keeps its `parts` and `mix`** as they are written now (the owner's choice); the values other pages set on it are at addresses.
6. **Opening a layer sends nothing**: Send, or a setup's Load, does.
7. **Version 16 comes in four parts, and a library is written as version 15 until the last is in**: the page and device presets; a setup's `layers` and `set`, for `base`, `stage` and `changes`; auditions as pages of their own; plays, and the upgrade.
   This reader takes a layer in a library of version 15 already, and `presetsAsLayers` (`src/core/format/layer.ts`) is the upgrade's part for presets, which nothing calls yet.

## Alternatives

- **`set` as a list of maps** (`page`, `at`, `value`), as `changes` is: no quoted key, three lines a value and nothing against setting one twice.
- **A page as the key and its values under it**: shorter where a layer sets one page, but the address said on screen and in an open change would not be the one written.
- **`parts` and `mix` as addresses too**: every play rewritten line by line, for pages read less easily; the owner chose to keep them.
- **One upgrade a part**: four presses of Upgrade in place of one.

## Consequences

- The subset of YAML is no longer cells' alone: a cells page never holds an address as a key, so cells reads what it did.
- A preset whose device can't be told (no `source`, and none or several devices of its driver) stays a `processor` page, and is read as before.
- A preset that became a layer is listed under Layers in the tree, not in the Processors table, which is of items.
