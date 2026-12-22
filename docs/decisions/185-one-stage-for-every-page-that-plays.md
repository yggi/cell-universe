# 185 · One stage for every page that plays

**Date:** 2026-12-19 · **Status:** accepted, steps 1 to 5 built (the owner, 2026-12-19: "a shared core and overhaul of score, instrument and processor pages … one perform-engine and ui for all purposes. everything sits at its place"; on the proposal: "we keep 'part' (if there are multiple), chained shells as recommended, open issue for doing it cells. go ahead") · Builds on [069](069-a-score-performed-part-by-part.md), [160](160-an-instrument-is-played-on-one-widget-its-audition-a-duet.md), [180](180-audio-played-live-through-a-processor-of-cells.md), [183](183-one-event-processor-contract-chains-of-three.md) and [184](184-parts-chains-and-the-mix.md)

## Context

Decision 184 keeps what plays sound as one model, a play: parts, each filled by a chain (up to 3 event processors, an instrument or layers, up to 3 audio processors), ending in a mix and a main chain. The app still runs it as six players (a performance's voicings, the audition's duet, keys by hand, a setup's live chains, audio through a processor, the main chain), a chain's audio stages are kept but not played, and five views draw it (`Performer`, `PlayPanel`, `ProcessorView`, `AudioThrough`, `InstrumentPanel`), each with its own way of drawing a knob.

## Decision

1. **One stage on every page that plays**, in one order: the page's head; a transport (play and pause, loop, tempo, swing, a time bar); the score as a mini roll (a tap moves the playhead; expanded, an Edit toggle edits its notes); a lane a part (its input, its events, its instrument or layers, its audio, its level), the selected lane open; the mix (the main chain, the outputs); this computer's keys or pads on the selected lane, for the visit only.
2. **A page says what it puts on its stage**, as it declares blocks: a score its parts on their suggested voices, the score pinned; an instrument one lane into it from the keys, no score (one that suits offered); an event processor one lane through it into a suggested instrument, the keys in, a score optional; an audio processor one audio lane (a recording, a live input, another part's output) through it.
3. **One engine**: `perform` plays a play as written, its audio stages too; the other players move onto it. A part with audio stages runs its instrument and its processors in shells of their own chained by Web Audio, as the main chain is (route A); doing it inside one piece of cells is yggi/cells#1214.
4. **One face for every stage** (step 1, built): a stage's parameters as data (`src/core/perform/face.ts`: a range, a choice or a flag, with its value, where it rests, whether a load moves it; a step sequencer's steps as a widget), from what already declares them: an event processor's parameters (183), an instrument of cells' knobs (105), a device voice's knobs and choices (117, 119), a processor of audio's `free()`s (180). One card draws them (`src/app/stage/Face.svelte`): a range a cell-ui knob with its name and reading, a few short choices side by side and more in a list, a flag a switch, the steps a row, each its semitones or a rest, an accent marked.
5. **Words**: "part" stays (184), said on screen where there are several; a lane is only its row.

## Step 1, as built

- An event processor's page draws its face in place of its table of parameters: a knob kept on its page's `parameters` once the hand lets go (or 700 ms after keys turn it), a choice, a flag or its steps at once, with an Undo; only what differs from the processor's defaults is written. The step sequencer's steps and accents are edited there for the first time.
- An instrument of cells' knobs, a performance's voices' knobs and a device voice's choices, and a processor of audio's controls are drawn by the same card; their learn, sweep and take-off buttons beside each.
- The end-to-end runs turn a knob by its keys (a cell-ui knob is no range input): `tools/seed/e2e.mjs`, `tools/through/e2e.mjs`.

## Step 2, as built

- One transport (`src/app/stage/Transport.svelte`): Play and Stop, **Pause** (stopped where it is, Play going on from there, decision 143's start), the take, Loop, the tempo and the swing, the transposition beside them, and a **time bar**: where it plays, read each frame from the one playback, where Play starts it while it rests, moved to seek. It replaces the performer's own row and its readhead.
- The score's mini roll is touched where it is (cell-ui's `Expand live`): a tap moves where it plays, and plays from there at once where it plays; its badge opens it large, where Edit notes is the toggle it was.
- A processor's page draws the same, its result being a score.

## Step 3, as built

- A play's rig (`src/core/perform/rig.ts`, `rigOf`): a lane a voicing, its part, its event processors in order (`eventsOfVoicing`: its `events` where it names several, else its `through`), its instrument and its audio processors, and what stands in a lane's way said once: more than 3 processors of events (the first 3 play), one not in the library or no processor of events (the part plays without it), audio processors (kept, not played until step 7).
- A performance runs a part through every processor of events of its chain in turn, each over what the one before gave, where it ran only the first; a processor that can't run is left out with a warning, where it stopped the play. A part through any processor plays from its notes, not the score's text.
- Layers stay a voicing each, cells' voices one piece, as before; the event snapshots unmoved. The duet of an instrument's page and the keys played by hand move onto the rig with their pages (step 6).

## Step 4, as built

- The performer is the stage (`src/app/stage/Stage.svelte`), on a score's page and a kept play's (whose page still only finds its score): under the transport, a lane a part in columns as its notes go, under one row of heads: the part (played or not, chosen), its input (its notes in the score; this computer's keys while it is chosen, not kept), its processors of events, its instruments, its processors of audio, its strip (level, mute, solo, its meter as it plays).
- A part's processors of events are its lane's: each a card linking its page, taken off by its ×, up to 3 added in order (`withEvents` in `rig.ts`), the same on each of its voices; a voice added takes them, a voice's instrument changed keeps them and its audio. This browser keeps them with the last performance played.
- Its processors of audio and a play's main chain are drawn as kept, not played (step 7); the mix's row shows each part's level into the main chain, out on the output this computer plays.
- The part chosen opens under its line as before: its pan, each voice's transposition and knobs, a voice added.
- [A score's page](185/step-4-score.png), [a kept play](185/step-4-kept-play.png).

## Step 6, as built

- An instrument's audition (decision 160) stands on the stage: its lead a lane per part on the instrument, its accompaniment's beside it on the voice chosen for it, each pinned (`auditionStage` in `src/core/perform/duet.ts`; the stage's `seed`, `pinned` and `own`). The page still chooses what it plays over, the accompaniment and its voice, and Play along (the lead's lane off, its keys lit); the stage's transport plays it, and its lanes take processors of events and a level as a score's do.
- The pinned lanes show their voice locked; the instrument's own knobs stay on its page, kept on its lanes as turned there.
- The transposition's modes (ASAP, Next bar, Next loop, Once, decision 160) are on every stage's transport, a score's too: heard in place where it plays, else played again.
- A change that can't be heard in place is played again from where it plays, at its next bar, what plays going on until then; never from its start (the owner's ask of 2026-12-22).
- Its keys or pads stand under the stage. The head's Hear plays the stage as it stands; Keep as a play and Keep in a setup keep it so.
- Nothing of an instrument's stage is kept in this browser but what the page keeps (what it plays over, its accompaniment, its knobs): a lane's processor or level lasts the visit.
- An event processor's page: the score it runs over stands on the stage, each pitched part's lane through the processor on the voice that suits it, the roll drawing what comes out (`ScoreView`'s `heard` and `seed`); Save as a score keeps that result as before.
- A lane's keys (this computer's, on the part chosen) go through its first processor of events where its instrument is of cells, as its notes do: the processor's own piece over the keys held (an engine's the piece its parameters write).
- The arpeggiator has a **Latch**: its harmony read without `gaps` (cells' decision 120), so the chord before a rest plays on; played by hand, the chord held plays on once its keys are let go, till a new one is struck, the notes it holds said under the keys.
- [An instrument of cells](185/step-6-instrument.png), [a device's voice with drums under it](185/step-6-device-voice.png), [an event processor's page](185/step-6-processor.png).

## Step 7, as built: audio after an instrument

- A part's processors of audio play after its instrument (route A, `src/app/audio-chain.ts`): a part on an instrument of cells with any leaves the play's piece for a shell of its own, each processor on one more, its sound played into the first and each into the next; started before the play's piece and held back on a delay till what it plays at a second is heard when the play's does, so the play keeps one clock (at most `LANE_HOLD_MOST`, 4 s). A part on a device or this browser plays without them, and says so.
- A play's own main chain plays: what it plays on this computer goes through it, then on into a setup's main chain where one runs (`playChain`, the setup's main chain on the same code).
- On the stage, a lane's Audio takes up to 3 processors of audio written in cells (`+ audio`), each a card taken off by its ×, and the mix's row its main chain the same.
- A part with processors of audio plays from its notes, not from its score's text (decision 154): its line can't leave the text's piece yet.
- A processor of audio's controls are set where it is used (decision 186's values, by its cell's name, `freeKeyOf`): each card on a part's sound, an audio part's or the main chain opens them as a face; they are set as its chain starts, and moved on it as it plays (`moveStage`, no compile).
- A play's audio parts play (`src/core/perform/audio-parts.ts`, `src/app/audio-parts.svelte.ts`): a recording decoded and started at the play's start (where it starts in it, coming round where the play loops), or this computer's input as it comes; each through its processors of audio and, past them, its strip (level, pan, muted where it is or another part is soloed) into the play's main chain. A play of audio parts alone plays. One after another chain's output (`after`) isn't played yet, and says so; a render leaves them out.
- On the stage an audio part is a lane after the score's parts: what it plays (a recording a second long or more, at most 200 listed, or the input: which of this computer's inputs chosen in this browser by its label, never on the play, as the output is; `audio-input.svelte.ts`), its Audio, its level, M and S; `+ audio part` adds one (`Audio 1`, `Audio 2`), its × takes it and its strip off.
- A play's outputs play (`src/app/play-outputs.ts`): while it plays, what it plays on this computer is heard on the first of them that is here (an audio interface plugged in, by its page; `computer` the app's own choice), in place of the output chosen for the app (`output.hold`), and back when it stops. Everything this computer plays goes through one context, so a play is heard on one output, and says so where it names more; a submix for each is the owner's follow-up. On the stage the mix's row chooses it (`Its output`), where an interface is plugged in.
- An audio part's lane meters what comes in and what its chain plays out as it plays (a peak over 8192 frames, read every 100 ms), and how late it is heard through its chain.
- A processor of audio's page is the stage (`src/app/AudioProcessorStage.svelte`, in place of decision 180's `AudioThrough`): one audio lane, `Through`, a recording (the first a second long or more) or this computer's input through it, over 4 bars of silence looped (`silentScore`); no transposition where there are no notes. Its controls are its card's, moved as it plays.
- A lane's instrument says what it is and its first 3 values (`cells · cutoff 0.60 · echo 0.30`), a card of audio its first 3 values where it is used, as the mockups drew them.
- [A part through the tape echo](185/step-7-lane-audio.png), [an audio part through it](185/step-7-audio-part.png), [the tape echo's page](185/step-7-audio-processor.png).

## Step 8, as built: a setup's live stage, and the owner's notes on the pictures

- A play's live parts are lanes (`src/core/perform/live-parts.ts`): this computer's keys or a controller (its input, a chip), its processors of events, the instrument it plays into (a device's channel named where no voice is chosen), `live` for its level; `+ event part` adds one (`Live 1`, `Live 2`), its × takes it off. They run as decision 184's `along` runs them.
- A setup's live stage (`src/app/setups/SetupStage.svelte`, under its Patch, before its main chain): the stage over its live parts with no transport, no audio parts and no mix's row (its main chain keeps its own block); a change is written on the setup's `parts` at once, with an Undo (`setups.partsChanged`), and run again where the app runs on it. A device's Use › Setup was already the stage (`PlayPanel`, step 6).
- The transposition is no control of its own (decision 186 made it a stage): a `Transpose` card among the play's own processors of events (`Every part`, `The score` where there is one part), with its modes (ASAP, Next bar, Next loop, Once), and on a lane's Events, a control a voice since voices may differ; each added from `+ processor`, taken off by its × (back to 0).
- A column no lane uses (Events, Audio) is shut to a narrow strip down the lanes, `+ event processor` or `+ audio processor`, which opens it; it shuts again only when the page is opened anew.
- A processor's controls are on its card's face, opened by its settings button.
- The page's subject (the processor a processor's page plays through) is lit on its card and has no ×: taken off only once the play is kept as one of its own.
- A stage a page starts from its defaults (the page's kept performance, else its default; the audition's lanes; the processor's lane) says when it was changed and not kept: `Save as a play` where the page can keep one (an instrument's, a score's below), and `Revert`; the tree marks the page `●` while it is. A stage with no transport keeps each change at once, so says nothing.
- The lanes read as one grid: a part's instruments are cards in its Instrument column, the chosen part's open on their faces with `+ voice` under them; its pan joins its level, M and S in Mix; the column last worked in (a click or a key's focus, never a press, so nothing moves under the pointer) is widened for every lane. The play's own processors are a row only once there is one (`+ processor on every part` below the lanes before). A fader per output in Mix waits for a submix per output. [A score as a grid](185/step-8-grid.png).
- Each column head has its icon, and a shut column is its icon alone; each lane has a `+` beside its name that adds a processor of events, a voice or a processor of audio, opening a shut column by what it adds. A strip is a standing fader for its level and a knob for its pan, tinted in its part's colour, on every lane mixed here.
- Limits: the tree's mark is set once the page's stage has been opened in this visit; a processor's page has no `Save as a play` yet (a play needs a score to write on).
- [A score: transpositions as cards, the audio column shut](185/step-8-score.png), [a setup's live stage](185/step-8-setup.png), [the tape echo's page, its card lit and kept](185/step-8-audio-processor.png).

## The rest, in order

5. Built as [decision 186](186-format-9-stages-with-their-own-values.md): format 9, the five additions, stages set where they are used, the transposition a stage, a play's own chain; then cells for every score, [decision 187](187-cells-for-every-score.md).
6. Instrument and event processor pages on the stage, the duet and the keys by hand run by the rig; the arpeggiator's latch and the notes it holds. Built (above); an instrument page's own key choices (note for note, through the arpeggiator) and the duet's live parts are still its own, not its lanes'.
7. Audio on the stage: audio stages played (route A), strips as gains, a play's main chain and outputs, audio parts; the audio processor's page on it. Built: a part's processors of audio, a play's main chain, its audio parts and its output (above); and the audio processor's page on it. Left to step 8, a setup's live stage: `+ input` and `+ an event part` (a controller's live part, run by `along` today); and an output picked as chips with `+ output` waits for a submix per output.
8. A setup's live stage and a device's Use › Setup on the same view. Built (above), with the owner's notes on step 7's pictures: the transposition a card, empty columns shut, a page's subject kept, a change from its defaults said and marked in the tree.

Follow-ups named by the owner: a send (a lane fed by another chain's output), an equalizer.

## Pictures

Proposed, drawn with cell-ui's own components (the scratch page kept outside the repository, in the project's files):

- [A score](185/score.png), [an instrument](185/instrument.png), [an event processor](185/event-processor.png), [an audio processor](185/audio-processor.png), [a play built out](185/built-out.png).

## Gaps

1. The arpeggiator declares no latch, and nothing reads back the notes it holds.
2. A layer has no level of its own; a play has no main chain or outputs (step 5).
3. Route A costs a shell and its ring for each audio processor (yggi/cells#1214).
4. A knob turned on an event processor's page is kept on the page at once (with an Undo), not held for the visit as an instrument's knobs are; step 6 decides which a stage does.
