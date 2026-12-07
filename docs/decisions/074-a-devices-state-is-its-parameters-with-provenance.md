# 074 · A device's state is its parameters, each with where its value came from

**Date:** 2026-12-07 · **Status:** accepted (the owner, 2026-12-07: "setup key approved. device state is ephemeral, unless distilled as a snapshot/preset/scene") · Follows [cell-universe#62](https://github.com/yggi/cell-universe/issues/62) (its steps 1 and the pure half of 3); builds on [053](053-jacks-bundles-and-modes.md), [055](055-jack-modes-and-a-mixer-followed.md), [056](056-a-mixer-set-presets-and-scenes.md) and [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md)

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

- **A state is ephemeral.** It lives in the app for this visit and is never written as it stands. It lasts only when the person distils it into one of three things:
  - a **snapshot**: a bundle with the device, read;
  - a **preset**: a page of values, partial or full, such as the L6max's mixer presets (decision 056) or a Circuit patch;
  - a **scene**: stored in the device's own slot and recalled by number.

  There is no `state:` key on a device page.

- **A setup's `loads` is approved** (the owner, 2026-12-07): for each device, the preset page or device slot it loads, applied as one diff across devices and asked once. It is a format addition a reader passes by where it is not known, as `places` and `modes` were. `docs/format.md` will gain it with the pull request that reads it (#62 step 4).
- **The app keeps one state per device for the visit** (`src/app/states.svelte.ts`, #62 steps 2 and 3, 2026-12-07):
  - it follows the MIDI log's tap both ways, so what a device sends is known as heard and anything sent to it, by the remote control, the mixer, a sequence or an agent, as sent;
  - the L6max's mixer is a view of it, `followMixer` and `sent` left in core as what the tests hold it to;
  - a setup's Modes list says where the state knows a jack's mode otherwise, with what it knows and how, and on a setup's page offers to use that mode.
    Nothing on the wire changed. The Circuit Tracks' working memory waits for its patch fields to be declared as parameters.
- **A setup's `loads` is read and applied** (#62 step 4, 2026-12-07; `src/core/setups/loads.ts`, `docs/format.md`):
  - each entry is a device and its `slot` (a stored set, recalled by the parameter that `recalls`), its `preset` (a page whose `parameters` set the driver's), or both, the slot first;
  - each is planned against its device's state as a diff: a recall makes everything MIDI reaches unknown, and every value known before it is its way back;
  - the whole is asked once, in a list of what each device will do, refused where past the actor's allowance; it is one change in the history whose Undo sends back what was known;
  - what only a device's menu sets is said, for the person to set on it;
  - chosen on a setup's page, and loaded by an agent with `setup_load`.
- **The Circuit Tracks is on the state** (#62's last part, 2026-12-07; `src/core/devices/circuit-tracks/sound.ts`):
  - each synth's patch fields a CC or an NRPN reaches, the patch editor's from Novation's Programmer's Reference Guide v3 pp. 3–8, as `synth1.<field>` and `synth2.<field>`; each drum's p. 11; each synth's patch chosen by program change p. 10, which recalls;
  - an address may be an NRPN, followed by its selection (CC 99 and 98) on its channel and then Data Entry, and sent the same way;
  - a recall forgets only what its own part reaches, so choosing Synth 2's patch leaves Synth 1 known; a load names the `part` whose set it recalls where a device has several;
  - a patch read from a synth or loaded into it by SysEx sets what the state knows of its fields, as read or sent; the working memory keeps the whole patch, since the state holds only what messages reach;
  - so an Undo of a load sends back what messages reach, not the whole patch: the working memory's Revert does that.
    The flags that share an NRPN (the LFOs'), the fields no message reaches and the project's parameters on channel 16 are not parameters. A patch page as a setup's preset is loaded whole (cell-universe#93, 2026-12-07):
  - a driver says which pages it loads whole and into which parts (`Driver.wholePresets`), the Circuit Tracks a patch page into `synth1` or `synth2`, and the plan names the part, after its recall;
  - the app sends it after the messages by the driver's own loader (`src/app/drivers/wholes.ts`), the working memory's Load: what the synth plays read and kept as a snapshot first (decision 004), then Replace Current Patch into working memory only;
  - the setup's one question covers it, and its Undo loads back what the synth played before, then sends the values known before.
- A driver that declares parameters is checked by `state.test.ts`: unique ids, each on a part it has, each mode it selects one its jack has.
