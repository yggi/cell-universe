# 074 · A device's state is its parameters, each with where its value came from

**Date:** 2026-12-07 · **Status:** proposed · Follows [cell-universe#62](https://github.com/yggi/cell-universe/issues/62) (its steps 1 and the pure half of 3); builds on [053](053-jacks-bundles-and-modes.md), [055](055-jack-modes-and-a-mixer-followed.md), [056](056-a-mixer-set-presets-and-scenes.md) and [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md)

## Context

Each of these was added for one need:

- a setup's jack `modes` (the person's word);
- presets and patches (pages);
- a device's own scenes and slots;
- snapshots (a read);
- the L6max's followed mixer (heard, this visit);
- device settings, with no home at all.

They are one thing seen from different sides: a device's parameters, each with a value or none, and where that value came from (#62).
The L6max's `MixerState`, `overwrites` and `sent` already do this for one device, keyed by its own control ids.

## Decision

1. **A driver declares its parameters** (`Driver.parameters`, `DeviceParameter` in `src/core/devices/state.ts`).
   - Each has an id, a name and a domain: a range, a switch (on from a value) or choices.
   - Each has an address:
     - a CC on a part's channel;
     - a program change on a part;
     - a menu, set only on the device or in its maker's tool, so never sent or heard from here.
   - Each has an **aspect**: `sound`, `flow` (where a signal goes) or `reach` (how the device is reached).
   - Each names its source.
   - "Effect" is not used: it is audio's here (decision 073).
2. **A `flow` parameter may select jack modes** (`selects`: from one value to another, a jack's mode), so a setup's `modes` (decision 055) becomes a view of the state where the state knows the value.
   A parameter that `recalls` a set (a scene) forgets every other parameter MIDI reaches when it is set, keeping what only a menu sets.
3. **A device's state is an assignment with provenance**: each parameter known as `{ value, how, at }`, unknown when absent. `how` is one of:
   - `read`: read from the device;
   - `heard`: heard as the device sent it;
   - `sent`: sent from here;
   - `said`: the person's word;
   - `assumed`: a default.

   `follow` folds a message heard or sent into it, and `assign` sets values from a read or the person's word.

4. **Applying an assignment is a diff** (`diff`). It gives:
   - what changes;
   - what would stay as it is;
   - the way back (the values known before);
   - what is unknown, to be asked (decision 022, through decision 073's gate);
   - what can't be sent (a menu, for the person to set on the device).

   `messagesFor` sends what MIDI reaches. A preset is a partial assignment and a snapshot a full one that was read.

5. **Where a setup expects a mode the state knows otherwise**, `modeMismatches` says so, a jack the state knows nothing of agreeing with anything; a setup's `modes` stays the person's word where nothing knows.
6. **First declared:**
   - the L6max: its 94 controls from the default map, sound except USB 1/2 and 3/4, which are flow and select INPUT 7's and 8's modes; its scene, which recalls; its USB audio mode and MIDI OUT mode, menus that select the USB and MIDI OUT jacks' modes; Mixer Control via MIDI and its MIDI channel, both reach;
   - the EP-133: knobs X and Y.

   The tests hold the generic state to agree with the L6max's `followMixer`, `overwrites` and `setMessages`.

## Why

- **One model, the existing ones as its cases**: the L6max's followed mixer, a preset sent with its Undo and the Circuit Tracks' load-after-keeping are each a state, a follow and a diff. Writing the generic one first, and holding it to agree with the L6max's, lets the app move onto it one view at a time.
- **Provenance over certainty**: nothing reads the L6max's mixer, and a scene recalled makes every control unknown again; a value that says how and when it was known lets the face, a setup's check and a question about a way back each judge it.
- **Menus are parameters too**: a device's USB audio mode decides what reaches the computer as surely as a fader decides what is heard. Declaring it, unsendable, gives the person's word a home and a setup something to compare.

## Consequences

- Nothing on the wire changes, and nothing in the library's format: the state lives in the app (step 2 of #62 moves the L6max's view and the Circuit Tracks' working memory onto it); a setup's `loads` and a state kept on a device page are still open on #62.
- A driver that declares parameters is checked by `state.test.ts`: unique ids, each on a part it has, each mode it selects one its jack has.
