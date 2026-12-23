# 195 · A device's pins on one page

**Date:** 2026-12-22 · **Status:** accepted (the owner, 2026-12-22: "we should be able to use these touch controls internally, and also for sending (usb)midi out, working as a controller. (including role in universe)"; "different channels, each its own program, kit-instruments (drums) on channel 10"; shown as mockups the same day, "Build it as drawn") · Builds on [146](146-a-driver-declares-its-tools-and-its-look-opens-them.md), [159](159-a-microcell-models-inputs-and-routes.md) and [192](192-cells-pieces-sent-to-a-device.md)

## Context

protocell reads seven pins (GPIO 7 to 13) as touch, charge time or resistance, and each plays a note or a controller, on itself or over USB MIDI.
In the app they were some thirty rows of its remote control, with no sign of what a pin was doing.
Its driver already gives it the control role, from its MIDI output.

## Decision

A tool of its own, **Pins**, beside Remote control and Instruments, for a microcell device whose manifest names inputs `pin.<n>` with their `pin<n>.` controls.

1. **A row a pin, as it stands now**: how near a hand is while it isn't touched, how firmly it is pressed while it is (in the accent's colour), how it is read, what it plays, on which channel. One chosen is set beside the table.
2. **How they stand is asked for** (SysEx 36), some ten times a second and only while the page is seen; the settings, routes and what each channel plays are read again every two seconds, since the device changes them too.
3. **Learn it**, for a pin that found itself wrongly: the serial console's `learn 9`, with the steps and the result the device says. It keeps what it finds by itself, and stopping leaves the pin as it was.
   **Learn all, untouched** (the owner, 2026-12-23: "learn all pins as baseline (nothing touched)") measures where every pin rests, hands off, which the device keeps as the base it calibrates from; shown where its firmware has it ([yggi/microcell#185](https://github.com/yggi/microcell/pull/185)).
4. **Pressing also moves** a knob of the instrument on the pin's channel: a route (SysEx 32) to CC 70 and up there, from where the knob stands to its further end, kept at once (34). A pin given another channel takes its route along.
5. **The channels under them**: up to four with an instrument of their own, 10 the drums as it comes, the others as channel 1.
6. **As a controller** nothing new is asked of setups: with the pins going to USB, their notes, controllers and pressure arrive as any keyboard's do.
7. **A change here is a parameter's** ([073](073-every-action-has-an-impact-and-each-actor-an-allowance.md)), a route's too: heard at once, and set back on the same page. What a person's changes to parameters may do decides it, and no snapshot is taken.

## Consequences

- An instrument's knobs change with it, so a route to one names a place (its first knob, its second), not a name: after another instrument is chosen it moves that one's knob in the same place.
- Needs a firmware with [yggi/microcell#163](https://github.com/yggi/microcell/pull/163); an older one's own manifest names no such inputs, and its page has no Pins.
- Other devices with inputs (SoundPal's pads) can answer SysEx 36 too; a page for them waits until one does.
- Built and run against protocell's model (`tools/microcell/pins-e2e.mjs`), its answers written from the firmware's source; not yet with a board.
