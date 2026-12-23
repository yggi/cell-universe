# 192 · Pieces of cells sent to a device

2026-12-22 · Accepted (the owner approved [protocell's plan](https://claude.ai/artifact/4BFxsFaUsp9WqEWcv6qX8C), whose third step this is: "go ahead with protocell, as recommended") · [cell-universe#334](https://github.com/yggi/cell-universe/issues/334) · Builds on [003](003-cells-items-are-fragment-files.md), [004](004-writes-follow-others-and-need-a-way-back.md), [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md) and [157](157-microcell-devices-declare-their-controls.md)

## Context

microcell's firmware plays instruments of cells from their bytecode. Until now each was compiled into it: an instrument written or changed here was heard here only. protocell, microcell's reference device, has 120 slots for them.

## Decision

1. **An instrument's page is encoded here**: cored by cells (`coreFragment`, what it takes from others written out), then written as cells' bytecode (`encodeCore`), in the cells worker. Nothing here re-parses the language.
2. **The device says what it can read**, in its manifest's `cells`: bytecode version, dictionary, highest profile, voices, slots. A piece that needs more is refused with the reason before a byte is sent.
3. **A slot is a program.** It is written over the configuration port (SysEx `70` to `7D`, [microcell's protocol](https://github.com/yggi/microcell/blob/main/docs/control-protocol.md)), a part at a time, each answered, and replaces what the slot held only once the device has checked the whole of it. Then it is chosen, and heard.
4. **Where it goes**: the slot that already holds its name, else the first empty one, unless one is chosen.
5. **Asked first** (persistent for an empty slot, destructive for one that holds something or is erased), and **what a slot held is read back and kept** in the device's snapshot, as a `cells-bytecode` file, before it is overwritten or erased. Each change has its Undo.
6. **Its knobs come back**: the device says what plays and which control turns each knob, and its Instruments page draws them. The manifest doesn't change with the instrument.
7. **protocell is a driver of the microcell package**, model 7, as the others are: its manifest, its jacks, its model.

## Why

- Bytecode, not text: the device has no parser for the whole language, and the same bytes are what cells' own vectors hold it to.
- Refusing by the manifest says "update your protocell" where sending would say "it sounds wrong".
- A device read by its manifest needs nothing new here when another one takes pieces: fifth shares the format and the receiver.

## Consequences

- Built: `src/core/cells/encode.ts`; `src/core/devices/microcell/cells.ts` (the messages), `cells-model.ts` (what the fake answers); `src/app/drivers/microcell/slots.svelte.ts` and `Slots.svelte`; _Send to a device_ on an instrument's page.
- The messages are held to the firmware's: `fixtures/microcell/cells-transcript.txt` is a conversation written by microcell's native test of its receiver, and the tests here speak it word for word, encoding included. A change to the protocol changes that file in both repositories.
- When this app's cells moves to a version with another dictionary, a protocell has to be updated before it takes pieces again: move both pins together.
- An instrument that plays a recording (`s=sound(…)`) is refused: a device has none of the library's recordings.
- Whole plays are [206](206-whole-plays-sent-to-a-device.md); chains (step 6 of the plan) are not here yet. Read and simulated, not run on a unit.
