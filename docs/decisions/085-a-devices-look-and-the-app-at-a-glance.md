# 085 · A device's look, and the app at a glance

**Date:** 2026-12-07 · **Status:** proposed · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [023](023-the-library-is-worked-in-place.md), [056](056-a-mixer-set-presets-and-scenes.md), [072](072-an-item-has-one-face-in-three-sizes.md), [074](074-a-devices-state-is-its-parameters-with-provenance.md), [076](076-the-side-pane-is-four-tabs-of-the-bars-icons.md), [077](077-what-a-device-can-do-is-its-hardware-and-its-firmware-stack.md) and [081](081-a-generic-driver-and-a-devices-ports-told-apart.md); its hardware round is cell-universe#60

## Context

At the second hardware round (cell-universe#60) the NTS-1 played on its second port and listened on channel 5, as set on the unit.
Its Read made a snapshot whose page failed on a key used twice, and the failure was said in the problems and as a toast, as decision 081 meant; but errors stayed on screen one over another, the log's icon counted every notice, and its tab showed an empty Problems section.
The app, installed, could no longer be refreshed once the shell stopped scrolling: there is no pull to refresh and no browser bar.
The owner expected scene D on the next program number, "a program change should not be harmful".
The device cards looked "still a bit bland": the owner asked for "a driver-supplied smart icon, differentiating them and showing at a glance state info, also for the pill and maybe for the setup graph. a device driver should describe how a device looks and operates."

## Decision

1. **A device's look is its hardware's** (`look` on a driver, `src/core/devices/look.ts`): its case's colour and shape, and its face's parts on a box 100 wide (knobs, faders, buttons, pads, keys, a screen, a socket), drawn after the maker's pictures, never to scale; a device with none is a generic box.
2. **A part may be tied to the driver's parameters** (decision 074): a knob turned and a fader set where its value is known, a button lit while its switch is on; pads and keys light as notes pass on the device's ports, both ways, from the MIDI log's tap (`src/app/activity.svelte.ts`), the clock's ticks left out.
3. **The app draws it once, as the device's icon** (`src/app/item/DeviceIcon.svelte`): in a card's head, a pill, a device's own page and a setup's node; dim while the device isn't there, a light while it is (amber as a message passes), a ring while it is read.
4. **A list's key is never a value that may repeat**: tags, facts, problems and suggestions are keyed by their place; a constant list may still key by its value.
5. **Notices never pile up**: the same said again while it shows is one toast, counted; one toast that stays until dismissed is shown at a time, the older kept in the system tab's list.
6. **The system tab's icon says how the app stands**: red with a problem or an error not yet read, amber with a warning, green when all is well, the number of problems on it; the Problems section is there only while there are some. **The MIDI icon** is green while devices answer, how many in its title.
7. **The app keeps itself current**: each build names itself in `version.json`; the open app asks for it when it comes back to the front and every 10 minutes, says a newer one with a Reload, and takes it by itself when it is out of sight or back in front with nothing going on (nothing playing, recording, read, pulled, working or asked). Reload is in the palette and in the system tab's Build section; the build's word is its commit and when it was built (`BUILD_ID`, beside decision 076's `BUILD`).
8. **The L6max's scene D is Program Change 3**, the next after C, which a third party sends and the chart doesn't state, offered as A–C are (decision 056).

## Why

- **A picture tells devices apart before words do**, and showing what is known of a device where it is listed (a fader's level, a mute) makes the state of decision 074 visible without opening its page.
- **The look is hardware**, as its jacks are (decision 077): no firmware changes how a unit looks, so it lives beside its ports, its jacks and its recovery.
- **One alarm at a time stays readable**: an error that stays is meant to be read; a stack of them hides the newest, and the system tab keeps them all.
- **An installed app must never need a hand to refresh**: the owner can't, and a stale build hides fixes already merged.
- **A program change only recalls a scene**: it overwrites nothing the unit keeps, so trying the next number is safe (decision 004's way back is the scene itself).

## Consequences

- How a device operates (its remote control, its tools such as the Circuit Tracks' patch editor) is still the app's provider's; one declaration of a device's look and operation is cell-universe#113.
- Scene D's number was seen on hardware: D recalled by Program Change 3 on the owner's L6max (2026-12-07, cell-universe#109).
- A part of a look and the parameter it follows are checked by a test (`look.test.ts`): inside its box, and bound only to its driver's parameters.
