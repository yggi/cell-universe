# 219 · What is on it beside what is for it: protocell and the Circuit Tracks in detail

**Date:** 2026-12-31 · **Status:** proposed · Builds on [195](195-a-devices-pins-on-one-page.md), [212](212-a-device-page-is-a-layer-over-its-driver.md), [214](214-a-devices-page-is-its-outside-and-play-its-inside.md) and [215](215-edit-and-manage-by-feature.md)

## Context

Decisions 212 to 215 gave every device the same pages; protocell and the Circuit Tracks still said some things twice, or in the wrong place.
protocell's slots were a page of their own beside a second list of the same instruments, its pins a sequencer that Edit had nothing for, and what a channel plays was set on Edit › Pins and on Play.
The program loaded on its first channel was not what Play said it plays: a program change chooses it, and no control tells.
The Circuit Tracks' patches were a section apart from the synths they are loaded into, and a MIDI template said `CC 74` where the synth its cable leads to has a name for it.

## Decision

1. **Voices sets what a device holds beside what the library has to load**, each listed once.
   A driver's block on the "for" side takes the generic list's place, and what else is for the device follows it.
   protocell: its programs, each with where it is from and the channels that play it, replaced or erased there; beside them the library's instruments of cells and plays, each with its size there or why it doesn't fit.
   The Circuit Tracks: what its two synths hold, beside the library's patches; Edit on a synth opens the patch editor.
2. **What a channel plays is set on Play alone.**
   Every channel of protocell is a voice, named or not; one with no instrument of its own plays another's and is not listed until it is asked for.
3. **protocell's pins are a controller**: their settings are at their node on Play, their map on Edit › Controls.
4. **A program chosen by its message is shown at the parameter that chooses it** (`told`, `Provider.stageNodes.knows`), until that parameter is turned.
   A parameter that repeats a choice the inside already has gets no page of its own.
5. **What a controller's knob sends is said by the device it reaches**: where a setup's cable leads a track to another device, each control of a template has that device's name for it, the program it stands for and its values (`landsAs`, `src/core/setups/lands.ts`).
   One cable is followed, never what a device passes on.
6. **An inside of more than 30 rows opens as a grid**, as one of more than 6 features does.

## Consequences

- `edit/voices/microcell-slots` and `edit/voices/ct-patches` lead to Voices.
- The Circuit Tracks' 128 patch slots are not listed: its driver reads the two synths' current patches, and no documented message asks for a slot.
- Its channels are read from its page and never sent: only its own menus set them.
- protocell has no factory reset: its manifest names none.
- The library's format is unchanged, and no new kind of message is sent.
- Run against fakes, not on hardware.

![protocell's Voices: what it holds beside what the library has for it](219/protocell-voices.png)

![The Circuit Tracks' Voices: its synths beside the library's patches](219/ct-voices.png)

![A MIDI template's knobs in the names of the synth its track is cabled to](219/ct-templates.png)
