# The library's format, version 17

How a library is laid out on disk, so that cell-universe, SilverBullet, cells and a person with a text editor all read it the same way ([decision 005](decisions/005-the-library-is-a-folder-of-pages.md)); what its kinds are and why is [decision 012](decisions/012-what-an-item-is.md), its repositories [decision 040](decisions/040-repositories.md), its setups [decision 048](decisions/048-setups.md), a recipe's curves and envelope and a multitrack's mix [decision 084](decisions/084-a-hull-a-mix-and-names-suggested.md), a recipe's channels [decision 088](decisions/088-a-recipes-channels-and-recording-in-the-background.md), and what plays sound, parts, chains and a mix, [decision 184](decisions/184-parts-chains-and-the-mix.md), with features set where they are used, [decision 186](decisions/186-format-9-stages-with-their-own-values.md), groups among them, [decision 193](decisions/193-groups-a-split-its-parts-and-a-join.md), effects its parts share, [decision 197](decisions/197-sends-in-plays.md), and a setup's cables, [decision 209](decisions/209-cables-with-plugs-format-15.md).
The reader is `src/core/format/` and its tests; `fixtures/library-v1/` is a library of version 1 holding every kind of page, which the tests read and migrate.

## A library is a folder of pages

- A **page** is a markdown file: an optional frontmatter between two lines `---`, then prose.
- The frontmatter is YAML in **cells' subset** (cells `src/repository/yaml.ts`, lifted as `src/core/format/yaml.ts`): block maps and lists, plain or quoted scalars, numbers, booleans, `null`, flow lists of scalars, and one key quoted, an address (`layer` below); no comments, anchors, tags or block scalars.
  Any YAML parser reads the subset as it is meant, SilverBullet's among them.
- A page's **name** is its path from the library's root without `.md`, as SilverBullet names it: `recordings/drums/kick-808`.
- A page **links** to another by a quoted wiki link with the other's full name, `device: "[[devices/ep-133]]"`, which SilverBullet indexes as a relation named by the key; to its attachment by the file's name beside it.
- The folders below are a convention for people; what a page is comes from its frontmatter, never its folder.

```
universe.md        the library's own page: its format and title
settings.md        the app's settings kept with the library, once one differs from its default (decision 050)
recordings/        recordings, each a page beside its audio file
scores/            scores: MIDI files, each a page beside its file
instruments/       instruments of an engine, each a page beside its file
processors/        processors of an engine
cells/             cells fragments and pieces, as cells writes them
packs/             bundles a device loads as one: packs, and their projects in projects/
devices/           the devices, one page each
repositories/      the repositories, one page each: places outside the library that hold pages
setups/            the setups, one page each: the devices and how they are wired
chains/            chains: events, an instrument or layers, audio (version 8)
plays/             plays: parts, their chains and a mix; a performance of a score is one (version 8)
snapshots/         bundles of what a device held when it was read
crates/            crates: pages by the owner's choosing
traces/            recordings of the wire, each a page beside its .midi-trace.json
views/             the kinds' views, each a note whose first query the view runs (decision 044)
views/screens/     the screens, the home among them: notes in a layout, their blocks in its areas (decision 089)
```

## The library's page

`universe.md` says which format the folder is in:

```yaml
format: cell-universe/4
title: Studio
```

A reader refuses a library whose `format` it doesn't know, and names it; it reads versions 1 (whose page has `name`), 2 and 3, and migrates any.

## The settings' page

`settings.md` is a note whose `settings:` map holds the app's settings kept with the library ([decision 050](decisions/050-settings.md)), each only where it differs from its default:

```yaml
title: Settings
tags: []
settings:
  look: phosphor
  a4: 442
  editor-picture: scalogram
```

A value a setting doesn't take is set aside, its default used and the problem said in the app's Settings; a key the app doesn't know is kept as written.
It is no kind of its own, so it adds no version: a reader that doesn't know it reads a note.

## The kinds

A page's `kind` is one of thirteen: five **items**, by what flows in and out, two that **hold** others, a **device**, a **repository**, a **setup**, a **chain**, a **play** and a **layer**.

| Kind         | In → out                                      | Its relation                    |
| ------------ | --------------------------------------------- | ------------------------------- |
| `recording`  | → audio, static                               | `source`                        |
| `score`      | → events, static                              | `source`                        |
| `instrument` | events → audio                                | `engine`                        |
| `processor`  | audio → audio or events → events, by `stream` | `engine`                        |
| `data`       | unknown                                       |                                 |
| `bundle`     | parts in slots, loaded or played as one       | `layout`; a snapshot's `device` |
| `crate`      | pages by the owner's choosing                 |                                 |
| `device`     | a piece of hardware                           | `driver`                        |
| `repository` | a place outside the library that holds pages  | `adapter`                       |
| `setup`      | devices, and the routes between them          | `devices`                       |
| `chain`      | events → audio, in three steps                | its `instrument`                |
| `play`       | parts → audio, through chains and a mix       | `source`, `setup`               |
| `layer`      | values laid over other pages                  | `set`                           |

A page with no `kind` and a ` ```cells ` block is a **cells page**, read as a score: a **fragment** when its frontmatter has an `id`, else a **piece** (cells decisions 047 and 082); a person may tell it it is an instrument or a processor.
A cells page is stored exactly as cells writes it; cell-universe reads keys cells already keeps (`title`, `tags`) and adds none cells would need ([decision 008](decisions/008-the-users-fragments-live-here.md)).
Any other page is **prose**: kept, linked, shown, and never an item.
Its fenced blocks are drawn by the app where it knows their name (` ```query `, ` ```setup `, ` ```lamps `, ` ```journal `, ` ```gauges `), the words after the name their arguments (`area=setup`), and its `layout:` names how they are placed ([decision 089](decisions/089-grey-a-chromatic-hairline-and-the-home-a-control-room.md)); SilverBullet shows them as code, and no version is added, since a reader that doesn't know them reads a note.
A device's page as the person wrote it is such a note below the device's own ([decision 221](decisions/221-a-devices-pages-are-text.md)): `<device>/play`, `<device>/manage` or `<device>/edit/<page>`, and `<device>/<tier>/<page>/<section>` for a section of one, its blocks the device's (` ```graph `, ` ```face `, ` ```keys `, …), what each draws a line each in it (`of: inside`); where there is none the app makes it from what the device is.

### Keys every kind may have

| Key      | Value                                                                       |
| -------- | --------------------------------------------------------------------------- |
| `kind`   | the kind, required                                                          |
| `title`  | a name for people; the page's name when absent                              |
| `tags`   | a list of words, SilverBullet's tags                                        |
| `added`  | when it entered the library, a quoted ISO 8601 time                         |
| `source` | where it came from: a link to a page (a device, a bundle), or words (a URL) |

`name`, `created`, `lastModified` and `perm` are SilverBullet's own, taken from the file, and are not written.
Any other key is kept as it is written: a person's or another tool's metadata.

### Items

| Key                                  | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format`                             | the file's form, a word: `wav`, `midi`, `syx`, `cc-map`, `midi-trace` (decision 027), `cells-bytecode`, a piece of cells read back from a device's slot (decision 192), `cells-play`, a whole play likewise (decision 206)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `attachment`                         | the file beside the page                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `hash`                               | `sha256:` and the hex digest of the attachment's bytes, required with an attachment                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `engine`                             | an instrument's or a processor's: what reads its parameters, a name the code knows (`circuit`, `dx7`, `cells`, `arpeggiator`, `step-sequencer`, `perform`); a processor of `cells` is a piece over a stand-in `&in` or the keys held, `&held` (decisions 059, 133 and 166); one of `perform` is how a score is performed, its `source` the score (decision 069): version 7's, a `play` from version 8                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `category`                           | an instrument's: its patch's category as its engine numbers it, a number (a Circuit patch's byte 16, 0 None to 14 Voc); written by a pack's import, a synth kept and a new or edited patch                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `genre`                              | an instrument's: its patch's genre as its engine numbers it, a number (a Circuit patch's byte 17), written beside `category`; optional, so a reader before it passes it by and no version is added ([decision 134](decisions/134-a-compact-page-head-its-tiers-and-a-face-full-screen.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `stream`                             | a processor's, required: `audio` or `events`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `parameters`                         | a processor's: its engine's parameters by name, over the engine's defaults (`arpeggiator`, `step-sequencer`, decision 050); a mixer preset's, its controls' values by id (`livetrak-l6max`, decision 056); a device preset's, its driver's parameters' values by id, its `engine` the driver's id and tagged `device-preset` (decision 145); version 7's performance's, `transpose`, `tempo`, `swing`, `loop` and `voices`, each a `part` (`track:channel`), a target `to`, its own `transpose`, an optional `through`, a link to a processor of events its part's notes go through first (decision 166), and, on an instrument of cells or a device's voice, its `knobs`, each a share from 0 to 1 by name, and on a device's voice its `chosen`, each a choice as the device labels it by name, a number where the label is one (`synth2_patch: 6`), and on an instrument of cells its `sweeps`, each knob's line as cells writes a take, its `step` (`64n`) and its `values`, a share a step; and an optional `setup`, a link to the setup it is performed with, played once the app runs on it (`perform`, decisions 069, 105, 117, 119, 124 and 129)                                                                                                                                                                                                                                                                                                                                                                     |
| `audition`                           | an instrument's or a processor's: how its page hears it on its ministage, kept from there and read back as the page opens ([decision 190](decisions/190-the-stage-as-a-rack-and-a-ministage.md)): `over`, a link to the score it is heard over or runs over; `with`, its accompaniment, a map of `voice` (a target's id) and `score` (a link); `along: true`, the accompaniment alone heard, the lead left to the hands; `knobs`, each a share from 0 to 1 by name; `level`, 0 to 1, absent at 1. Optional, so a reader before it passes it by and no version is added; a page of its own below it from version 16 (`layer`), which wins where both are                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `note`                               | a recording's: the MIDI note it sounds, a number 0–127, where it is one note of an instrument sampled (decision 128)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `rate`, `channels`, `bits`, `frames` | a recording's file's own format, numbers, as read when imported                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `recipe`                             | a recording's edits, applied when a rendition is made, never to the file: `start` and `end` (frames), `gain` (dB), `fadeIn` and `fadeOut` (frames), `reverse` and `normalise` (true or false); version 5's `effect`, a map of cells' voice parameters each in its range (`lpf` and `hpf` 20–20000 Hz, `lpq` 0–30, `distort` 0–2, `crush` 1–16, `delay`, `room` 0–1, `delaytime` 0.01–2 s, `delayfeedback` 0–0.95), rendered by cells after the edits and before `normalise` and `gain` ([decision 075](decisions/075-an-effect-in-a-recipe-and-a-file-overwritten.md)); version 6's `fadeInCurve` and `fadeOutCurve` (`linear` by default, `power`, `exp`, `log`, `s`, `hold`) and `envelope`, a list of points in order, each a map of `at` (a frame of the recording), `db` (−120 to 24) and `curve` (how it is reached from the point before, `linear` by default), the gain held before the first and after the last, applied in the recording's time before reversing ([decision 084](decisions/084-a-hull-a-mix-and-names-suggested.md)); version 7's `channels`, which of the file's channels play, every one when absent: `mono` (all folded into one), `left`, `right`, or a list of channels by number from 1 (1 to 64, none twice), and `pan` (−1 the left alone to 1 the right alone, 0 their mean), only with `mono`; picked before every other step, a rendition then mixing what is left to mono and a bounce keeping it ([decision 088](decisions/088-a-recipes-channels-and-recording-in-the-background.md)) |

A recording's body embeds its file (`![Kick]` and the file's name in parentheses), so SilverBullet plays it.
A score read from a MIDI file keeps its facts as keys: `tracks`, `notes`, `seconds`, `tempo`, `meter`, `ppq`; read together where all are numbers (the meter a text), and set aside without a problem where one isn't.
A driver's document kept (decision 087) is a `data` page under `documents/<driver>/`, its `format` `pdf`, `txt` or `html`, its `source` the maker's address, with `driver` and `document` (the driver's id and the document's among its) and its `version`; it is for each device of that driver.
A template of a device's configurable controls kept (a Circuit Tracks' MIDI template, a controller's custom mode) is a `data` page `templates/<driver>/<title>-<hash>`, its `format` `midi-template`, its `source` the device, with `driver`, `template` (its number on the device, from 1), an optional `for` (a link to the device it is set up to play, whose names its controls are shown by) or `plays` (the driver of the kind of device it plays, a driver's own template naming no device) and `controls`, a list in the shape a device page's learned `controls:` take (`name` the control's label, `channel` 1–16 or `track`, `cc: 74` or `nrpn: "0:3"`), each with its `bottom` and `top` and `bipolar` where it rests at its middle; the device's own bytes of it its attachment (`syx`), a key a reader passes by, so no version is added (`src/core/devices/templates.ts`).
A firmware release's file kept (decision 113) is a `data` page `firmware/<driver>/<line>/<version>`, its `format` the file's (`zip`, `syx`, `bin`, `uf2`, `hex`), its `source` the maker's address, with `driver`, `release` (`<line>@<version>`), its `hash` and, where known, `date` and `notes`.
A check's capture (decision 111) is a `data` page beside its owner: a setup's routing map `<setup>/routing`, its `format` `routing-map@1`, its `setup` a link; a device's profile `<device>/profile`, its `format` `device-profile@1`, its `device` a link; both with `captured`, `heard-by` and `taps`, the rest as `src/core/checks/kept.ts` writes them, silence `null`.
The seed's pages (decision 050) are pages of these kinds under `seed/` in their folders, their `source` the words `cell-universe seed` and its version; its performances' `source` is the score each performs (decision 105).
An instrument of cells (decision 105) is a page of `engine: cells` whose block is a fragment (an `id:`), its signature's optional parameters its knobs; a kit's block is a collection.

### `bundle`

| Key                            | Value                                                                                                                                                                                                                                                                                                          |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `layout`                       | how its slots are laid out, a name a driver defines: `circuit-tracks/pack`, `circuit-tracks/project`; `multitrack`, its `tracks` recordings a channel each and `master` the device's own mix                                                                                                                   |
| `slots`                        | a map from what the slots hold (`samples`, `patches`, `projects`) to a list, a link per slot from 0, `null` an empty slot                                                                                                                                                                                      |
| `mix`                          | version 6's, a multitrack's: `gain` (dB, the master's) and `tracks`, a map per track in the order of its slots: `gain` (dB), `pan` (−1 left to 1 right), `mute` and `solo` (true or false); bounced into a stereo recording whose `source` is the bundle                                                       |
| `format`, `attachment`, `hash` | its native file, when it has one: a Circuit Tracks project's `.ncs`                                                                                                                                                                                                                                            |
| `device`                       | a snapshot's: a link to the device it was read from                                                                                                                                                                                                                                                            |
| `taken`                        | a snapshot's: when it was read, a quoted ISO 8601 time                                                                                                                                                                                                                                                         |
| `placements`                   | a snapshot's slots by the device's own address: a list, each a map: `slot` (as text, required), `item` (the hash of what was read), `name` (the device's), `crc` (the device's own checksum of what the slot holds, as text, where the device reports one: a slot whose `crc` is unchanged holds what it held) |
| `until`                        | a snapshot's (decision 087): when its device was last seen holding the same, a quoted ISO 8601 time; absent, only at `taken`                                                                                                                                                                                   |
| `parameters`                   | a snapshot's (decision 087): its device's parameters' values as its state knew them, read, heard, sent or said (decision 074), a map from a parameter's id to a number                                                                                                                                         |

A bundle with a `device` and a `taken` is a **snapshot**: what the device held from `taken` until `until`, including what the library doesn't hold yet (a placement with no `item` is a slot whose contents weren't pulled).
What a device holds now is its latest snapshot; its snapshots in order are its history, each what changed from the one before (decision 087).
`until` and `parameters` are keys a reader keeps without reading, so they are version 6's, not a new version.
Slots matter where a device refers by number: a Circuit Tracks project plays the pack's patches and samples by their slots.
A Circuit Tracks' pack files are placed as `packs/<pack>/<part>/<number>` (`packs/03/projects/08`), its pages' numbers counted from 1, and a Circuit Hacks own-synth patch kept is a `data` page whose `format` is `circuit-hacks-patch` (decision 225).

### `crate`

| Key       | Value                                                                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `members` | a list of links, in its order                                                                                                                                |
| `order`   | optional: the order it keeps as pages join, `title`, `kind`, `length` or `added` (the newest first); absent, its order is the owner's by hand (decision 026) |

### `device`

| Key        | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `driver`   | the driver that speaks to it, required: `ep-133`, `circuit-tracks`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `port`     | the MIDI port's name it answers on, as discovery found it, or as its owner said; absent for a device described by hand that is on none here (decision 213)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `audio`    | the name its audio ports share, when it is an audio interface, as discovery found it from the browser's labels (decision 046); never the browser's id for it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `firmware` | the firmware release it runs, `<line>@<version>` (`te-ep-133@2.5.1`), as the person said or its driver last read (decision 077); absent, its driver's own release is assumed. What it can do is its driver's fold, a release its driver doesn't know shown as taken for its own                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `controls` | optional: its controls named by the owner, a list, each a map: `name`, `part` (optional), `channel` (1–16), and one of `cc` (0–127), `cc14` (its MSB, 0–31), `note` (0–127), `nrpn` or `rpn` (`"msb:lsb"`, each 0–127), or `program`, `bend` or `pressure` as `true`; a learned `part` names its channel before a driver's (decision 027); an optional `impact`, what it does to the device as the owner says (`read`, `trigger`, `toggle`, `parameter`, `persistent`, `destructive`, `transformative` or `experimental`; none is `experimental`, decision 073); from version 17 ([decision 212](decisions/212-a-device-page-is-a-layer-over-its-driver.md)), for a `cc` or an `nrpn` on a `part`: `when`, the program it stands for (a number from 1, or a map of `program` and `bank`), `min` and `max` (0–127), `reads` (a map: `from` and `to`, the numbers its ends read as, `unit` and `step`) and `values` (a list, each `name`, `from` and an optional `to`), a value in no range being its number |
| `jacks`    | version 17's (decision 212), optional: its sockets as the owner names them, over its driver's of the same `id`, a list, each a map: `label`, an optional `id` (the label's words with dashes where absent), `connector`, `in` and `out` (each `midi`, `audio` or `clock`, or a list of them), `channels` (of sound, 1–64), `usb` (`true`) and `thru` (the `id` of the jack whose signal it passes on)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `parts`    | version 17's, optional: its channels as the owner names them, over its driver's of the same `id`, a list, each a map: `id` or `name` or both, `channel` (1–16; needed for one its driver doesn't have), `plays` (`keys` or `pads`), `notes` (a list, each `note`, 0–127, and `name`: its pads) and `out` (the `id` of the jack it is heard on, the first with sound where absent)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `programs` | version 17's, optional: names of its programs, a list, each a map: `part`, `program` (1–128), `name` and an optional `bank` (0–127, as CC 0 sends it)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `roles`    | optional: what it does, as the person said, where its driver doesn't show it ([decision 102](decisions/102-a-device-has-roles.md)): a list of `synthesizer`, `sampler`, `acoustic` (the instruments, making sound from events), `sequencer`, `effect`, `mixer`, `interface`, `recorder`, `control` and `visual`, each once; a role its driver shows is never written, and a reader passes by a role it doesn't know                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `midi`     | optional: how MIDI is sent to it ([decision 106](decisions/106-the-matrix-whole-keys-outputs-profiles-and-the-clock-heard-back.md), webmidi's device profile), a map: `drums` (a list, each `gm`, the General MIDI drum's note, and `note`, the note it is sent as), `bend` (its pitch-bend range in semitones, 1 to 96), `mpe` (the first and last channel MPE rotates over) and `latency` (ms its clock is sent early, 0 to 1000); each passed by where it can't be read                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

A device page of driver `local` is this computer's own page ([decision 167](decisions/167-this-computer-is-the-first-device.md)): optional, kept from its Manage page as `devices/this-computer.md`, its notes, roles said and tags shared by every machine the library is on; a setup still names the computer `computer`, whichever machine the app runs on, never this page's path. With none, the app draws one. Where there are several, the first by name is read.

An entry of `jacks`, `parts`, `programs` or `controls` that can't be read is passed by and kept as written; of two that name the same thing the first stands.

### `repository`

A place outside the library that holds pages, spoken to by an adapter as a device is by its driver ([decision 040](decisions/040-repositories.md), [repositories.md](repositories.md)); a kind of version 3, which a library of version 2 is told to upgrade for.

| Key        | Value                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `adapter`  | the code that speaks to it, required: `folder` (a folder on this computer, the desktop mirror of decision 015), `cells` (yggi/cells at a tag)    |
| `address`  | where it is, words: a folder's name, a URL, a package at a tag                                                                                   |
| `mode`     | how its pages come in: `remote` (read where they are, the default), `pull` (copied home), `push` (written there from home) or `sync` (both ways) |
| `access`   | what the person grants: `read` (the default) or `write`                                                                                          |
| `editable` | optional: the paths under which it may be written, where the rest may not (`[pieces/]`)                                                          |
| `scope`    | optional: the part of the library it takes (`cells/`); read and shown on its page, nothing acts on it yet                                        |
| `lists`    | optional: the kinds of its pages that stand in the app's lists though only read (`[instrument]`), over its adapter's; `[]` none (decision 044)   |

A page may be written only where all three allow it: the adapter (it writes at all, and the store's own word on the page), the grant (`access`, `editable`), and what the page is (one an adapter made from what is no page is read-only).
**No credential is ever a key**: a key named like one (`token`, `password`, `secret`, `key`, `apiKey` and the like) is a problem, since a credential is kept in the browser and a library that syncs or is shared must carry none.
The folder that mirrors the library is a repository of adapter `folder` and mode `sync`, its `address` the folder's name.
cells is a repository of adapter `cells` and mode `remote`, its `address` a tag, `github:yggi/cells#v0.35.1`.
A remote repository's pages are named under its page (`repositories/cells/fragments/bass/01-root-bass`), and a link to one is the repository's to resolve, never named as a page the library lacks.

### `setup`

What is plugged in and how it is wired ([decision 048](decisions/048-setups.md)); a kind of version 4, which a library of version 3 is told to upgrade for.

| Key        | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `devices`  | the devices it expects, a list of links                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `cables`   | version 15's ([decision 209](decisions/209-cables-with-plugs-format-15.md)): how the person cabled them, a list, each a map: `from` and `to` (a plug, or a list of them, a splitter's), `signal` (`audio`, `midi` or `clock`, a clock's pulses on a sync jack; a cable of any other signal is passed by, so a later version's don't stop a setup reading) and an optional `note`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `routes`   | versions 4 to 14's, still read beside `cables`: a list, each a map: `from` and `to` (a link to a device, or `computer`, the computer the app runs on), `signal`, and optional `out` and `in` (the jacks it leaves and enters, in words), `channels` and `note`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `places`   | optional: where the person kept its graph's nodes, a list, each a map: `node` (a link to a device, or `computer`) and `x` and `y`; a reader that doesn't know the key passes it by, and one that can't read a place passes that place by                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `modes`    | optional: the mode a device's jack is used in where it isn't its first (decision 055), a list, each a map: `device` (a link to a device), `jack` and `mode` (the ids its driver gives them); a reader that doesn't know the key passes it by, and one that can't read an entry, or a mode its jack doesn't have, passes that entry by                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `clock`    | optional: the clock it runs on ([decision 080](decisions/080-the-clock-followed-led-sent-and-kept-on-a-setup.md)), a map: `leader` (a link to a device, or `computer`), `followers` (a list of links, the leader not among them) and `tempo` (quarter notes a minute, 20 to 300, the leader's when it is the computer); a reader that doesn't know the key passes it by, and one that can't read the leader passes the clock by                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `loads`    | optional: what each device loads when the setup is applied ([decision 074](decisions/074-a-devices-state-is-its-parameters-with-provenance.md)), a list, each a map: `device` (a link to a device), an optional `part` (the part whose set `slot` recalls, where a device recalls one on each of several, the Circuit Tracks' `synth1` and `synth2`), and `slot` (a number: its own stored set, recalled by the parameter its driver says recalls, the L6max's scene from 0 for A) or `preset` (a link to a page whose `parameters` set the driver's parameters by id, or a page the driver loads whole into the `part`, a Circuit Tracks patch into a synth) or both, the slot first; a reader that doesn't know the key passes it by, and one that can't read an entry passes that entry by                                                                                                 |
| `parts`    | optional, version 8's: its live parts, played while the app runs on it (below)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `mix`      | optional, version 8's: its parts' strips and the main chain (below)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `patch`    | optional, version 7's, still read beside `parts`: where this computer passes what a device plays ([decision 095](decisions/095-this-computer-leads-a-run-and-routes-midi-through-webmidis-matrix.md), webmidi's crossings), a list, each a map: `from` (a link to the device whose MIDI comes in, or `computer`, what is played on this computer's keys), `to` (a link to the device it is passed to) and `channel` (1 to 16, 0 as played, or a list of channels to send it on each; absent, as played); `to` may be a page of cells, an instrument or a processor its notes go into, and `from` a processor, a chain followed into an instrument, into a page the channel the one its notes are taken from ([decision 133](decisions/133-a-setups-patch-chains-through-pages-of-cells.md)); a reader that doesn't know the key passes it by, and one that can't read a crossing passes it by |
| `controls` | optional: a controller's controls bound to instruments' knobs ([decision 129](decisions/129-a-setups-controls-turn-instruments-knobs.md)), a list, each a map: `from` (a link to the device the control change comes from), `channel` (1 to 16), `cc` (0 to 119), `to` (a link to an instrument's page, or a device's), an optional `voice` (the device's voice, `synth2`) and `knob` (a knob's name), or from version 11 in place of those three `slot` (1 to 64), a slot of the front panel, turning whatever stands there ([decision 190](decisions/190-the-stage-as-a-rack-and-a-ministage.md)); while the app runs on the setup the control turns that knob wherever the instrument plays; a reader that doesn't know the key passes it by, and one that can't read a control, or finds a control or a knob bound twice, passes that one by                                              |
| `base`     | optional: the setup it is a layer on ([decision 168](decisions/168-setups-in-layers-with-absences-and-ranges.md)), a link: everything that one says, then this page's own over it, each key by its rule (`devices`, `routes`, `patch`, `controls`, `absent`, `ranges`, `places`, `modes` and `loads` gathered by their key, this page's in the base's place; `clock` this page's where it gives one); at most 8 setups under a page; a reader that doesn't know the key passes it by, and one that can't follow it reads the page alone                                                                                                                                                                                                                                                                                                                                                       |
| `absent`   | optional: what must not be there (decision 168), a list, each a map: `device` (a link to a device that must not be plugged in) or `cable` (a map of `from`, `to` and `signal`, a cable that must not be heard; `route` before version 15); a reader that doesn't know the key passes it by, and one that can't read an entry passes that entry by                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `ranges`   | optional: the values its devices are kept in while the app runs on it (decision 168, #234), a list, each a map: `device` (a link), then `parameter` (its driver's id) with `min` or `max` or both, or `between` (two links to presets: each parameter both set, between their values), and `act` (`warn`, or `limit`, held where this browser switched the setup's limits on, decision 169, a warning elsewhere); a reader that doesn't know the key passes it by, and one that can't read an entry passes that entry by                                                                                                                                                                                                                                                                                                                                                                      |
| `changes`  | optional, version 14's: its changes to other pages ([decision 201](decisions/201-open-changes-kept-on-a-page-or-as-a-layer.md)), a list, each a map: `page` (a link), `of` (what of it: `its stage`, its play's values; `its mix`), `path` (keys and indices joined by `.`), `value` (what it is while the setup is loaded; absent, taken away) and `was` (what it was under it when kept, so a page moved since is said); read over the page while the setup is loaded, the page left as saved; one that can't be read passed by                                                                                                                                                                                                                                                                                                                                                             |
| `stage`    | optional, version 14's: the plays it arms when loaded (decision 201), a list of links; what they need (devices plugged in, a device's sound back to this computer) is read from them, never written; written `layers` and `set` from version 16 (below)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `layers`   | version 16's, for `base` and `stage` ([decision 210](decisions/210-layer-pages-values-by-address.md)): what stands under it, a list of links, bottom first, the later winning and the page's own over all: a setup, everything it says, as `base`; a `layer`, its values; a play, armed as `stage`; a device or a repository is none, and said                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `set`      | version 16's, for `changes` (decision 210): the values it sets on other pages by their addresses, as a layer's `set`; `null` takes one away; one on a device is sent after its `loads`, when it is loaded, and never before                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `was`      | optional, beside `set`: by the same addresses, what each value was under it when kept, so a page moved since is said                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

What links a device to the computer over USB is derived and never written: its driver's USB jack in its mode ([decision 053](decisions/053-jacks-bundles-and-modes.md)), else MIDI both ways by its `port` and audio both ways where it is an audio interface; a check's outcome is the session's, never written.
A plug is an address: `[[devices/ep-133#output]]`, a link to the device's page with the jack past the `#`, by the id its driver gives it; `[[devices/ep-133]]` where no jack is said, `computer` (or `computer#usb`) for the computer the app runs on.
Words no jack is named by stay the person's, any of `%[]|#` in them written as on the web (`%23`), and the cable is drawn from the first jack that carries its signal.
Past the link stand the channels an audio cable takes there, where not all of the jack's: `/1`, or `/1+2` ([decision 127](decisions/127-a-routes-channels.md)); several out into one in are summed, one out into several in is the same signal on each, as many each to its own.
A side of one plug against several goes to each of them, and as many against as many each to its own; other numbers can't be read.
Plugs at one socket are written as one cable, and every reader reads them the same as one entry a pair.

```yaml
kind: setup
title: Studio
devices: ['[[devices/circuit-tracks]]', '[[devices/ep-133]]', '[[devices/scarlett-2i2-usb]]']
cables:
  - from: '[[devices/ep-133#output]]'
    to: '[[devices/circuit-tracks#inputs]]'
    signal: audio
  - from: ['[[devices/circuit-tracks#outputs]]', '[[devices/circuit-tracks#headphones]]/1']
    to: '[[devices/scarlett-2i2-usb#inputs]]'
    signal: audio
places:
  - node: computer
    x: 720
    y: -46
  - node: '[[devices/circuit-tracks]]'
    x: 0
    y: 120
modes:
  - device: '[[devices/circuit-tracks]]'
    jack: midi-thru
    mode: duplicate
clock:
  leader: computer
  followers: ['[[devices/circuit-tracks]]', '[[devices/ep-133]]']
  tempo: 96
loads:
  - device: '[[devices/livetrak-l6max]]'
    slot: 1
    preset: '[[processors/podcast]]'
patch:
  - from: '[[devices/keystep]]'
    to: '[[devices/circuit-tracks]]'
    channel: 1
```

### `chain`

Events, then an instrument, then audio, each step optional but the instrument.
A chain is written whole where it is used (a map, **inline**), or as a page of kind `chain` named by a link; the keys are the same.

A **feature** (each of `events` and `audio`, a mix's `main`, a play's own `events`) is a link to a processor's page, or, from version 9, a map ([decision 186](decisions/186-format-9-stages-with-their-own-values.md)): `page` (that link) or `engine` (an engine of this computer's by its id, `transpose`, `arpeggiator`, `step-sequencer`, `autochord`, with no page), and `values`, what its parameters are set to where it is used, by name, over its page's `parameters` and its engine's defaults (a name one word, or several where a piece's cell has several controls, `in lpf`); and from version 11 `panel: true` where its controls stand on the front panel ([decision 190](decisions/190-the-stage-as-a-rack-and-a-ministage.md)), drawn there in the order the notes go through the play and numbered as slots a controller learned turns.
A feature of `events` may also be a **group** (version 12, [decision 193](decisions/193-groups-a-split-its-parts-and-a-join.md)): notes split into parts, each through features of its own, and made one again.

```yaml
events:
  - split: { engine: arrange, values: { by: range, at: [60] } }
    parts:
      - {}
      - events: ['[[processors/seed/arpeggiator]]']
    join: { engine: merge, values: { same: once, atOnce: all } }
```

(drawn on fewer lines here than the page writes it, whose maps are blocks)

| Key     | Value                                                                                                                                                                                                                                                                                                                                              |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `split` | `engine: arrange` and its `values`: `by`, one of `range` (by key), `velocity`, `drum` or `copy` (every note to every part); `at`, for `range` and `velocity` where each part but the first begins, rising, one fewer than the parts; `drums`, for `drum` the keys each part but the last takes, a list each. A note no part names goes to the last |
| `parts` | 2 to 8 maps, each its `events`, up to 3 features, a group among them again at most 4 deep; an empty map passes its notes as they are                                                                                                                                                                                                               |
| `join`  | `engine: merge` and its `values`: `same`, `once` (a key parts strike together is struck once; struck again while it sounds, it starts anew) or `both`; `atOnce`, `all` or `newest` (one note at a time, the highest of those struck together)                                                                                                      |

A feature of `audio`, a mix's `main` or a group of parts' `audio` may be a group of sound, split by a Crossover and made one by a Mixer:

```yaml
audio:
  - split: { engine: crossover, values: { by: frequency, at: [200, 2500] } }
    parts:
      - audio: ['[[processors/seed/compressor]]']
      - level: 0.8
      - { pan: 0.2, audio: ['[[processors/seed/tape-echo]]'] }
    join: { engine: mixer }
```

Its `by` is `frequency` (2 to 4 bands), `sides` (a middle and sides), `channels` (a left and a right), the two of them 2 parts, or `copy` (2 to 8, the whole sound to each); `at`, for `frequency` alone, where each band but the first begins, in Hz, 40 to 16000, rising, a third of an octave apart at least.
Each of its parts is a map of its `audio`, up to 3 features, a group among them again at most 4 deep, and its strip on the Mixer, `level`, `pan`, `mute` and `solo`, as a mix's.

A group that can't be read, with one part or another split, is passed by as any feature is.
Merge stands on its own too, `engine: merge`, over the one part that reaches it.
A processor's page of engine `arrange` is a group to start from: its split's values its `parameters`, its `parts` and `join` beside them; put in a play from the pick window it is copied into the chain, linked from a chain it plays as its page has it.
A group of sound has pages the same way, `stream: audio`: of engine `crossover`, its split's values its `parameters`, its `parts` and `join` beside them, or of engine `mixer`, its `parts` alone, each a copy of the sound. In a chain both are a Crossover, a Mixer's `by: copy`.

The transposition is such a feature, `engine: transpose` with `semitones` (−48 to 48) and `drums` (`keep`, a part of drums left on its keys, or `move`): no key of its own anywhere.

| Key          | Value                                                                                                                                                                                                                                                      |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `events`     | optional: up to 3 links to processors of events (`stream: events`), in order, the events going through each before the instrument; those run here first, one of cells last ([decision 183](decisions/183-one-event-processor-contract-chains-of-three.md)) |
| `instrument` | what the events sound on, a map (below); or, instead of it, `layers`                                                                                                                                                                                       |
| `layers`     | 2 to 8 chains, each a link to a chain or a chain inline, each getting the same events: a stack, or a split where their processors keep apart what each takes; a layer may hold layers, at most 4 deep                                                      |
| `split`      | optional, version 12's, beside `layers`: who of them gets which notes, `engine: arrange` and its `values` (`by` and `at` or `drums`, as a group's below), a layer a part of it; absent, every layer gets them all; on a layer's own layers passed by       |
| `level`      | optional, a layer's: its level in its stack, 0 to 1; absent, 1 (version 9)                                                                                                                                                                                 |
| `audio`      | optional: up to 3 links to processors of audio (`stream: audio`), in order, after the instrument, where its audio reaches this computer ([decision 180](decisions/180-audio-played-live-through-a-processor-of-cells.md))                                  |

An **instrument** is a map:

| Key         | Value                                                                                                                                                          |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `to`        | a link to an instrument's page (an instrument of cells, a synth's patch), a link to a device, or `computer`, this computer's own synth (version 7's `browser`) |
| `voice`     | a device's: the voice its driver names (`synth2`, [decision 068](decisions/068-where-notes-are-heard-by-device.md)); absent, the notes go out on `channel`     |
| `channel`   | a device's without a voice: 1 to 16, 0 as played, or a list to send each on; absent, as played (version 7's crossing's `channel`)                              |
| `transpose` | version 8's: semitones of its own, drums kept on their keys; version 9 writes it as its chain's last event feature, here only where the chain has no room      |
| `knobs`     | optional: an instrument of cells' or a device's voice's knobs, each a share from 0 to 1 by name (decisions 105 and 117)                                        |
| `chosen`    | optional: a device's voice's choices, each a choice as the device labels it by name, a number where the label is one (decision 119)                            |

A fourth processor in a step, a ninth layer, a fifth level of layers, a loop of chain pages, and a processor of cells followed by one that runs here are problems: said, and the chain plays without what they name.

```yaml
kind: chain
title: Piano through the autochord
events: ['[[processors/seed/autochord-c-major]]']
instrument:
  to: '[[instruments/piano]]'
  knobs:
    tone: 0.4
```

### A part, in a play or a setup

A named slot where events become sound: a score's part, or a live one.
A play's and a setup's `parts` are lists of maps:

| Key      | Value                                                                                                                                                                                                                                           |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `part`   | a score's part, its track's notes on a channel (`track:channel`, decision 069); and, or                                                                                                                                                         |
| `from`   | a live one's source: a link to a device whose MIDI comes in, or `computer`, what is played on this computer's keys and pads (decision 182); both, a controller played into a score's part (version 9); or                                       |
| `audio`  | an audio part's input (version 9), a map: `recording` (a link to a recording), `input` (this computer's audio input, 1 and up, or a pair) or `after` (another part's name: its audio before its strip); its chain is its `audio` features alone |
| `score`  | optional, a play's score parts: a link to the score the part is of, where it isn't the play's `source` (an accompaniment's)                                                                                                                     |
| `name`   | optional: its name in the mix, unique in its page; absent, its `part`, or its `from`'s page name, or `computer`                                                                                                                                 |
| `chain`  | what fills it: a link to a chain, or a chain inline                                                                                                                                                                                             |
| `sweeps` | optional, a score part's: its instrument's knobs moved over time, each by name a `step` (`64n`) and `values`, a share a step (decision 124); on layers passed by                                                                                |

A part with no `chain` is silent, unless it has both a `part` and a `from`: then it is a controller played into the part of that name, on the chain that part's other entry gives it, any number of them ([decision 202](decisions/202-inputs-of-a-part.md)); two parts may share a source, each a strip.
A live part whose chain is another's and whose name is that one's with ` + 2`, ` + 3` and so on is a further input of it, shown with it as one part.

### A mix, in a play or a setup

Where chains end, a map; a play's holds its parts' strips, a setup's its parts' strips and the main chain.

| Key       | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `strips`  | optional: a list, each a map: `part` (a part's name), `level` (0 to 1, 1 as played), `pan` (-1 to 1, 0 the middle), `mute` and `solo` (true or false); and from version 13, in a play, `sends`, a map of how much of the part goes to each shared effect, by the effect's name, 0 to 1 (a name no effect has is passed by); a part with none as played; where a chain's audio stays in hardware, its level and pan are not applied (the strip says so) and `mute` and `solo` hold back its notes |
| `groups`  | optional, version 12's, a play's: its parts mixed among themselves first (a drum bus), a list, each a map: `name`, no other group's nor part's; `parts`, 2 to 8 names of parts or of other groups, each in one group alone, at most 4 deep; `level`, `pan`, `mute` and `solo`, its own strip; `audio`, up to 3 features between its parts and that strip; one that isn't so is passed by, its parts back in the mix                                                                              |
| `effects` | optional, version 13's, a play's: up to 4 effects its parts share ([decision 197](decisions/197-sends-in-plays.md)), a list, each a map: `name`, up to 40 characters, no other effect's; `audio`, 1 to 3 features, what the parts send it goes through; `level`, `pan` and `mute`, how it comes back into the mix; one with no feature is passed by                                                                                                                                              |
| `main`    | a setup's and, from version 9, a play's: up to 3 features of audio, in order, on everything this computer plays before its outputs                                                                                                                                                                                                                                                                                                                                                               |

```yaml
mix:
  strips:
    - { part: '1:9', level: 0.8 }
    - part: '1:1'
      sends: { Echo: 0.4 }
  effects:
    - name: Echo
      audio:
        - page: '[[processors/seed/tape-echo]]'
          values: { dry: 0 }
      level: 0.8
  groups:
    - name: Drum bus
      parts: ['1:9', '2:9']
      audio: ['[[processors/seed/compressor]]']
      level: 0.9
```

### `play`

A layer that has `parts` (version 16, [decision 210](decisions/210-layer-pages-values-by-address.md)), `kind: play` before; either is read, and called a play.

What `perform` runs: its parts, each through its chain, into the mix, on one clock.
A performance is a play whose parts are a score's; an audition is one whose instrument is pinned and whose part is `computer`; an audition with accompaniment adds a score's parts beside it.

| Key         | Value                                                                                                                                               |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `source`    | optional: a link to the score its parts are of (decision 105's `source`); absent, its parts are live or name their own                              |
| `parts`     | its parts                                                                                                                                           |
| `mix`       | optional: its strips                                                                                                                                |
| `setup`     | optional: a link to the setup it is played with (decision 129); any where absent                                                                    |
| `events`    | optional, version 9's: up to 3 features of events after the score, before it is split: each part's notes through them, then its own chain's         |
| `transpose` | version 8's: semitones, the whole play's, drums kept on their keys, -48 to 48; version 9 writes it as the first of `events`                         |
| `tempo`     | 1 as written, 0.25 to 4: the score's face, which its transport sets                                                                                 |
| `swing`     | 0.5 straight, to 0.75: the score's face, as `tempo`                                                                                                 |
| `loop`      | true or false                                                                                                                                       |
| `outputs`   | optional, version 9's: where its audio goes, a list of `computer` (this computer's chosen output) or links to devices whose audio inputs it reaches |

```yaml
kind: layer
title: Groove, performed
tags: [performance]
source: '[[scores/groove]]'
setup: '[[setups/studio]]'
tempo: 1
swing: 0.55
loop: true
events:
  - engine: transpose
    values:
      semitones: -2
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

#### A setup's parts and mix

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

### `layer`

Values laid over other pages while it is on; the pages stay as they are ([decision 210](decisions/210-layer-pages-values-by-address.md)).
Version 16's: this reader takes one in a library of version 15 too, and nothing but the seed writes one before a library is upgraded.
A layer with `parts` is a play (`play` above), and may have a `set` too, its values set while a setup arms it.

| Key   | Value                                                                                                       |
| ----- | ----------------------------------------------------------------------------------------------------------- |
| `set` | a map, each key an **address** and each value what it is set to; a key that is no address is a problem said |

An address is a link to the page the value is set on, a dot, and the place in that page: `"[[devices/l6max]].level-1"`, on a device its parameter by its driver's id, whose own dots are kept.
On a play it is a voice by its part, `parts.bass.knobs.cutoff` (its name, else its track and channel, `parts.1:2`; its second voice `parts.bass/2`), or a key of its own, `tempo`, `mix.strips.0.level`; a voice by its place in the list, `voicings.0.knobs.cutoff`, is read too, and written where the play has no page to name its parts; on a bundle its mix, `mix.tracks.0.gain`.
It is quoted, the one quoted key the subset of YAML has, since a plain key can't start with `[`; a page that is moved takes its addresses with it.

```yaml
kind: layer
title: Podcast
tags: [device-preset, zoom-livetrak-l6max]
set:
  '[[devices/l6max]].level-1': 96
  '[[devices/l6max]].aux-1-1': 32
```

A **device preset** is a layer tagged `device-preset` (the L6max's mixer's, `mixer-preset`) over one device's page, its driver's id among its tags; it can be sent to another device of that driver, and a layer not tagged so sets only the devices it names.
Until version 16 it is written as a `processor` page with `parameters`; either is read.

An **audition** is a layer below the instrument or processor it is of, its name that page's and `/audition`: how that page is heard as it opens (`src/core/format/audition.ts`).
Beside `set`, its knobs at the page's addresses (each a share from 0 to 1), it has `over`, a link to the score it is heard over or runs over; `with`, its accompaniment, a map of `voice` (a target's id) and `score` (a link); `along: true`, the accompaniment alone heard; and `level`, 0 to 1, absent at 1.
It is moved, copied and deleted with the page above it.
Until version 16 it is written as that page's `audition:` key; either is read, the page first.

A **draft** is a layer below the page it is of, its name that page's and `/draft`: what is changed there and not saved ([decision 211](decisions/211-a-draft-is-a-page.md), `src/core/format/draft.ts`).
Its `set` holds values on that page, `was` what each was; the app writes it as the page is changed, lays it over the page as it opens, and deletes it once nothing is open.

```yaml
kind: layer
title: Audition of Saw bass
over: '[[scores/seed/bassline]]'
level: 0.8
set:
  '[[instruments/saw-bass]].cutoff': 0.6
```

## Identity

- An item or a bundle with an attachment is identified by `hash`, and a recording by its `recipe` too: two pages with the same hash and the same recipe are one item, kept twice; an edit, the same file with a recipe of its own and `source` the page it edits, is another item ([decision 019](decisions/019-edits-on-a-clone.md)).
- A cells page is identified by cells' `e3:` identity, computed by cells and never stored (cells decision 106).
- The hash is SHA-256 of the attachment's bytes, as written; a rendition is a derived file and is never a page.
- A folder or file whose name begins with a dot is not the library's: readers skip it. `.renditions/` is cell-universe's cache of renditions ([decision 010](decisions/010-renditions.md)) `.peaks/` its cache of recordings' waveform peaks ([decision 030](decisions/030-peaks-are-kept-beside-the-library.md)) and `.heads/` its cache of the first second of recipes only their whole can give ([decision 121](decisions/121-a-recordings-head-plays-at-once.md)), each deletable at any time; a SilverBullet space opened on the library may need them in its ignore list. `.history/` is the one that is the library's own ([decision 176](decisions/176-the-librarys-history-kept-in-history.md)): its history, a JSON line a change or a moment in a file a month (`2026-12.jsonl`), synced with a folder mirror, never read as pages.

## From version 16

From version 16 to 17 the library page alone changes: no page of version 16 does ([decision 212](decisions/212-a-device-page-is-a-layer-over-its-driver.md)).
Version 16 passes by a device's `jacks`, `parts` and `programs`, but writes its whole `controls` anew as one is named, without the keys it doesn't know, which is why it is a version.

## From version 15

`migrateLibrary` writes a library of version 15 as version 16 ([decision 210](decisions/210-layer-pages-values-by-address.md)), each page in place, so links hold:

- **A device preset** (a `processor` tagged `device-preset` or `mixer-preset`) becomes a `layer`, its `parameters` values in `set` on the device its `source` names, else on the library's one device of its driver; one whose device can't be told stays as it is, and is read as before.
- **A setup's** `base` and `stage` become `layers`, its `changes` its `set`, with `was` beside it; a voice by its place in a play becomes one by its part.
- **An audition** leaves its page for one below it; where a page that is no layer has that name already, it stays where it is.
- **A play** changes its `kind` to `layer`, and has `parts` even where it had none.
- Nothing else is touched. Until it is upgraded a library keeps its version, and its pages are written as that version writes them.

Version 15 reads a layer and a play written as one, but writes a preset, a setup's layers and an audition in its own ways, which is why it is a version.

## From version 14

`migrateLibrary` writes a library of version 14 as version 15 by its library page and its setups: each one's `routes` become its `cables`, a jack by its driver's id where the app knows the driver and by its words where not, the channels past each plug, and an absence's `route` a `cable`.
A route that can't be read, or carries a signal this reader doesn't know, stays in `routes` as it was.
Until it is upgraded a library keeps its version, and its setups are written with `routes`.

## From version 13

`migrateLibrary` writes a library of version 13 as version 14 writes it by its library page alone: no page of version 13 changes.
Version 14 adds a setup's changes to other pages and the plays it arms; a reader of version 13 writes a setup whole from what it reads, so it would drop both, which is why it is a version.

## From version 12

`migrateLibrary` writes a library of version 12 as version 13 by its library page alone: no page of version 12 changes.
Version 13 adds a play's shared effects and what its strips send them; a reader of version 12 writes a play whole from what it reads, so it would drop both, which is why it is a version.

## From version 11

`migrateLibrary` writes a library of version 11 as version 12 by its library page alone: no page of version 11 changes.
Version 12 adds a group among a chain's events; a reader of version 11 passes a group by and writes a play whole from what it reads, so it would drop its parts, which is why it is a version.

## From version 10

From version 10 to 11 the library page alone changes too: no page of version 10 does.
Version 11 adds a feature's `panel: true` and a setup control's `slot`; a reader of version 10 writes a play or a setup whole from what it reads, so it would drop both, which is why it is a version.

## From version 9

`migrateLibrary` writes a library of version 9 as version 10 (decision 188):

- **A page of the arpeggiator or the step sequencer** (`kind: processor`, `engine: arpeggiator` or `step-sequencer`) is written in place as a page of cells, `engine: cells`, `stream: events`, its piece cells' own Arpeggiator or Sequencer set to its parameters, each a `free()` its features may set; what it plays is the same, note for note. Its name, title, tags and prose stay, so every link to it holds. The autochord's pages stay as they are: cells' Chords plays from a score, not yet from the keys held.
- **A transposition** (`engine: transpose`, its `semitones`, in a play's, a setup's or a chain's `events`) becomes a feature of the seed's Transpose page, `page: "[[processors/seed/transpose]]"`, its `values` `shift` (and `drums: move` where it moved them).
- A feature of audio may name a device's page: its sound sent out of the audio interface it is patched to and back in, its `values` its `program` (decision 004: the one thing its driver may send it).
- Nothing else is touched; a library of version 8 or before is written as version 9 first, then as 10.

Version 10 reads version 9's pages as they are; version 9 knows no Transpose page nor a device as a feature of audio, which is why it is a version.

## From version 8

`migrateLibrary` writes a library of version 8 as version 9 (decision 186):

- **A play's `transpose`** becomes the first of its own `events`, `engine: transpose` with its `semitones`; a play of 0 drops the key.
- **An instrument's `transpose`**, in a play's, a setup's or a chain's page, becomes the last of its chain's `events` where the chain has fewer than 3; where it has 3, it stays on the instrument, which version 9 still reads.
- Nothing else is touched; a library of version 7 or before is written as version 8 first, then as 9.

Version 9 reads version 8's pages as they are; version 8 passes a feature written as a map by, so a page the app writes in version 9 plays without its values there, which is why it is a version.

## From version 7

`migrateLibrary` writes a library of version 7 as version 8, the first migration since version 1 to rewrite pages other than the library's:

- **A performance** (a processor of engine `perform`) becomes a `play`: `engine` and `stream` dropped, `parameters`' `transpose`, `tempo`, `swing`, `loop` and `setup` lifted to the page.
- **Its voices** become parts, one for each distinct `part`, in the order first met: a part with one voice has that voice's chain; a part with several has `layers`, a chain each, in order.
- **A voice's chain**: its `through` the chain's `events`; its `to` the instrument's (`devices/circuit-tracks#synth2` as `to: '[[devices/circuit-tracks]]'` and `voice: synth2`, a page as its link, `browser` as `computer`); its `transpose`, `knobs` and `chosen` the instrument's; its `sweeps` the part's.
- **A setup's patch** becomes its parts: each crossing whose `from` is a device or `computer` is followed through the processors it reaches (decision 133) until a device or a page of cells that isn't a processor of events; the processors are the chain's `events`, the end its instrument, the crossing's `channel` the instrument's. A crossing not reached from a device or `computer` is kept in `patch`, which version 8 still reads beside `parts`.
- A setup with a `base` (decision 168) is migrated on its own; parts are gathered across layers by `from` and `name` as `patch` was.
- Nothing else is touched; pages are rewritten in place, so links hold, and the change is one the person can undo.

Version 7 reads version 8's pages too (a play, a chain, a setup's parts and mix), and version 8 version 7's (a performance's `parameters`, a setup's `patch`): the app writes version 8 whether or not the library is upgraded yet, and upgrading rewrites what is left.
A `chain` or a `play` in a library before version 7 is a problem, which says to upgrade.

## From versions 2 to 6

Version 3 is version 2 with the repository's kind, version 4 version 3 with the setup's, version 5 version 4 with a recipe's `effect`, version 6 version 5 with a recipe's curves and envelope and a bundle's `mix`, and version 7 version 6 with a recipe's `channels` and `pan`: `migrateLibrary` writes the library's page's `format` and touches no other page.
A recipe's `effect` in a library before version 5 is a problem, which says to upgrade, as are its curves, its envelope and a bundle's `mix` before version 6, and its `channels` and `pan` before version 7; a setup is read in version 4 and after.

## From version 1

`migrateLibrary` writes a library of version 1 as version 7, a line or two a page (a list of links is rewritten whole):

| Version 1               | Version 2                                                                    |
| ----------------------- | ---------------------------------------------------------------------------- |
| `sample`                | `recording`                                                                  |
| `patch`                 | `instrument`                                                                 |
| `config`, its `scheme`  | `data`, its `format`                                                         |
| `project`               | `bundle`, with `layout: circuit-tracks/project` for a Circuit Tracks project |
| `set` with `slots`      | `bundle`                                                                     |
| `set` without           | `crate`                                                                      |
| `snapshot`              | `bundle` (with its `device` and `taken`)                                     |
| `created`               | `added`                                                                      |
| a page's name in a link | its quoted wiki link                                                         |
| the library's `name`    | its `title`                                                                  |

## Versions

The format's version is the number after `cell-universe/` on the library's page.
A change a reader of the version before would misread is a new version, with a migration that writes it.
A key added that a reader keeps without reading is not a new version.
