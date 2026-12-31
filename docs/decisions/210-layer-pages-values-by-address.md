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

2. **An address is a link, a dot and a place in that page**: on a device its parameter by its driver's id, on a play a voice by its part, `parts.bass.knobs.cutoff`, or a key of its own, `tempo`.
   A part goes by its name, not its place in a list, so a play whose voices were reordered keeps its values where they were meant (`src/core/perform/play-place.ts`).
   A place's own dots are its own: `synth1.macro1.position` is one parameter.
3. **The address is the key**, so a value is set once in a page and takes one line, and a page that moves takes its addresses with it.
   It is quoted, which the subset of YAML now reads for an address (and since [211](211-a-draft-is-a-page.md) for a key that starts with `#`).
4. **A device preset is a layer over its device**, tagged as before, its driver's id among its tags so that it says what it is for when its device is gone.
   It is sent to another device of the same driver too; a layer that isn't tagged a preset sets only the devices it names.
5. **A setup is a set of layers**: `layers`, bottom first, takes the place of `base` and `stage`: another setup with all it says, a layer page's values, a play to arm; the later wins, and the setup's own `set` wins over all.
   A page under it twice stands where it is lowest.
   `was`, beside `set`, keeps what each value was when it was kept: without it a page that moved under its layer couldn't be told from one that didn't ([201](201-open-changes-kept-on-a-page-or-as-a-layer.md), point 7).
   What is set on a device goes out after the setup's `loads`, as the last word.
6. **An audition is a layer below its page**, `instruments/saw-bass/audition`, which its page opens by itself: `over`, `with`, `along` and `level` as the key `audition:` had them, its knobs values in `set` at the instrument's addresses.
   Its level stays a key of its own: it is the part's in the mix, not a parameter of the instrument, which may have a knob of that name.
   It belongs to the page above it: shown under it, in no list of its own, and moved, copied and deleted with it.
   One left saying nothing is deleted.
7. **A play becomes a layer and keeps its `parts` and `mix`** as they are written now (the owner's choice); the values other pages set on it are at addresses.
   What makes a layer a play is its `parts`, written even where there are none; the app goes on calling it a play, and a query finds it among `plays`.
   A play with a `set` of its own sets those values while a setup arms it.
8. **Opening a layer sends nothing**: Send, or a setup's Load, does.
9. **Version 16 is one upgrade**, though it was built in four parts, a library written as version 15 until the last was in: `presetsAsLayers`, `setupsAsLayers`, `playsAsLayers` (`src/core/format/layer.ts`) and `auditionsAsPages` (`audition.ts` beside it), each over what the one before wrote.
   A library that isn't upgraded is read as it is and written as its version writes it: `session.layered` says which.
   The seed alone is written as version 16 whichever library it is added to, since this reader takes a layer in both.

## Alternatives

- **What each value was, left out**: a line a value and no more, and the note that a page has moved since, which the owner asked for, gone.
- **`set` as a list of maps** (`page`, `at`, `value`), as `changes` is: no quoted key, three lines a value and nothing against setting one twice.
- **A page as the key and its values under it**: shorter where a layer sets one page, but the address said on screen and in an open change would not be the one written.
- **`parts` and `mix` as addresses too**: every play rewritten line by line, for pages read less easily; the owner chose to keep them.
- **One upgrade a part**: four presses of Upgrade in place of one.

## Consequences

- A setup's page lays any layer, play or other setup over the one it stands on, and takes it away again; the order is the order they were laid in.
- The subset of YAML is no longer cells' alone: a cells page never holds an address as a key, so cells reads what it did.
- A preset whose device can't be told (no `source`, and none or several devices of its driver) stays a `processor` page, and is read as before.
- A preset that became a layer is listed under Layers in the tree, not in the Processors table, which is of items.
