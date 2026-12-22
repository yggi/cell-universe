# 160 · An instrument is played on one widget, its audition a duet

**Date:** 2026-12-13 · **Status:** accepted, built (the owner, 2026-12-13: "drop the audition sub-page, integrate audition into the keys/drums widget, think of audition as a mini performance, 2 tracks, melody and drums. one of them locked to the auditioned instrument, the other free/optional"; "this should be a shared component, usable wherever we play an instrument: show it as piano keys or pads, audition it with autoplayed scores and an optional accompany"; on its plan's first step: "go ahead, step 1") · Builds on [049](049-the-seed-and-the-tools-on-it.md), [068](068-where-notes-are-heard-by-device.md), [123](123-an-instrument-plays-once-its-preconditions-hold.md), [125](125-an-instruments-keys-auto-play-its-audition.md), [130](130-a-devices-page-its-face-and-roles-its-control-page-its-tools.md) and [150](150-this-computers-page.md)

## Context

An instrument was played in two places: its page's play panel (its keys, one audition auto-played on it alone) and a device's Use › Audition (the auditions as buttons, a target picked, transposed, looped).
The two said the same thing twice, a device's Audition sat a tab away from its keys, and neither let a bassline be heard over a beat.

## Decision

- **One widget plays every instrument** (`PlayPanel.svelte`, the `play` block): its voice chosen, what stands in the way, its keys or, for a voice of drums, its pads (`ui/Pads`), moved by octaves; then its audition.
- **Its audition is a mini performance of two tracks**: the lead, locked to the instrument (melody on a pitched voice, drums on a kit or pads), over a score chosen from the auditions; and an accompaniment, optional, the other kind (a drum score under a pitched instrument, an audition over a kit) on any other voice. Transposed and looped as one, the lead's notes lit where they sound.
- **The two scores are one file** (`core/perform/duet.ts`): each repeated whole to the longer one's bars, the accompaniment read at the lead's resolution and played at its tempo, its tracks after the lead's so a part says whose it is.
- **Use › Audition is gone** (the `audition` and `ct-audition` blocks): a device's audition is its overview's widget, on the voice chosen there.
- **This computer's Use › Keys is the same widget** (`host-play.svelte.ts`): its voices as a list, its engines' first, or passed on as the patch crosses them (decision 106); not repeated over its overview.

## Addendum: transposed as it plays (2026-12-13)

The owner: "transpose has three modes: immediate (next note, stay) next (next sequence/loop start, stay) once (like next, but go back at the end)".

- **A transposition made while it plays is heard as its mode says**: ASAP (from the next note not yet sent, and it stays), Next bar (from the next bar's start, its first meter at its tempo, and it stays; the owner's ask of 2026-12-22), Next loop (from the next lap's start, and it stays) or Once (that lap alone, then back, the widget's value with it); chosen beside Transpose, ASAP by default.
- **The player keeps the moves** (`core/perform/shifts.ts`): semitones from a second of the score on, laps counted, read as each note is sent; a part of drums (`Part.fixed`) never moves.
- **A live piece of cells playing pitches alone** is written anew at the new transposition and swapped in on its beat as that second comes (and back, once); beside parts laid from the score it plays again as changed, as before.

## Consequences

- A device's voices now give auto-play a voice, so a device's head has Hear and Stop as an instrument's has.
- Soundcheck keeps its own runner: it plays notes one by one to measure them, not an instrument to hear.
- A performance (decision 069) is still where a whole score's parts go to many voices; the duet is two scores on two voices, never kept as a page.

## Pictures

[on a synth](160/synth.png), [a beat under it](160/synth-with-drums.png), [a kit's pads with a melody over them](160/drums.png).
