# The library's format, version 8 (written, not yet read)

What version 8 adds to [format.md](format.md)'s version 7: what plays sound kept as **parts**, **chains** and a **mix** ([decision 184](decisions/184-parts-chains-and-the-mix.md), #350).
This page is the specification #350's steps 3 and 4 build to; until step 4 is merged the app reads and writes version 7, and this page is folded into format.md then.

## What changes

- Two kinds join the ten: a **`chain`** (events in, audio out) and a **`play`** (parts, their chains and their strips, run by `perform`).
- A performance, version 7's processor page of engine `perform`, is a `play`.
- A setup's `patch` is its `parts`, and a setup gains a `mix`.
- Every other kind, key and page reads as in version 7.

| Kind    | In → out                                | Its relation      |
| ------- | --------------------------------------- | ----------------- |
| `chain` | events → audio                          | its `instrument`  |
| `play`  | parts → audio, through chains and a mix | `source`, `setup` |

New pages go in `chains/` and `plays/`; a migrated page keeps its path, so no link breaks (a page's folder never says what it is).

## A chain

Events, then an instrument, then audio, each stage optional but the instrument.
A chain is written whole where it is used (a map, **inline**), or as a page of kind `chain` named by a link; the keys are the same.

| Key          | Value                                                                                                                                                                                                                                                      |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `events`     | optional: up to 3 links to processors of events (`stream: events`), in order, the events going through each before the instrument; those run here first, one of cells last ([decision 183](decisions/183-one-event-processor-contract-chains-of-three.md)) |
| `instrument` | what the events sound on, a map (below); or, instead of it, `layers`                                                                                                                                                                                       |
| `layers`     | 2 to 8 chains, each a link to a chain or a chain inline, each getting the same events: a stack, or a split where their processors keep apart what each takes; a layer may hold layers, at most 4 deep                                                      |
| `audio`      | optional: up to 3 links to processors of audio (`stream: audio`), in order, after the instrument, where its audio reaches this computer ([decision 180](decisions/180-audio-played-live-through-a-processor-of-cells.md))                                  |

An **instrument** is a map:

| Key         | Value                                                                                                                                                          |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `to`        | a link to an instrument's page (an instrument of cells, a synth's patch), a link to a device, or `computer`, this computer's own synth (version 7's `browser`) |
| `voice`     | a device's: the voice its driver names (`synth2`, [decision 068](decisions/068-where-notes-are-heard-by-device.md)); absent, the notes go out on `channel`     |
| `channel`   | a device's without a voice: 1 to 16, 0 as played, or a list to send each on; absent, as played (version 7's crossing's `channel`)                              |
| `transpose` | optional: semitones of its own, drums kept on their keys                                                                                                       |
| `knobs`     | optional: an instrument of cells' or a device's voice's knobs, each a share from 0 to 1 by name (decisions 105 and 117)                                        |
| `chosen`    | optional: a device's voice's choices, each a choice as the device labels it by name, a number where the label is one (decision 119)                            |

A fourth processor in a stage, a ninth layer, a fifth level of layers, a loop of chain pages, and a processor of cells followed by one that runs here are problems: said, and the chain plays without what they name.

```yaml
kind: chain
title: Piano through the autochord
events: ['[[processors/seed/autochord-c-major]]']
instrument:
  to: '[[instruments/piano]]'
  knobs:
    tone: 0.4
```

## A part

A named slot where events become sound: a score's part, or a live one.
A play's and a setup's `parts` are lists of maps:

| Key      | Value                                                                                                                                                            |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `part`   | a score's part, its track's notes on a channel (`track:channel`, decision 069); or                                                                               |
| `from`   | a live one's source: a link to a device whose MIDI comes in, or `computer`, what is played on this computer's keys and pads (decision 182)                       |
| `score`  | optional, a play's score parts: a link to the score the part is of, where it isn't the play's `source` (an accompaniment's)                                      |
| `name`   | optional: its name in the mix, unique in its page; absent, its `part`, or its `from`'s page name, or `computer`                                                  |
| `chain`  | what fills it: a link to a chain, or a chain inline                                                                                                              |
| `sweeps` | optional, a score part's: its instrument's knobs moved over time, each by name a `step` (`64n`) and `values`, a share a step (decision 124); on layers passed by |

A part with no `chain` is silent; two parts may share a source, each a strip.

## The mix

Where chains end, a map; a play's holds its parts' strips, a setup's its parts' strips and the main chain.

| Key      | Value                                                                                                                                                                                                                                                            |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `strips` | optional: a list, each a map: `part` (a part's name), `level` (0 to 1, 1 as played), `pan` (-1 to 1, 0 the middle), `mute` and `solo` (true or false); a part with none as played; where a chain's audio stays in hardware, its strip says so and is not applied |
| `main`   | a setup's: up to 3 links to processors of audio, in order, on everything this computer plays before its outputs                                                                                                                                                  |

## A play

What `perform` runs: its parts, each through its chain, into the mix, on one clock.
A performance is a play whose parts are a score's; an audition is one whose instrument is pinned and whose part is `computer`; an audition with accompaniment adds a score's parts beside it.

| Key         | Value                                                                                                                  |
| ----------- | ---------------------------------------------------------------------------------------------------------------------- |
| `source`    | optional: a link to the score its parts are of (decision 105's `source`); absent, its parts are live or name their own |
| `parts`     | its parts                                                                                                              |
| `mix`       | optional: its strips                                                                                                   |
| `setup`     | optional: a link to the setup it is played with (decision 129); any where absent                                       |
| `transpose` | semitones, the whole play's, drums kept on their keys, -48 to 48                                                       |
| `tempo`     | 1 as written, 0.25 to 4                                                                                                |
| `swing`     | 0.5 straight, to 0.75                                                                                                  |
| `loop`      | true or false                                                                                                          |

```yaml
kind: play
title: Groove, performed
tags: [performance]
source: '[[scores/groove]]'
setup: '[[setups/studio]]'
tempo: 1
swing: 0.55
loop: true
transpose: 0
parts:
  - part: '0:1'
    chain:
      instrument:
        to: '[[devices/circuit-tracks]]'
        voice: synth1
        chosen:
          synth1_patch: 6
  - part: '1:10'
    chain: '[[chains/drums-through-the-room]]'
mix:
  strips:
    - part: '1:10'
      level: 0.8
```

## A setup's parts and mix

A setup's `parts` are its live parts (each a `from`), played while the app runs on it, in place of version 7's `patch`; its `mix` holds their strips and the main chain.
Its `controls` name an instrument's page and a `voice` as in version 7; its `routes` stay the wires a chain's device voice crosses.

```yaml
kind: setup
title: Studio
parts:
  - from: '[[devices/keystep]]'
    chain:
      events: ['[[processors/seed/autochord-c-major]]']
      instrument:
        to: '[[devices/circuit-tracks]]'
        channel: 1
mix:
  main: ['[[processors/room]]']
```

## From version 7

`migrateLibrary` writes a library of version 7 as version 8, the first migration since version 1 to rewrite pages other than the library's:

- **A performance** (a processor of engine `perform`) becomes a `play`: `engine` and `stream` dropped, `parameters`' `transpose`, `tempo`, `swing`, `loop` and `setup` lifted to the page.
- **Its voices** become parts, one for each distinct `part`, in the order first met: a part with one voice has that voice's chain; a part with several has `layers`, a chain each, in order.
- **A voice's chain**: its `through` the chain's `events`; its `to` the instrument's (`devices/circuit-tracks#synth2` as `to: '[[devices/circuit-tracks]]'` and `voice: synth2`, a page as its link, `browser` as `computer`); its `transpose`, `knobs` and `chosen` the instrument's; its `sweeps` the part's.
- **A setup's patch** becomes its parts: each crossing whose `from` is a device or `computer` is followed through the processors it reaches (decision 133) until a device or a page of cells that isn't a processor of events; the processors are the chain's `events`, the end its instrument, the crossing's `channel` the instrument's. A crossing not reached from a device or `computer` is a problem, kept in `patch`, which version 8 passes by.
- A setup with a `base` (decision 168) is migrated on its own; parts are gathered across layers by `from` and `name` as `patch` was.
- Nothing else is touched; pages are rewritten in place, so links hold, and the change is one the person can undo.

A `chain` or a `play` in a library before version 8 is a problem, which says to upgrade.
