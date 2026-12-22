# 195 · A device's pins on one page

**Date:** 2026-12-22 · **Status:** proposed as mockups (the owner, 2026-12-22: "we should be able to use these touch controls internally, and also for sending (usb)midi out, working as a controller. (including role in universe)"; "different channels, each its own program, kit-instruments (drums) on channel 10") · Builds on [146](146-a-driver-declares-its-tools-and-its-look-opens-them.md), [159](159-a-microcell-models-inputs-and-routes.md) and [192](192-cells-pieces-sent-to-a-device.md)

## Context

protocell reads seven pins (GPIO 7 to 13) as touch, charge time or resistance, and each plays a note or a controller, on itself or over USB MIDI.
In the app they are some thirty rows of its remote control, with no sign of what a pin is doing.
Its driver already gives it the control role, from its MIDI output.

## Proposal

A tool of its own, **Pins**, beside Remote control and Instruments.

1. **A row a pin, as it stands now**: how far it is pressed, how it is read, what it plays, on which channel. One chosen is set beside the table.
   ![The pins](195/pc-pins.png)
2. **Learn** for a pin that found itself wrongly: the serial console's `learn 9`, with its steps.
   ![A pin being learned](195/pc-pins-learn.png)
3. **Pressing harder also moves** a knob of the instrument on the pin's channel: a route, as SoundPal's pads have.
4. **The channels under them**: four, each its instrument, 10 the drums.
5. **As a controller** nothing new is asked of setups: with the pins going to USB, its notes, controllers and pressure arrive as any keyboard's do.

| Part                                                               | State                                                               |
| ------------------------------------------------------------------ | ------------------------------------------------------------------- |
| Note or controller, channel, way, where the pins go, Learn's start | controls of the firmware, drawn here                                |
| An instrument a channel                                            | in [yggi/microcell#161](https://github.com/yggi/microcell/pull/161) |
| Pressure to a knob                                                 | new: protocell declares its pins as `inputs`, and `routes`          |
| A pin's state, Learn's steps and result                            | new: a message of the firmware                                      |

## Gaps

1. No message tells a host how an input stands. One is needed, in microcell's protocol and for any device with inputs, sent only while a host asks for it.
2. Learn's steps and its result are said on the serial console alone.
3. The driver's notes say every channel plays the same instrument; they change once the firmware with channels is released.
4. An instrument's knobs change with it, so a route to one names a place (its first knob, its second), not a name: after another instrument is chosen it moves that one's knob in the same place.
