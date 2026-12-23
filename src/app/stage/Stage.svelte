<script lang="ts">
  // A score performed (decision 069), all of it in one place: play and stop, the loop, a tempo, a swing and the whole
  // moved by an interval; each part on as many voices as the person adds (a device's voice, an instrument of cells', this
  // browser), each voice moved by semitones of its own; the output the rendered ones are heard on; and the performance
  // kept as a page, a kept one recalled or changed to this. What a score's page was last performed as is kept in this
  // browser. Changed while it plays, it plays again as changed. A voice on an instrument of cells shows its knobs (its
  // signature's shares, decision 105), and the voices of cells render to a recording, whole.
  import {
    ARRANGE_STAGE,
    CROSSOVER_STAGE,
    MIXER_PICK,
    MERGE_STAGE,
    isAudioStage,
    sameSplit,
    soundGroupOf,
    soundGroupValues,
    soundGroupWords,
    soundGroupOfPage,
    soundGroupPicked,
    soundGroupTitle,
    isItem,
    isSoundEngine,
    type SoundGroup,
    TRANSPOSE_STEPS,
    barSecondsOf,
    nextBarAt,
    type ChangeKind,
    activityOf,
    changesSaid,
    performanceChangeLabel,
    groupOf,
    groupOfPage,
    groupValues,
    mergeRulesOf,
    newGroup,
    notesOfPart,
    bpm,
    intervalName,
    performanceOf,
    samePerformance,
    stageChanges,
    scorePartsOf,
    stripOf,
    withStrip,
    anySoloed,
    silentIn,
    stripName,
    mixEffectsOf,
    mixGroupsOf,
    renameEffect,
    sendsOf,
    withEffectAudio,
    withEffectStrip,
    withSend,
    withoutEffect,
    groupHigh,
    groupsInward,
    partsInGroup,
    putInGroup,
    renameGroup,
    withGroupAudio,
    withGroupStrip,
    withMix,
    withoutGroup,
    settledSplits,
    voiceSplitOf,
    withVoiceSplit,
    splitVoicesBy,
    drumWords,
    takesWords,
    audioInWords,
    audioPartsOf,
    withAudioParts,
    livePartsOf,
    liveColumnsOf,
    liveEntriesOf,
    liveInputsOf,
    withLiveInputs,
    partInputsOf,
    withPartInputs,
    withScoreInput,
    withoutScoreInput,
    scoreRemovable,
    scoreInputId,
    partOfInput,
    inputOfPage,
    type PartInput,
    withLiveParts,
    livePartName,
    livePartOf,
    liveTargetOf,
    withLiveEvents,
    withLiveTarget,
    COMPUTER,
    type PlayPart,
    type AudioPart,
    type ItemPage,
    type StageValues,
    onPanel,
    withPanel,
    slotOfControl,
    slotTarget,
    type MidiFile,
    type Performance,
    type ScorePart,
    fieldScope,
    indexOf,
    pageCandidate,
    playScope,
    sourceOfPage,
    type Candidate,
    type Scope,
  } from '../../core';
  import { addInSlot } from '../../core/perform/use-in-play';
  import { PickButton, type PickPlace, type PickRow } from '../../ui/pick';
  import { ChangesBar, type KeepWay } from '../../ui/changes';
  import { listPick, pageChoice, picked, pickHere, searchOf, voiceCandidate, type ListChoice } from '../pick.svelte';
  import { untrack, type Snippet } from 'svelte';
  import { FrontPanel, PanelModule, Transpose, Dot, Meter, Segmented, TabList } from '@yggi/cell-ui/ui';
  import { timed, type TransposeMode } from '../player';
  import Icon from '../Icon.svelte';
  import type { IconName } from '../icons';
  import OutputPicker from '../OutputPicker.svelte';
  import { clocks } from '../clock.svelte';
  import { transportOf, type Knob } from '../../core/cells/perform';
  import { withClick } from '../../core/cells/player';
  import { panelOfPage } from '../../web/cells/client';
  import { Keys } from '@yggi/cell-ui/widgets';
  import { groupHex } from '@yggi/cell-ui/dsp';
  import { along, rehearsed } from '../chains.svelte';
  import { liveSteps, partSteps, stepRecording } from '../step-recording.svelte';
  import { hands } from '../hands.svelte';
  import { playClock } from '../play-clock';
  import { withStageValues } from '../../core/cells/events';
  import { sequenceOf } from '../../core/cells/sequence';
  import { heardOver } from '../../core/cells/sequencer';
  import { playedByOf } from '../../core/perform/play-rules';
  import SequencerFace from './SequencerFace.svelte';
  import SequencerGlance from './SequencerGlance.svelte';
  import KeysGlance from './KeysGlance.svelte';
  import { insideKey, Insides, type Passing } from './insides.svelte';
  import { handsThrough, handsVoiceOf, partInputs, Struck } from '../part-inputs.svelte';
  import { devices } from '../devices.svelte';
  import {
    armed,
    keepPerformance,
    lastPerformance,
    pageDefault,
    openPerformance,
    perform,
    performancesOf,
    playsLive,
    liveLevels,
    reloadLive,
    renderPerformance,
    renderTake,
    savePerformance,
    fromItsText,
    takes,
    sweepsOfTake,
    tempoLive,
    turnLive,
    voicesLive,
    mixLive,
    updatePerformance,
    runAlong,
    suggestionsFor,
    transposeLive,
    disruptionWhile,
    voiceFor,
    type ScoreText,
  } from '../perform.svelte';
  import { knobLearn } from '../knob-learn.svelte';
  import Face from './Face.svelte';
  import CrossoverFace from './CrossoverFace.svelte';
  import GroupFace from './GroupFace.svelte';
  import MergeFace from './MergeFace.svelte';
  import MixRoute from './MixRoute.svelte';
  import MixStrip from './MixStrip.svelte';
  import SplitFace from './SplitFace.svelte';
  import Transport from './Transport.svelte';
  import { freeFace, freeKeyOf, freeValue, readoutOf, type Face as FaceOf, type FaceParam } from '../../core/perform/face';
  import { controlName, latest, voicesTurned } from '../../core/perform/learn';
  import { setupReadiness } from '../../core/perform/readiness';
  import { setups } from '../setups.svelte';
  import { playAsSaved } from '../item/hearing.svelte';
  import { overlaid, pathOfText, valueAt as valueAtPath, valueWords, apply as applyChanges, diff as diffOf } from '../../core/changes';
  import { hardwareRouteOf, isDeviceStage } from '../hardware-stage';
  import { channelsSet } from '../drivers/channels';
  import { session } from '../session.svelte';
  import type { SetupControl, SetupPage, DevicePage, ProgramSelect } from '../../core';
  import { driverOf, programsOf, programWords } from '../../core';
  import { knobMessages, restingChoice, sixteenthMs, waitFor, type DeviceKnob } from '../../core/perform/device-knobs';
  import { TRANSPOSE_STAGE, choiceOf, shiftedBy, type Choice, type Sweep, type Voicing } from '../../core/perform/performance';
  import { playback } from '../playback.svelte';
  import TargetPicker from '../TargetPicker.svelte';
  import { chosen, targets as declared, type AuditionTarget } from '../targets.svelte';
  import { isAudioProcessor, isEventProcessor } from '../auditions.svelte';
  import { CHAIN_MOST, audioControls, chainPlays, chainTexts, eventControls, sequencerText, moveStage, revalueStage, stageTap } from '../audio-chain';
  import type { Control } from '@yggi/cells/edit';
  import { OWN_OUTPUT, playOutputs } from '../play-outputs';
  import { audioInput } from '../audio-input.svelte';
  import { audioMeters } from '../audio-parts.svelte';
  import { drafts } from '../drafts.svelte';
  import { stagesNow } from '../stage-now.svelte';
  import { measurable } from '../suggest.svelte';
  import { lengthOf } from '../kinds';
  import { everyPage, pageNamed } from '../remotes.svelte';
  import { pageHref, route, viewOf } from '../route.svelte';
  import { STAGE_MOST, engineOfStage } from '../../core/format/play';
  import { KEY_NAMES, eventEngineOf } from '../../core/events/processors';
  import { eventsOfPart, eventsOfVoicing, withEvents } from '../../core/perform/rig';
  import { backOf, needsOf, pageVerdict } from '../../core/perform/stage-model';
  import { busyOf, seamOf } from './graph/seams.svelte';
  import { traffic } from '../traffic.svelte';
  import { audioColumn, stageColumns, liveColumn } from '../../core/perform/groups';
  import { stageGraphOf, type ChainPlace, type GraphNode, type GraphPart, type GraphVoice, type StageGraphIn } from '../../core/perform/stage-graph';
  import { keepText, keptText } from '../kept';
  import { MediaQuery } from 'svelte/reactivity';
  import StageGraph from './graph/StageGraph.svelte';

  /** A part's meter, in dB below full scale at its empty end: its voices' peak as cells' taps read it. */
  const METER_FLOOR = 48;

  let {
    file,
    key,
    title,
    page,
    preset,
    performance = $bindable(),
    from = $bindable(0),
    duration = 0,
    text,
    selected = $bindable(),
    seed,
    pinned = {},
    keys = true,
    own,
    transport: hasTransport = true,
    audioLanes = true,
    master = audioLanes,
    subject,
    onsave,
    saveLabel = 'Save as a play',
    changed = false,
    onrevert,
    score,
    panel,
    mini = false,
    input,
    onpin,
  }: {
    file: MidiFile;
    /** Who plays it, for the one playback. */
    key: string;
    title: string;
    /** The score's page, where there is one: what was last performed is kept by it, and performances kept of it. */
    page?: ItemPage;
    /** A kept performance this one starts from, and is kept back into. */
    preset?: ItemPage;
    /** As it stands, for the view around it (the roll's notes moved, its keys on the first voice). */
    performance?: Performance;
    /** Seconds into it, as played, where Play starts it (decision 143); 0 from the top. */
    from?: number;
    /** Its length as played, in seconds: the time bar's. */
    duration?: number;
    /** The score's text of cells: its own, or a MIDI score's cells player; played as it is where its parts allow (decisions 154, 187). */
    text?: ScoreText;
    /** The part chosen (its id): highlighted, its voices and knobs open, its keys below, a note added into it. */
    selected?: string;
    /**
     * What it starts as, where the page it stands on says (decision 185 step 6: an instrument's page, its audition):
     * then nothing of it is kept in this browser, the page keeps what it needs.
     */
    seed?: Performance;
    /** The parts whose instrument the page it stands on chooses, by part id: the voice each plays on, shown locked. */
    pinned?: Readonly<Record<string, string>>;
    /** Whether this computer's keys stand under it, on the part chosen; false where the page draws its own. */
    keys?: boolean;
    /** The voice the page it stands on is (an instrument's): its knobs drawn by the page, not again on its lanes. */
    own?: string;
    /** Whether it has a transport of its own; false where what it plays runs with something else (a setup's live parts). */
    transport?: boolean;
    /** Whether it has audio of its own: audio parts and the mix's row (a setup's live parts are events alone, its main chain a block of its own). */
    audioLanes?: boolean;
    /** Whether it has the mixer's Master row, its main chain, where it has no audio lanes (a setup's live parts: its main chain on everything this computer plays). */
    master?: boolean;
    /** The page it stands on, where that is a stage of its own (a processor's): its card lit and kept, till it is saved as a play. */
    subject?: string;
    /** The score's own row, its roll, at the top of the rack (decision 190 step 2: the score page holds the stage). */
    score?: Snippet | undefined;
    /** The page's own face on its front panel, where the page draws it (an instrument's, decision 190): a module of its own, named by `name`. */
    panel?: { readonly name: string; readonly face: Snippet } | undefined;
    /**
     * A ministage (decision 190 step 3): an instrument's or a processor's page auditioning its subject, only the rows that
     * apply or hold something, no graph, no parts or chains added beside it, its output alone below.
     */
    mini?: boolean;
    /** What a part's input cell holds where the page chooses it (a ministage's score or keys), in place of its notes' chip. */
    input?: Snippet<[ScorePart]> | undefined;
    /** A pinned voice chosen in its row where the page pins it (a ministage's accompaniment), by part id. */
    onpin?: ((part: string, to: string) => void) | undefined;
    /** Keeps it, where the page it stands on can (an instrument's audition): offered once it is changed from its defaults. */
    onsave?: () => void;
    /** What Save says (a ministage keeps its audition on its page, decision 190 step 4); "Save as a play" where absent. */
    saveLabel?: string;
    /** Changed on the page beyond the stage (what a ministage is heard over, its knobs), not kept yet. */
    changed?: boolean;
    /** Revert taken further by the page: its own choices back to what it keeps. */
    onrevert?: () => void;
  } = $props();

  const parts = $derived(scorePartsOf(file));
  const targets = $derived(declared());
  // (what the loaded setup's layer says of this page's stage read over it, decision 201: the page itself stays as saved)
  const layerOf = (name: string | undefined, p: Performance): Performance => (name && !seed ? overlaid(p, setups.layered(), name, 'its stage') : p);
  const start = (): Performance => {
    if (seed) return seed;
    if (preset) return layerOf(subject ?? page?.name ?? preset.name, performanceOf(preset.meta));
    const name = page?.name ?? key;
    const last = lastPerformance(name, scorePartsOf(file));
    return samePerformance(last, pageDefault(name, scorePartsOf(file))) ? layerOf(subject ?? page?.name, last) : last;
  };
  let perf = $state<Performance>(start());
  $effect(() => void (performance = perf));
  let problem = $state('');
  let naming = $state('');

  const playing = $derived(playback.playing(key));
  // what a change disrupts while it plays (the owner's ask of 2026-12-22): marked before it is touched, where it is played
  // again from its next bar rather than heard in place
  const again = (k: ChangeKind) => playing && disruptionWhile(key, k) === 'bar';
  const AGAIN_WORDS: Record<ChangeKind, string> = {
    knob: 'a voice’s knobs',
    voices: 'its voices',
    events: 'processors of events',
    audio: 'processors of audio',
    mix: 'the mix',
    tempo: 'the tempo',
    transpose: 'the transposition',
    score: 'the score',
    click: 'the click',
  };
  // what sounds, part by part, lit on its rows and its cards as it plays (the stage plan's step 5): its notes from the
  // score at the readhead, read each frame; its sound from its voices' levels, as its mix's meter reads them
  const activity = $derived.by(() =>
    activityOf(timed(file, perf.tempo, perf.swing).map((n, i) => ({ part: `${file.notes[i]!.track}:${file.notes[i]!.channel}`, start: n.at, end: n.at + n.length }))),
  );
  let notesOn = $state.raw<ReadonlySet<string>>(new Set());
  $effect(() => {
    if (!playing) return void (notesOn.size && (notesOn = new Set()));
    const act = activity;
    let id = 0;
    const step = () => {
      const t = playback.at();
      const on = t === undefined ? new Set<string>() : act(t);
      if (on.size !== notesOn.size || [...on].some((x) => !notesOn.has(x))) notesOn = on;
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  });
  /** Whether a voicing's sound is heard now: its level over a whisper, where its level is read (a voice of cells). */
  const soundOf = (i: number) => liveLevels.key === key && (liveLevels.of[i] ?? 0) > 0.02;
  /** Whether a part sounds now: by its voices' levels where they are read, else by its notes. */
  const partSounds = (part: string, voicings: readonly number[]) =>
    playing && (voicings.some((i) => liveLevels.key === key && (liveLevels.of[i] ?? -1) >= 0) ? voicings.some(soundOf) : notesOn.has(part));
  const againAt = $derived((Object.keys(AGAIN_WORDS) as ChangeKind[]).filter((k) => k !== 'score' && (k !== 'click' || !!text) && again(k)));
  const busy = $derived(playback.preparing === key);
  const kept = $derived(page ? performancesOf(page.name) : []);
  // what the page starts it as, nothing changed here (decision 185 step 8): changed, it offers Save and Revert, and is
  // marked on the stage and on the page's row in the tree
  /** What the page itself keeps, under no layer. */
  const ownDefaults = $derived(seed ?? (preset ? performanceOf(preset.meta) : pageDefault(page?.name ?? key, scorePartsOf(file))));
  const defaults = $derived(layerOf(subject ?? page?.name ?? preset?.name, ownDefaults));
  // (a layer loaded or let go of while nothing is changed here: the stage follows it)
  let defaultsWere: Performance | undefined;
  $effect.pre(() => {
    const d = defaults;
    untrack(() => {
      if (defaultsWere && !samePerformance(d, defaultsWere) && samePerformance(perf, defaultsWere)) perf = settledSplits(d);
      defaultsWere = d;
    });
  });
  /** The loaded layer's changes to this stage. */
  const layerHere = $derived.by(() => {
    const name = subject ?? page?.name ?? preset?.name;
    return name && !seed ? setups.layered().filter((c) => c.page === name && c.of === 'its stage') : [];
  });
  /** The loaded layer's changes to this stage the page says otherwise of since they were kept (decision 201): the layer's heard, the page's offered. */
  const layerConflicts = $derived.by(() => {
    const name = subject ?? page?.name ?? preset?.name;
    if (!name || seed) return [];
    return setups
      .layered()
      .filter((c) => c.page === name && c.of === 'its stage' && c.was !== undefined)
      .filter((c) => JSON.stringify(valueAtPath(ownDefaults, pathOfText(c.path))) !== JSON.stringify(c.was));
  });
  const changedHere = $derived(changed || !samePerformance(perf, defaults));
  /** Each place that changed from what the page starts it as, marked where it stands (the owner's ask, 2026-12-22). */
  const changes = $derived(changedHere ? stageChanges(perf, defaults) : new Set<string>());
  const moved = (k: string) => changes.has(k);
  /** Its open changes, said in its changes bar, those its transport must start again for marked as waiting. */
  const openChanges = $derived(
    changesSaid(changes, { part: (id) => parts.find((x) => x.id === id)?.label ?? id, page: (n) => titleOf(n) }).map((c) => ({
      id: c.id,
      label: c.label,
      detail: c.detail,
      waits: waiting && (waitingFor.has(c.kind) || again(c.kind)),
    })),
  );
  const marked = $derived(subject ?? page?.name ?? preset?.name);
  /** A change's path as the kind of change it is, for whether it waits for Restart. */
  const kindAt = (head: unknown): ChangeKind =>
    head === 'tempo' || head === 'swing' || head === 'loop'
      ? 'tempo'
      : head === 'transpose'
        ? 'transpose'
        : head === 'mix' || head === 'splits'
          ? 'mix'
          : head === 'events' || head === 'eventValues'
            ? 'events'
            : 'voices';
  // its draft (decision 201): what the page starts it as and what it plays as now, read by the tree's mark and the open changes
  $effect(() => {
    if (!marked || !hasTransport) return;
    const at = `${marked}#its stage`;
    if (!changedHere) return void drafts.say(at, undefined);
    const now = $state.snapshot(perf) as Performance;
    const was = $state.snapshot(defaults) as Performance;
    const names = { part: (id: string) => parts.find((x) => x.id === id)?.label ?? id, page: (n: string) => titleOf(n) };
    const on = preset;
    const own = $state.snapshot(ownDefaults) as Performance;
    drafts.say(at, {
      page: marked,
      title: titleOf(marked),
      kind: 'its stage',
      saved: was,
      now,
      label: (c) => performanceChangeLabel(c.path, now, was, names),
      waits: (c) => waiting && (waitingFor.has(kindAt(c.path[0])) || again(kindAt(c.path[0]))),
      set: (x) => set(x as Performance),
      ...(waiting ? { restart: () => playAgain() } : {}),
      // (kept on the page over what the page keeps, a layer's changes left in the layer)
      ...(on
        ? {
            write: (x: unknown) => void updatePerformance(on, on.source && 'page' in on.source ? on.source.page : key, applyChanges(own, diffOf('', was, x)) as Performance),
          }
        : {}),
    });
  });
  // (a stage the page seeds keeps nothing: its mark goes with it; a score's is kept in this browser, and so is its draft,
  // listed as it was while the page is closed)
  $effect(() => {
    const at = marked && `${marked}#its stage`;
    const seeded = !!seed;
    return () => {
      if (!at) return;
      if (seeded) drafts.say(at, undefined);
      else drafts.close(at);
    };
  });
  /** How the changes bar keeps them: as the page keeps them, as its preset, or as a performance of its own. */
  const keep = $derived.by((): KeepWay | undefined => {
    if (onsave) return { kind: 'here', label: saveLabel, onkeep: onsave };
    if (preset)
      return {
        kind: 'here',
        label: 'Keep as it plays now',
        onkeep: () => preset && void updatePerformance(preset, preset.source && 'page' in preset.source ? preset.source.page : key, perf),
      };
    if (page)
      return {
        kind: 'as',
        label: 'Keep this performance',
        placeholder: `${page.title}, performed`,
        field: 'The performance’s title',
        disabled: !perf.voicings.length,
        onkeep: (name) => void keepAs(name),
      };
    return undefined;
  });
  const revert = () => {
    set(defaults);
    onrevert?.();
  };

  function set(given: Performance) {
    // (a part's split fits the voices it has, whatever came or went)
    const next = settledSplits(given);
    perf = next;
    if (!preset && !seed) keepPerformance(page?.name ?? key, next);
    if (next.loop !== playback.loop && playing) playback.setLoop(next.loop);
  }
  const voicesOf = (part: ScorePart) => perf.voicings.map((v, i) => ({ v, i })).filter((x) => x.v.part === part.id);
  const targetOf = (id: string): AuditionTarget | undefined => targets.find((t) => t.id === id);
  function addVoice(part: ScorePart) {
    const mine = new Set(voicesOf(part).map((x) => x.v.to));
    // (a pinned part back on its page's instrument first)
    const first = (pinned[part.id] !== undefined ? targetOf(pinned[part.id]!) : undefined) ?? voiceFor(part, targets);
    // (a second voice of the same part: another of its kind, else this browser)
    const to =
      first && !mine.has(first.id)
        ? first
        : (targets.find((t) => !mine.has(t.id) && t.role !== 'passed' && (t.role === 'drums') === part.drums) ?? targets.find((t) => !mine.has(t.id)));
    // (a voice added to a part takes the part's processors of events: they are its lane's, decision 185)
    if (to) set(withEvents({ ...perf, voicings: [...perf.voicings, { part: part.id, to: to.id }] }, part.id, eventsOfPart(perf, part.id)));
  }
  const removeVoice = (i: number) => set({ ...perf, voicings: perf.voicings.filter((_, j) => j !== i) });
  // each part's strip in the mix (decision 184): its level and pan where this computer plays it, muted or soloed anywhere
  const strip = (part: ScorePart) => stripOf(perf, part.id);
  const setStrip = (part: ScorePart, change: Parameters<typeof withStrip>[2]) => set(withStrip(perf, part.id, change));
  /** Whether a part is heard through this computer (cells or this browser): its level and pan apply; a device's mix is its own. */
  const mixedHere = (part: ScorePart) => voicesOf(part).some(({ v }) => !!targetOf(v.to) && targetOf(v.to)!.kind !== 'midi');
  const soloed = $derived(anySoloed(perf));
  const changeVoice = (
    i: number,
    change: Partial<{
      to: string;
      transpose: number;
      knobs: Readonly<Record<string, number>>;
      chosen: Readonly<Record<string, Choice>>;
      sweeps: Readonly<Record<string, Sweep>>;
    }>,
  ) =>
    set({
      ...perf,
      voicings: perf.voicings.map((v, j) => {
        if (j !== i) return v;
        const to = change.to ?? v.to;
        const transpose = change.transpose ?? v.transpose;
        // (another instrument has another panel: its knobs start at its defaults)
        const knobs = to === v.to ? (change.knobs ?? v.knobs) : undefined;
        const chosen = to === v.to ? (change.chosen ?? v.chosen) : undefined;
        const sweeps = to === v.to ? (change.sweeps ?? v.sweeps) : undefined;
        return {
          part: v.part,
          to,
          ...(transpose ? { transpose } : {}),
          // (its processors of events and of audio stay as its voice changes: they are its lane's, #272, decision 185)
          ...(v.through ? { through: v.through } : {}),
          ...(v.events ? { events: v.events } : {}),
          ...(v.eventValues ? { eventValues: v.eventValues } : {}),
          ...(v.audio ? { audio: v.audio } : {}),
          ...(v.audioValues ? { audioValues: v.audioValues } : {}),
          ...(v.zone !== undefined ? { zone: v.zone } : {}),
          ...(v.splitAfter !== undefined ? { splitAfter: v.splitAfter } : {}),
          ...(v.layerLevel !== undefined ? { layerLevel: v.layerLevel } : {}),
          ...(knobs && Object.keys(knobs).length ? { knobs } : {}),
          ...(chosen && Object.keys(chosen).length ? { chosen } : {}),
          ...(sweeps && Object.keys(sweeps).length ? { sweeps } : {}),
        };
      }),
    });

  /** A part's processors of events set, on each of its voices (decision 185): its lane's events column. */
  const setEvents = (part: ScorePart, events: readonly string[]) => set(withEvents(perf, part.id, events));
  /** A page's title where the library has it, else its name. */
  const titleOf = (name: string) => {
    if (name === CROSSOVER_STAGE) return 'Crossover';
    const engine = engineOfStage(name);
    return engine !== undefined ? (eventEngineOf(engine)?.label ?? engine) : (pageNamed(name)?.title ?? name.split('/').pop() ?? name);
  };
  /** A stage of audio's title where it stands: a group's a Mixer where each of its parts is a copy. */
  const audioTitle = (where: string, n: number, name: string) => (name === CROSSOVER_STAGE ? soundGroupTitle(soundGroupOf(chainAt(where).values[n])) : titleOf(name));
  /** The play's own processors of events, run on every part before its own (decision 186), set anew. */
  const setOwnEvents = (events: readonly string[]) => {
    const { events: was, eventValues: values, ...rest } = perf;
    const keep = events.map((e) => values?.[(was ?? []).indexOf(e)]);
    set({ ...rest, ...(events.length ? { events: [...events] } : {}), ...(keep.some((x) => x) ? { eventValues: keep } : {}) });
  };
  /** A part's processors of audio, as its first voice keeps them (decision 184): played after its instrument (decision 185 step 7). */
  const audioOf = (part: ScorePart): readonly string[] => voicesOf(part)[0]?.v.audio ?? [];
  /** A part's processors of audio set anew, on each of its voices, their values kept by place where a stage stays. */
  const setAudio = (part: ScorePart, audio: readonly string[]) =>
    set({
      ...perf,
      voicings: perf.voicings.map((v) => {
        if (v.part !== part.id) return v;
        const { audio: was, audioValues: values, ...rest } = v;
        const keep = audio.map((a) => values?.[(was ?? []).indexOf(a)]);
        return { ...rest, ...(audio.length ? { audio: [...audio] } : {}), ...(keep.some((x) => x) ? { audioValues: keep } : {}) };
      }),
    });
  /** Its main chain set anew: what it plays on this computer through it, after the parts' strips. */
  const setMain = (main: readonly string[], values?: readonly (StageValues | undefined)[]) => {
    const was = perf.mix?.main ?? [];
    const keep = values ?? main.map((a) => perf.mix?.mainValues?.[was.indexOf(a)]);
    set(withMix(perf, { main: [...main], mainValues: [...keep] }));
  };
  /** The processors of audio a part or the main chain may go through: every one written in cells, by title. */
  const audioProcessors = $derived([
    ...everyPage()
      .filter((x): x is ItemPage => isAudioProcessor(x as ItemPage))
      .sort((a, b) => a.title.localeCompare(b.title)),
    // a device the setup the app runs on sends to and takes back from (the owner's ask of 2026-12-20): a pedal as a stage
    ...devices
      .pages()
      .filter((d) => !('why' in hardwareRouteOf(d.name, setups.loadedPage()?.routes ?? [])))
      .sort((a, b) => a.title.localeCompare(b.title)),
  ]);
  /** A device stage's programs, as its driver offers them (its first program parameter): what its card recalls as it starts. */
  const programsOfStage = (name: string): ProgramSelect | undefined => {
    const page = pageNamed(name);
    return page?.kind === 'device' ? programsOf(driverOf((page as DevicePage).driver)?.parameters ?? [], channelsSet(page as DevicePage))[0] : undefined;
  };

  /** The audio interfaces it may be heard on, and the one it is (its first output; this computer's own the app's choice). */
  const interfaces = $derived(playOutputs());
  const ownOutput = $derived((perf.outputs ?? []).find((o) => o !== OWN_OUTPUT) ?? '');
  const setOutput = (name: string) => {
    const { outputs: _, ...rest } = perf;
    set(name ? { ...rest, outputs: [name] } : rest);
  };
  /** Its live parts (decision 184): played from this computer's keys or a controller into an instrument while it plays. */
  const liveParts = $derived(livePartsOf(perf));
  const setLiveParts = (next: readonly PlayPart[]) => set(withLiveParts(perf, next));
  const changeLive = (at: number, x: PlayPart) => setLiveParts(liveParts.map((y, j) => (j === at ? x : y)));
  /** What a live part may be played from: this computer's keys, a device plugged in that sends notes. */
  const liveSources = $derived([
    { name: COMPUTER, title: 'This computer’s keys' },
    ...devices
      .pages()
      .filter((d) => !!devices.portsOf(d, 'played')?.input)
      .map((d) => ({ name: d.name, title: d.title }))
      .sort((a, b) => a.title.localeCompare(b.title)),
  ]);
  /** Where a live part plays that no voice here names: a device on a channel, its page's title. */
  const liveIntoWords = (x: PlayPart) => {
    const i = x.chain?.instrument;
    return i ? `${pageNamed(i.to)?.title ?? i.to}${i.channel !== undefined && !Array.isArray(i.channel) ? ` ch ${i.channel}` : ''}` : 'its layers';
  };
  const fromWords = (from: string) => (from === COMPUTER ? 'this computer’s keys' : (pageNamed(from)?.title ?? from));
  /** A new live part from a source, into the instrument the page plays, else the first that isn't this browser. */
  function addLivePart(from: string) {
    const to = Object.values(pinned)[0] ?? perf.voicings[0]?.to ?? (targets.find((t) => t.kind !== 'browser') ?? targets[0])?.id;
    if (to) setLiveParts([...liveParts, livePartOf(from, to, livePartName(liveParts))]);
  }
  /** What plays a part beside its score, or a live part (decision 202), set anew: a controller of the score's is heard at once, nothing played again. */
  const setPartInputs = (part: string, inputs: readonly PartInput[]) => {
    set(withPartInputs(perf, part, inputs));
    liveTurn = JSON.stringify(perf);
  };
  /** An input picked for a part of the score, by its slot's part: this computer's keys go where the part chosen is, so it is chosen. */
  function addInput(slot: string, id: string) {
    if (slot.startsWith('input:')) {
      const part = slot.slice(6);
      if (id === COMPUTER) selected = part;
      else setPartInputs(part, [...partInputsOf(perf, part), { from: id }]);
      return;
    }
    const name = slot.slice('input-of:'.length);
    const part = partOfInput(id);
    if (part !== undefined) {
      set(withScoreInput(perf, name, part));
      selected = part;
    } else set(withLiveInputs(perf, name, [...liveInputsOf(perf, name), { from: id }]));
  }
  const inputWords = (x: PartInput) => `${fromWords(x.from)}${x.channel ? `, channel ${Array.isArray(x.channel) ? x.channel.join(', ') : x.channel}` : ''}`;
  const mixGroups = $derived(groupsInward(mixGroupsOf(perf)));
  /** The effects its parts share by sends (decision 197). */
  const mixEffects = $derived(mixEffectsOf(perf));
  /** Its audio parts (a recording, this computer's input), each a lane after its score's parts (decision 185 step 7). */
  const audioParts = $derived(audioPartsOf(perf));
  const setAudioParts = (next: readonly AudioPart[]) => set(withAudioParts(perf, next));
  /**
   * The stage as a rack (decision 190): a column a part, its rows as its notes go down (input, events, voices, audio, mix),
   * the play's own processors above them; a row no part uses shut to a thin line with its "+", opened by it.
   */
  type Column = 'input' | 'events' | 'ons' | 'audio' | 'mix';
  let focusCol = $state<Column>('ons');
  /** Its rows shut to their summaries, kept per browser as the lens is: the same for every column, so they stay level. */
  const ROWS: readonly Column[] = ['input', 'events', 'ons', 'audio', 'mix'];
  let rowsShut = $state<ReadonlySet<Column>>(new Set((keptText('stage.rows.shut') ?? '').split(',').filter((x): x is Column => (ROWS as readonly string[]).includes(x))));
  function toggleRow(r: Column) {
    const next = new Set(rowsShut);
    if (next.has(r)) next.delete(r);
    else next.add(r);
    rowsShut = next;
    keepText('stage.rows.shut', [...next].join(','));
  }
  // (after a click, never on the press: a column widened under the pointer would move what it lets go on; a key's
  // focus counts too, a pointer's doesn't)
  let partsEl = $state<HTMLElement>();
  $effect(() => {
    const el = partsEl;
    if (!el) return;
    let pressing = false;
    const press = () => (pressing = true);
    const click = (e: Event) => ((pressing = false), focusFrom(e));
    const focus = (e: Event) => {
      if (!pressing) focusFrom(e);
    };
    el.addEventListener('pointerdown', press);
    el.addEventListener('click', click);
    el.addEventListener('focusin', focus);
    return () => {
      el.removeEventListener('pointerdown', press);
      el.removeEventListener('click', click);
      el.removeEventListener('focusin', focus);
    };
  });
  /** A cell worked in: its column widened, its part chosen where it is one of the score's. */
  function focusFrom(e: Event) {
    const cell = (e.target as Element | null)?.closest?.('.col');
    if (!cell) return;
    const col = (['input', 'events', 'ons', 'instrument', 'audio', 'mix'] as const).find((k) => cell.classList.contains(k));
    if (col) focusCol = col === 'instrument' ? 'ons' : col;
    const id = cell.closest('[data-part]')?.getAttribute('data-part');
    if (id && parts.some((p) => p.id === id)) selected = id;
  }
  /** The transposition's card shown before it moves anything: on every part, and on a part's lane (decision 185 step 8). */
  let transposeShown = $state(false);
  let laneTransposed = $state<Record<string, boolean>>({});
  let eventsOpen = $state(false);
  let audioOpen = $state(false);
  const eventsUsed = $derived(
    !!perf.transpose ||
      transposeShown ||
      !!perf.events?.length ||
      Object.values(laneTransposed).some((x) => x) ||
      perf.voicings.some((v) => v.transpose) ||
      parts.some((p) => eventsOfPart(perf, p.id).length) ||
      liveParts.some((x) => x.chain?.events?.length),
  );
  const everyUsed = $derived(!!perf.transpose || transposeShown || !!perf.events?.length);
  const eventsShut = $derived(!eventsOpen && !eventsUsed);
  const audioShut = $derived(!audioOpen && !parts.some((p) => audioOf(p).length) && !audioParts.some((a) => a.stages.length));
  const changeAudioPart = (name: string, change: Partial<AudioPart>) =>
    setAudioParts(
      audioParts.map((a) => {
        if (a.name !== name) return a;
        // (its processors' values kept by place where a processor stays)
        const values = change.values ?? (change.stages ? change.stages.map((x) => a.values?.[a.stages.indexOf(x)]) : a.values);
        const { values: _, ...rest } = { ...a, ...change };
        return values?.some((v) => v) ? { ...rest, values } : rest;
      }),
    );
  /**
   * A processor of audio's controls opened where it is used (decision 186's values): on a part's sound (`part:<id>`), an
   * audio part's (`audio:<name>`) or the main chain (`main`), the `n`th of its processors; moved as it plays.
   */
  let opened = $state<{ readonly where: string; readonly n: number; readonly name: string } | null>(null);
  let openedControls = $state.raw<Control[]>([]);
  $effect(() => {
    const o = opened;
    openedControls = [];
    if (!o) return;
    if (o.where.startsWith('events:'))
      return void eventControls(o.name).then((c) => {
        if (opened === o) openedControls = c;
      });
    void chainTexts([o.name]).then((t) => {
      if (opened === o) openedControls = 'why' in t || !t.texts[0] ? [] : audioControls(t.texts[0]);
    });
  });
  /** The pieces of the play's sequencers, by page, read once; undefined for a processor that is none. */
  let sequencers = $state.raw<Readonly<Record<string, string | undefined>>>({});
  const eventNames = $derived([
    ...new Set(
      [...(perf.events ?? []), ...perf.voicings.flatMap((v) => eventsOfVoicing(v)), ...liveParts.flatMap((x) => x.chain?.events ?? [])].filter(
        (e) => engineOfStage(e) === undefined,
      ),
    ),
  ]);
  $effect(() => {
    // (read again as its page is changed)
    for (const name of eventNames) if (pageNamed(name)) void sequencerText(name).then((t) => sequencers[name] !== t && (sequencers = { ...sequencers, [name]: t }));
  });
  /** How many ticks into its pattern a sequencer is heard now: a live part's, the keys' by hand, or with the play it runs with. */
  const sequencerPlace = (where: string, n: number): number | undefined => {
    if (where.startsWith(LIVE_EVENTS)) return along.place(where.slice(LIVE_EVENTS.length));
    const by = handsVoice && where === `events:${handsVoice.part.id}` ? hands.place(handsId) : undefined;
    const tick = by === undefined && playing ? playClock()?.tickAt(globalThis.performance.now()) : undefined;
    if (tick === undefined || tick < 0) return by;
    if (playedByOf(chainAt(where).values[n]).run === 'transport') return tick;
    const places = scorePlaces[insideKey(where, n)];
    return places?.length ? places[Math.floor(tick) % places.length]?.place : undefined;
  };
  /** The same for keys written into it (decision 204): with the transport where it is silent, its gate shut. */
  const recordedPlace = (where: string, n: number): number | undefined => {
    const tick = playing ? playClock()?.tickAt(globalThis.performance.now()) : undefined;
    return tick === undefined ? undefined : (sequencerPlace(where, n) ?? Math.max(0, tick));
  };
  /** How keys are written into a part's sequencer: what plays the part, its keys here, and those its own face shows. */
  function recordAt(where: string, n: number) {
    const place = () => recordedPlace(where, n);
    if (where.startsWith(LIVE_EVENTS)) {
      const name = where.slice(LIVE_EVENTS.length);
      const id = liveSteps(name);
      const onkey = (key: number, velocity: number) => {
        if ((playing ? along : rehearsed).strike(name, key, velocity)) return;
        const writes = stepRecording.at(id);
        if (velocity) writes?.strike(key, velocity);
        else writes?.letGo(key);
      };
      return { id, place, onkey };
    }
    const part = parts.find((p) => where === `events:${p.id}`);
    if (!part || !handsVoiceOf(perf, part, targetOf)) return undefined;
    // (the keys play the part chosen: this one, while its steps are written)
    const onstart = () => void (selected = part.id);
    return { id: partSteps(key, part.id), place, onstart, onkey: (k: number, velocity: number) => void (velocity ? strikeKey(k, velocity) : unstrikeKey(k)) };
  }
  // (another part chosen, the keys play that one)
  $effect(() => {
    const id = stepRecording.id;
    if (id?.startsWith(`${key}#`) && id !== handsId) stepRecording.stop(id);
  });
  /** The live part whose steps are written while the play stands: its own chain run alone, so its keys are heard and taken. */
  const rehearsedPart = $derived.by(() => {
    if (playing) return undefined;
    const { part, more } = liveColumnsOf(liveEntriesOf(perf)).find((x) => stepRecording.id === liveSteps(x.part.name ?? '')) ?? {};
    // (what a hand sets there, its steps among it, runs on in it)
    return part && JSON.stringify([part, ...more!].map((x) => (x.chain ? { ...x, chain: { ...x.chain, eventValues: undefined } } : x)));
  });
  $effect(() => {
    if (!rehearsedPart) return;
    void devices.found;
    return untrack(() => {
      const names = new Set((JSON.parse(rehearsedPart) as { name?: string }[]).map((x) => x.name));
      return runAlong({ ...($state.snapshot(perf) as Performance), others: (perf.others ?? []).filter((x) => names.has(x.name)) }, rehearsed);
    });
  });
  /** Where each sequencer shown is as its part's notes play it, tick by tick of the score, by `insideKey`: the one whose face is open, and all of the play's on its graph. */
  const scorePlaces = $derived.by(() => {
    const out: Record<string, ReturnType<typeof heardOver>> = {};
    const shown = graphed
      ? ['events:play', ...parts.map((p) => `events:${p.id}`)].flatMap((where) => chainAt(where).stages.map((stage, n) => ({ where, n, stage })))
      : opened && !opened.where.startsWith(LIVE_EVENTS)
        ? [{ where: opened.where, n: opened.n, stage: opened.name }]
        : [];
    for (const { where, n, stage } of shown) {
      const text = sequencers[stage];
      if (text === undefined) continue;
      const part = parts.find((p) => `events:${p.id}` === where);
      const values = chainAt(where).values[n];
      const s = sequenceOf(withStageValues(text, values));
      if ('problem' in s) continue;
      out[insideKey(where, n)] = heardOver(Math.round((s.steps.length / s.rate) * 24), part ? { ...file, notes: notesOfPart(file.notes, part) } : file, values);
    }
    return out;
  });
  /** Each processor of audio's controls on the play, by page, read once: its cards' values at a glance. */
  let stageControls = $state.raw<Readonly<Record<string, Control[]>>>({});
  const audioNames = $derived([
    ...new Set([
      ...perf.voicings.flatMap((v) => v.audio ?? []),
      ...audioParts.flatMap((a) => a.stages),
      ...mixGroupsOf(perf).flatMap((g) => g.audio),
      ...mixEffects.flatMap((e) => e.audio),
      ...(perf.mix?.main ?? []),
    ]),
  ]);
  $effect(() => {
    for (const name of audioNames)
      if (!(name in untrack(() => stageControls)) && engineOfStage(name) === undefined)
        void chainTexts([name]).then((t) => (stageControls = { ...stageControls, [name]: 'why' in t || !t.texts[0] ? [] : audioControls(t.texts[0]) }));
  });
  /** A processor of audio's card's values at a glance, where it is used. */
  const audioSummary = (where: string, n: number, name: string): string => {
    if (name === CROSSOVER_STAGE) return soundGroupWords(soundGroupOf(chainAt(where).values[n]));
    const page = pageNamed(name);
    if (page && isItem(page) && isSoundEngine(page.engine)) return soundGroupWords(soundGroupOfPage(page.engine, page.meta));
    const programs = programsOfStage(name);
    if (programs) {
      const v = chainAt(where).values[n]?.program;
      return `sent out and back${typeof v === 'number' ? ` · ${programs.label.toLowerCase()} ${programWords(programs, v)}` : ''}`;
    }
    const controls = stageControls[name];
    if (!controls?.length) return '';
    const mine = chainAt(where).values[n];
    return cardSummary({
      params: freeFace(controls, (c) => {
        const v = mine?.[freeKeyOf(c, controls)];
        return typeof v === 'number' ? v : typeof v === 'string' ? freeValue(c, v) : c.value;
      }),
    });
  };
  /** What reaches a chain of events, for a group's face: whether it is drums, its lowest and highest key, the drums struck. */
  const notesAt = (where: string): { readonly drums: boolean; readonly range: readonly [number, number]; readonly struck: readonly number[] } => {
    const mine = where === 'events:play' ? parts : parts.filter((p) => `events:${p.id}` === where);
    const drums = mine.length > 0 && mine.every((p) => p.drums);
    const ranged = mine.filter((p) => p.drums === drums).map((p) => p.range);
    return {
      drums,
      range: ranged.length ? [Math.min(...ranged.map((r) => r[0])), Math.max(...ranged.map((r) => r[1]))] : [48, 71],
      struck: drums ? [...new Set(mine.flatMap((p) => notesOfPart(file.notes, p).map((x) => x.key)))].sort((a, b) => a - b) : [],
    };
  };
  const openStage = (where: string, n: number, name: string) => (opened = opened?.where === where && opened.n === n ? null : { where, n, name });
  /** Where a live part's processors of events are, before its name (decision 203). */
  const LIVE_EVENTS = 'events:live:';
  const liveNamed = (where: string) => liveParts.find((x) => `${LIVE_EVENTS}${x.name}` === where);
  /** A chain's processors and their values, where it is. */
  const chainAt = (where: string): { readonly stages: readonly string[]; readonly values: readonly (StageValues | undefined)[] } => {
    if (where === 'main') return { stages: perf.mix?.main ?? [], values: perf.mix?.mainValues ?? [] };
    // (a processor of events': the play's own, or a part's as its first voice keeps them, decision 186)
    if (where === 'events:play') return { stages: perf.events ?? [], values: perf.eventValues ?? [] };
    if (where.startsWith(LIVE_EVENTS)) {
      const x = liveNamed(where);
      return { stages: x?.chain?.events ?? [], values: x?.chain?.eventValues ?? [] };
    }
    if (where.startsWith('events:')) {
      const v = perf.voicings.find((x) => x.part === where.slice(7));
      return { stages: v ? eventsOfVoicing(v) : [], values: v?.eventValues ?? [] };
    }
    if (where.startsWith('audio:')) {
      const a = audioParts.find((x) => `audio:${x.name}` === where);
      return { stages: a?.stages ?? [], values: a?.values ?? [] };
    }
    if (where.startsWith('group:')) {
      const g = groupNamed(where.slice(6));
      return { stages: g?.audio ?? [], values: g?.audioValues ?? [] };
    }
    if (where.startsWith('effect:')) {
      const e = mixEffects.find((x) => `effect:${x.name}` === where);
      return { stages: e?.audio ?? [], values: e?.audioValues ?? [] };
    }
    const v = perf.voicings.find((x) => `part:${x.part}` === where);
    return { stages: v?.audio ?? [], values: v?.audioValues ?? [] };
  };
  const openedFace = $derived.by((): FaceOf | null => {
    if (!opened || !openedControls.length) return null;
    const mine = chainAt(opened.where).values[opened.n];
    return {
      params: freeFace(openedControls, (c) => {
        const v = mine?.[freeKeyOf(c, openedControls)];
        return typeof v === 'number' ? v : typeof v === 'string' ? freeValue(c, v) : c.value;
      }),
    };
  });
  /** One value of a stage of audio set where it is used: its chain's values written anew, by place. */
  function setStageValue(where: string, n: number, key: string, value: number | string | undefined) {
    setValuesAt(where, n, (was) => {
      const { [key]: _drop, ...rest } = was ?? {};
      const next = value === undefined ? rest : { ...rest, [key]: value };
      return Object.keys(next).length ? next : undefined;
    });
  }
  /** A stage's values where it is used set anew from what they were: its chain's values written anew, by place. */
  function setValuesAt(where: string, n: number, change: (was: StageValues | undefined) => StageValues | undefined) {
    const { stages, values } = chainAt(where);
    const next = stages.map((_, i) => (i === n ? change(values[i]) : values[i]));
    const kept = next.some((x) => x) ? next : undefined;
    if (where === 'main') setMain(stages, next);
    else if (where === 'events:play') {
      const { eventValues: _, ...rest } = perf;
      set({ ...rest, ...(kept ? { eventValues: kept } : {}) });
    } else if (where.startsWith(LIVE_EVENTS)) {
      const x = liveNamed(where);
      if (!x?.chain) return;
      const { eventValues: _, ...rest } = x.chain;
      changeLive(liveParts.indexOf(x), { ...x, chain: { ...rest, ...(kept ? { eventValues: next } : {}) } });
      // (a sequencer that plays goes on as it is set now)
      void (playing ? along : rehearsed).resequence(x.name!, stages[n]!, $state.snapshot(next[n]) as StageValues | undefined);
    } else if (where.startsWith('events:'))
      set({
        ...perf,
        voicings: perf.voicings.map((v) => {
          if (v.part !== where.slice(7)) return v;
          const { eventValues: _, ...rest } = v;
          return { ...rest, ...(kept ? { eventValues: kept } : {}) };
        }),
      });
    else if (where.startsWith('audio:')) changeAudioPart(where.slice(6), { values: next });
    else if (where.startsWith('group:')) set(withGroupAudio(perf, where.slice(6), stages, next));
    else if (where.startsWith('effect:')) set(withEffectAudio(perf, where.slice(7), stages, next));
    else
      set({
        ...perf,
        voicings: perf.voicings.map((v) => (`part:${v.part}` === where ? { ...v, audioValues: next } : v)),
      });
  }
  /** An opened processor's control moved: kept where it is used, and moved on its chain as it plays. */
  function stageMoved(name: string, x: FaceParam['value']) {
    if (opened) movedAt(opened.where, opened.n, openedControls, name, x);
  }
  /** A processor's control moved where it is used (opened on its card, or on the front panel): kept, and moved as it plays. */
  function movedAt(where: string, n: number, controls: readonly Control[], name: string, x: FaceParam['value']) {
    const c = controls.find((k) => String(k.index) === name);
    if (!c) return;
    const key = freeKeyOf(c, controls);
    setStageValue(where, n, key, c.choices?.length && typeof x === 'string' ? x : Number(x));
    // (a processor of events' values heard as the play starts again from where it is)
    if (where.startsWith('events:')) return;
    const { stages } = chainAt(where);
    // (moved on it as it plays: not played again for it)
    if (chainPlays(where)) liveTurn = JSON.stringify(perf);
    void moveStage(where, playedAt(stages, n), c.index, freeValue(c, x));
  }
  /** A stage of audio's place on its chain as it plays: an engine's but a Crossover isn't on it. */
  const playedAt = (stages: readonly string[], n: number): number => stages.slice(0, n).filter(isAudioStage).length;
  /** A Crossover set anew where it stands: moved as it plays where its parts and their processors stay, else played again. */
  function setSound(where: string, n: number, g: SoundGroup) {
    const was = soundGroupOf(chainAt(where).values[n]);
    setValuesAt(where, n, (v) => soundGroupValues(g, v));
    if (!chainPlays(where) || !sameSplit(was, g)) return;
    liveTurn = JSON.stringify(perf);
    const { stages, values } = chainAt(where);
    void revalueStage(where, playedAt(stages, n), $state.snapshot(values[n]) as StageValues).then((ok) => ok || waitRestart());
  }

  // the front panel (decision 190 step 6): the stages toggled onto it, kept on the play (`panel: true`, format 11), their
  // faces drawn there and not on their cards; cell-ui numbers their controls as slots a controller learned turns
  /** Every chain of the play by where it is: the play's events, each part's events and sound, each audio part's, the main. */
  const chainWheres = $derived([
    'events:play',
    ...parts.flatMap((p) => [`events:${p.id}`, `part:${p.id}`]),
    ...audioParts.map((a) => `audio:${a.name}`),
    ...mixGroups.map((g) => `group:${g.name}`),
    ...mixEffects.map((e) => `effect:${e.name}`),
    'main',
  ]);
  /** The stages on the front panel, in the order the play's notes go through them. */
  const panelStages = $derived(
    chainWheres.flatMap((where) => {
      const { stages, values } = chainAt(where);
      return stages.flatMap((name, n) => (onPanel(values[n]) && engineOfStage(name) === undefined && name !== subject ? [{ where, n, name }] : []));
    }),
  );
  let frontPanel = $state<ReturnType<typeof FrontPanel>>();
  /** The panel's slots by their controls' names, as cell-ui numbers them. */
  let slotNames = $state<readonly string[]>([]);
  /** The slot waiting for a control, while a controller is learned to them one after another; 0, none. */
  let learningSlot = $state(0);
  const boundSlots = $derived(knobLearn.controls().filter((c) => slotOfControl(c) !== undefined).length);
  function learnSlot(n: number) {
    learningSlot = n;
    void knobLearn.learn(slotTarget(n));
  }
  function stopLearningSlots() {
    learningSlot = 0;
    knobLearn.cancel();
  }
  // (each control heard binds its slot, then the next waits, until the last)
  $effect(() => {
    const n = learningSlot;
    if (!n || knobLearn.learning) return;
    if (n < slotNames.length) untrack(() => learnSlot(n + 1));
    else learningSlot = 0;
  });
  const onPanelAt = (where: string, n: number): boolean => onPanel(chainAt(where).values[n]);
  const togglePanel = (where: string, n: number) => {
    const on = onPanelAt(where, n);
    if (!on && opened?.where === where && opened.n === n) opened = null;
    setValuesAt(where, n, (was) => withPanel(was, !on));
  };
  /** Every stage of the play whose controls may be drawn: on the front panel, or on every card where there is room. */
  const facedStages = $derived.by(() =>
    roomy
      ? chainWheres.flatMap((where) => chainAt(where).stages.flatMap((name, n) => (engineOfStage(name) === undefined && name !== TRANSPOSE_STAGE ? [{ where, n, name }] : [])))
      : panelStages,
  );
  /** Each stage's controls, by page, read once: for the front panel and the cards' faces. */
  let cardControls = $state.raw<Readonly<Record<string, Control[]>>>({});
  $effect(() => {
    for (const { where, name } of facedStages)
      if (!(name in untrack(() => cardControls))) {
        cardControls = { ...untrack(() => cardControls), [name]: [] };
        if (where.startsWith('events:')) void eventControls(name).then((c) => (cardControls = { ...cardControls, [name]: c }));
        else void chainTexts([name]).then((t) => (cardControls = { ...cardControls, [name]: 'why' in t || !t.texts[0] ? [] : audioControls(t.texts[0]) }));
      }
  });
  /** A stage's face, on the front panel or its card: its controls at its values where it is used. */
  const cardFace = (where: string, n: number, name: string): FaceOf | null => {
    const controls = cardControls[name] ?? [];
    if (!controls.length) return null;
    const mine = chainAt(where).values[n];
    return {
      params: freeFace(controls, (c) => {
        const v = mine?.[freeKeyOf(c, controls)];
        return typeof v === 'number' ? v : typeof v === 'string' ? freeValue(c, v) : c.value;
      }),
    };
  };
  /** Where a stage on the front panel is, in words. */
  const placeWords = (where: string): string =>
    where === 'main'
      ? 'the main chain'
      : where === 'events:play'
        ? 'every part'
        : where.startsWith('events:')
          ? (partOf(where.slice(7))?.label ?? where.slice(7))
          : where.startsWith('part:')
            ? `${partOf(where.slice(5))?.label ?? where.slice(5)}’s sound`
            : where.startsWith('effect:')
              ? where.slice(7)
              : `${where.slice(6)}’s sound`;
  /** A place's activity light on the front panel: a part's while its notes pass, the rest while anything plays. */
  const placeLit = (where: string): boolean => {
    const id = where.startsWith('events:') && where !== 'events:play' ? where.slice(7) : where.startsWith('part:') ? where.slice(5) : undefined;
    return playing && (id ? notesOn.has(id) : notesOn.size > 0 || where.startsWith('audio:'));
  };
  const placeTint = (where: string): string | undefined => {
    const id = where.startsWith('events:') ? where.slice(7) : where.startsWith('part:') ? where.slice(5) : undefined;
    const part = id ? parts.find((p) => p.id === id) : undefined;
    return part ? groupHex(parts.indexOf(part)) : undefined;
  };
  /** An audio part taken off, its strip with it. */
  const dropAudioPart = (name: string) => {
    const next = withAudioParts(
      perf,
      audioParts.filter((a) => a.name !== name),
    );
    set(withMix(putInGroup(next, name, undefined), { strips: (next.mix?.strips ?? []).filter((x) => x.part !== name) }));
  };
  // its parts mixed in groups of their own (decision 193 step 5), by their names in the mix
  const groupNamed = (name: string) => mixGroups.find((g) => g.name === name);
  /** A column's part by its name in the mix; a live one has none. */
  const mixNameOf = (id: string): string | undefined => (partOf(id) ? stripName(perf, id) : id.startsWith('audio:') ? id.slice(6) : undefined);
  /** Every part mixed here, as a strip's route offers it for a new group. */
  const mixNames = $derived([
    ...parts.filter((p) => mixedHere(p)).map((p) => ({ name: stripName(perf, p.id), label: p.label })),
    ...audioParts.map((a) => ({ name: a.name, label: a.name })),
  ]);
  const labelInMix = (name: string) => mixNames.find((x) => x.name === name)?.label ?? parts.find((p) => stripName(perf, p.id) === name)?.label ?? name;
  /** A new group's name: a drum bus where both are drums. */
  const groupBase = (a: string) => (b: string) => ([a, b].every((n) => parts.some((p) => p.drums && stripName(perf, p.id) === n)) ? 'Drum bus' : 'Group');
  /** The columns a group spans: its parts', side by side. */
  const groupSpan = (g: (typeof mixGroups)[number]): readonly string[] => {
    const mine = partsInGroup(mixGroups, g);
    return columnKeys.filter((id) => mine.includes(mixNameOf(id) ?? ''));
  };
  // a part split over its voices (decision 193 step 5): which of its notes each plays, in words
  const zoneWords = (part: string, zone: number | undefined): string | undefined => {
    const g = voiceSplitOf(perf, part);
    return g && zone !== undefined ? takesWords(g, zone, noteName, drumWords) : undefined;
  };
  // the effects the parts share (decision 197): what each part's strip sends them, where its sound is this computer's
  const sendsFrom = (name: string) => {
    const now = new Map(sendsOf(perf, name).map((x) => [x.effect, x.amount]));
    return mixEffects.map((e) => ({ name: e.name, amount: now.get(e.name) ?? 0 }));
  };
  /** A strip's sends and what moves them. */
  const sendsOn = (name: string) => ({ sends: sendsFrom(name), onsend: (effect: string, x: number) => set(withSend(perf, name, effect, x)) });
  const sendsProps = (part: ScorePart) => (sendable(part) ? sendsOn(stripName(perf, part.id)) : {});
  /** Whether a part's sound can be sent on: an instrument of cells' (a device's or this browser's is not taken). */
  const sendable = (part: ScorePart) => voicesOf(part).some(({ v }) => !!targetOf(v.to)?.cells);
  const audioStrip = (name: string) => perf.mix?.strips.find((x) => x.part === name);
  /** The recordings an audio part may play: a loop's length or more, by title, at most this many listed. */
  const RECORDINGS_LISTED = 200;
  const RECORDING_SHORTEST = 1;
  const recordings = $derived(
    everyPage()
      .filter((x): x is ItemPage => measurable(x) && (lengthOf(x) ?? 0) >= RECORDING_SHORTEST)
      .sort((a, b) => a.title.localeCompare(b.title))
      .slice(0, RECORDINGS_LISTED),
  );

  /** The processors a part's notes may go through (#272): every processor of events but a performance, by title; the Transpose is its card's. */
  const processors = $derived(
    everyPage()
      .filter((x): x is ItemPage => isEventProcessor(x as ItemPage) && x.name !== TRANSPOSE_STAGE)
      .sort((a, b) => a.title.localeCompare(b.title)),
  );

  // each instrument of cells' panel, read by cells once a voice is on it (decision 105)
  let panels = $state<Readonly<Record<string, readonly Knob[]>>>({});
  $effect(() => {
    for (const v of perf.voicings) {
      const t = targetOf(v.to);
      if (!t?.cells || t.id in panels) continue;
      panels = { ...panels, [t.id]: [] };
      void t
        .cells()
        .then((text) => panelOfPage(t.id, text))
        .then((p) => (panels = { ...panels, [t.id]: p.knobs }))
        .catch(() => {});
    }
  });
  const knobOf = (v: { knobs?: Readonly<Record<string, number>> }, k: Knob) => v.knobs?.[k.name] ?? k.value;
  // a device's voice's knobs (decision 117): its driver's sound parameters on its part, each turned live, as many as added
  const deviceKnob = (to: string, name: string) => targetOf(to)?.knobs?.find((k) => k.name === name);
  const asKnob = (k: { name: string; value: number }): Knob => ({ name: k.name, value: k.value, live: true });
  /** Every knob a voice's target has that a controller may sweep: an instrument's panel, or a device voice's parameters but its choices. */
  const knobsOfTarget = (to: string): readonly Knob[] =>
    targetOf(to)
      ?.knobs?.filter((k) => !k.choices)
      .map(asKnob) ??
    panels[to] ??
    [];
  /** The knobs shown on a voice: an instrument's panel whole; of a device's, those the person added. */
  const shownKnobs = (v: Voicing): readonly Knob[] => (targetOf(v.to)?.knobs ? (targetOf(v.to)!.knobs ?? []).filter((k) => holds(v, k)).map(asKnob) : (panels[v.to] ?? []));
  /** Whether a voice holds a device's knob: a share, or a choice (decision 119). */
  const holds = (v: Voicing, k: DeviceKnob) => (k.choices ? v.chosen?.[k.name] : v.knobs?.[k.name]) !== undefined;
  const knobLabel = (to: string, name: string) => deviceKnob(to, name)?.label ?? name;
  /** A voice's knobs as a face (the one stage, step 1): a device's choice picked, any other knob a share turned. */
  const meterDb = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
  const meterShare = (x: number) => Math.max(0, (meterDb(x) + METER_FLOOR) / METER_FLOOR);
  const meterWords = (x: number) => (Number.isFinite(meterDb(x)) ? `${meterDb(x).toFixed(0)} dBFS` : 'silent');
  /** A card's values at a glance: its first few, each its label and its reading. */
  const SUMMARY_MOST = 3;
  const cardSummary = (f: FaceOf | null | undefined): string =>
    (f?.params ?? [])
      .filter((x) => x.domain.kind === 'range' || x.domain.kind === 'choice')
      .slice(0, SUMMARY_MOST)
      .map((x) => `${x.label} ${readoutOf(x)}`)
      .join(' · ');
  const kindWords = (t: AuditionTarget): string => (t.kind === 'cells' ? 'cells' : t.kind === 'browser' ? 'this browser' : `device · ${t.group}`);
  const voiceFace = (v: Voicing): FaceOf => ({
    params: shownKnobs(v).map((k): FaceParam => {
      const dk = deviceKnob(v.to, k.name);
      const about = dk ? `${dk.label}, sent as ${dk.parameter.seen}` : undefined;
      if (dk?.choices)
        return { name: k.name, label: dk.label, ...(about ? { about } : {}), domain: { kind: 'choice', choices: dk.choices }, value: String(v.chosen?.[k.name] ?? '') };
      return {
        name: k.name,
        label: knobLabel(v.to, k.name),
        ...(about ? { about } : {}),
        domain: { kind: 'range', lo: 0, hi: 1, step: 0.01 },
        value: knobOf(v, k),
        rest: k.value,
        ...(k.live ? {} : { later: k.why ?? 'a load moves it' }),
      };
    }),
  });
  function faceMoved(i: number, v: Voicing, name: string, x: FaceParam['value']) {
    const dk = deviceKnob(v.to, name);
    if (dk?.choices) return pickChoice(i, v, dk, choiceOf(String(x)));
    const k = shownKnobs(v).find((k) => k.name === name);
    if (k) void turn(i, v, k, Number(x));
  }
  // (a sweep sends at most one message a knob a sixteenth at the tempo, its latest value when the wait is over)
  const sent = new Map<string, { at: number; timer?: ReturnType<typeof setTimeout>; value: number }>();
  function sendDeviceKnob(i: number, to: string, name: string, x: number) {
    const t = targetOf(to);
    const k = deviceKnob(to, name);
    if (!t?.control || !t.channel || !k) return;
    const id = `${i} ${name}`;
    const was = sent.get(id);
    const go = () => {
      const s = sent.get(id)!;
      s.timer = undefined;
      s.at = globalThis.performance.now();
      void t.control!(knobMessages([k], { [name]: s.value }, t.channel!), `${k.label} on ${t.label}, turned.`).then(
        (ok) => ok || (problem = `${t.group} ${t.label}: ${k.label} not sent.`),
      );
    };
    const wait = waitFor(was?.at, globalThis.performance.now(), sixteenthMs(bpm(file.tempos[0]!) * perf.tempo));
    sent.set(id, { at: was?.at ?? 0, value: x, ...(was?.timer ? { timer: was.timer } : {}) });
    if (was?.timer) return;
    if (wait === 0) go();
    else sent.get(id)!.timer = setTimeout(go, wait);
  }
  function addDeviceKnob(i: number, v: Voicing, name: string) {
    const k = deviceKnob(v.to, name);
    if (k?.choices) changeVoice(i, { chosen: { ...(v.chosen ?? {}), [name]: restingChoice(k) } });
    else if (k) changeVoice(i, { knobs: { ...(v.knobs ?? {}), [name]: Math.round(k.value * 1000) / 1000 } });
  }
  function removeDeviceKnob(i: number, v: Voicing, name: string) {
    const { [name]: _, ...knobs } = v.knobs ?? {};
    const { [name]: __, ...chosen } = v.chosen ?? {};
    changeVoice(i, { knobs, chosen });
  }
  // a device's choice picked (decision 119): kept as the device labels it, and sent at once, as the person's
  function pickChoice(i: number, v: Voicing, k: DeviceKnob, choice: Choice) {
    changeVoice(i, { chosen: { ...(v.chosen ?? {}), [k.name]: choice } });
    liveTurn = JSON.stringify(perf);
    const t = targetOf(v.to);
    if (!t?.control || !t.channel) return;
    void t
      .control(knobMessages([k], {}, t.channel, { [k.name]: choice }), `${k.label} ${choice} on ${t.label}, picked.`)
      .then((ok) => ok || (problem = `${t.group} ${t.label}: ${k.label} not sent.`));
  }
  // a knob turned while it plays live (#156): heard a ring's depth later, in place, or the piece swapped on its beat for a
  // knob a load moves (those settle first); nothing plays again from the top
  let liveTurn = '';
  let loadLater: ReturnType<typeof setTimeout> | undefined;
  function turn(i: number, v: { to?: string; knobs?: Readonly<Record<string, number>>; sweeps?: Readonly<Record<string, Sweep>> }, k: Knob, x: number): Promise<unknown> {
    // (a knob swept, turned by hand, is the person's again: its sweep let go, the piece written anew without it)
    const swept = !!v.sweeps?.[k.name];
    const { [k.name]: _, ...sweeps } = v.sweeps ?? {};
    changeVoice(i, { knobs: { ...(v.knobs ?? {}), [k.name]: x }, ...(swept ? { sweeps } : {}) });
    if (handsVoice?.i === i && hands.playing(handsId)) hands.turned(handsId, k, x, { ...(v.knobs ?? {}), [k.name]: x });
    const to = perf.voicings[i]?.to;
    if (to && deviceKnob(to, k.name)) {
      // (a device's knob is sent, not played again: the device turns it as it plays)
      liveTurn = JSON.stringify(perf);
      sendDeviceKnob(i, to, k.name, x);
      return Promise.resolve();
    }
    if (!playsLive(key)) return Promise.resolve();
    liveTurn = JSON.stringify(perf);
    const now = $state.snapshot(perf) as Performance;
    const go = () => turnLive(key, now, i, k.name, x, k.live && !swept).then((ok) => ok || waitRestart());
    clearTimeout(loadLater);
    if (k.live && !swept) return go();
    loadLater = setTimeout(go, 200);
    return Promise.resolve();
  }

  // a controller's control bound to a knob on the setup the app runs on (decision 129): turned as the slider turns it, one
  // turn at a time, ending on the last value it sent, on every voice of its instrument whatever part it plays
  const turners = new Map<string, (x: number) => void>();
  function turnBound(c: SetupControl, x: number) {
    // (a control learned to a slot of the front panel turns whatever stands there, as a hand on it would: cell-ui's slots)
    const slot = slotOfControl(c);
    if (slot !== undefined) return void frontPanel?.turn(slot, { x });
    const id = `${c.to}#${c.voice ?? ''} ${c.knob}`;
    let push = turners.get(id);
    if (!push)
      turners.set(
        id,
        (push = latest(async (share: number) => {
          for (const i of voicesTurned(perf, c)) {
            const k = knobsOfTarget(perf.voicings[i]!.to).find((k) => k.name === c.knob);
            if (k) await turn(i, perf.voicings[i]!, k, Math.round(share * 1000) / 1000);
          }
        })),
      );
    push(x);
  }
  $effect(() => knobLearn.attach(turnBound));
  const learnTitle = (to: string, k: Knob): string => {
    const c = knobLearn.controlOf({ to, knob: k.name });
    return knobLearn.isLearning({ to, knob: k.name })
      ? 'Move a control on a controller… (click to stop learning)'
      : c
        ? `${k.name} turned by ${controlName(c, knobLearn.deviceTitle(c))}, on every voice of this instrument (click to let it go)`
        : `Learn ${k.name} from a controller's knob, kept on ${setups.loadedPage()?.title ?? 'a setup of what is plugged in'}`;
  };
  function learnClick(to: string, k: Knob) {
    const t = { to, knob: k.name };
    if (knobLearn.isLearning(t)) knobLearn.cancel();
    else if (knobLearn.controlOf(t)) void knobLearn.unbind(t);
    else void knobLearn.learn(t);
  }

  // the setup it is performed with (decision 129): played once the app runs on it
  const setupPages = $derived(session.pages.filter((p): p is SetupPage => p.kind === 'setup'));
  const needs = $derived(perf.setup ? setupPages.find((p) => p.name === perf.setup) : undefined);
  const setupLine = $derived(perf.setup ? setupReadiness({ name: perf.setup, title: needs?.title ?? perf.setup }, setups.loaded) : null);

  const ofCells = $derived(perf.voicings.some((v) => !!targetOf(v.to)?.cells));
  let rendering = $state(false);
  async function renderIt() {
    const score = page?.name ?? (preset?.source && 'page' in preset.source ? preset.source.page : undefined);
    if (!score) return;
    problem = '';
    rendering = true;
    try {
      const at = await renderPerformance(file, perf, score, naming.trim() || preset?.title || `${page?.title ?? title}, performed`);
      if (at) route.go('recordings', at);
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    } finally {
      rendering = false;
    }
  }
  function toggle(part: ScorePart, on: boolean) {
    if (on) addVoice(part);
    else set({ ...perf, voicings: perf.voicings.filter((v) => v.part !== part.id) });
  }

  /** Where Play starts it moved (decision 143): played from there at once where it plays now. */
  export function seek(at: number) {
    from = Math.max(0, duration > 0 ? Math.min(at, duration) : at);
    if (playing && !recording) void play();
  }

  /** When a transposition made while it plays is heard (decision 160, its bar the owner's ask of 2026-12-22): as soon as can be, the next bar, the next lap, or that lap alone. */
  const WHEN = [
    { value: 'now' as const, label: 'ASAP', title: 'From the next note not yet heard, and it stays' },
    { value: 'bar' as const, label: 'Next bar', title: 'From the next bar, and it stays' },
    { value: 'next' as const, label: 'Next loop', title: 'From the next time round, and it stays' },
    { value: 'once' as const, label: 'Once', title: 'The next time round alone, then back' },
  ];
  let transposeMode = $state<TransposeMode>('now');
  /** The "+ processor" choice that shows a Transpose card (its stage is the play's or a voice's transposition, not a page). */
  const TRANSPOSE_CARD = 'transpose:';

  // one pick for every add (decision 191): what the stage offers anywhere, said as candidates, found in the play's scope
  const pickCandidates = $derived<Candidate[]>([
    ...targets.map((t) => {
      const at = t.page ? pageNamed(t.page) : undefined;
      return voiceCandidate(t, t.kind === 'midi' ? 'device' : t.kind === 'browser' ? 'computer' : at ? sourceOfPage(at) : 'mine');
    }),
    {
      id: ARRANGE_STAGE,
      kind: 'events',
      title: 'Arrange',
      about: 'Notes split into parts, each through its own processors, and merged again',
      tags: ['split', 'keys', 'velocity', 'merge'],
      source: 'computer',
    },
    { id: MERGE_STAGE, kind: 'events', title: 'Merge', about: 'One note at a time, or a key struck once', tags: ['mono', 'merge'], source: 'computer' },
    {
      id: CROSSOVER_STAGE,
      kind: 'audio',
      title: 'Crossover',
      about: 'Sound split into bands, middle and sides or copies, each through its own processors, and mixed again',
      tags: ['split', 'bands', 'multiband', 'mid', 'side', 'parallel'],
      source: 'computer',
    },
    {
      id: MIXER_PICK,
      as: CROSSOVER_STAGE,
      kind: 'audio',
      title: 'Mixer',
      about: 'Sound beside copies of itself, each through its own processors, and mixed again',
      tags: ['parallel', 'copy', 'dry', 'wet'],
      source: 'computer',
    },
    { id: TRANSPOSE_CARD, kind: 'events', title: 'Transpose', about: 'Its notes moved by semitones, drums kept', tags: ['transpose'], source: 'computer' },
    ...processors.map((x) => pageCandidate(x, 'events', x.engine === 'arrange' ? { as: ARRANGE_STAGE } : {})),
    ...audioProcessors.map((x) =>
      x.kind === 'device'
        ? pageCandidate(x, 'audio', { source: 'device', about: 'A device the setup sends to and takes back from' })
        : pageCandidate(x, 'audio', isItem(x) && isSoundEngine(x.engine) ? { as: CROSSOVER_STAGE } : {}),
    ),
    { id: 'input', kind: 'recording', title: 'This computer’s input', about: 'Its first two inputs, live', tags: [], source: 'computer' },
    ...recordings.map((x) => pageCandidate(x, 'recording', { facts: { length: lengthOf(x) } })),
    ...liveSources.map((x): Candidate => ({ id: x.name, kind: 'input', title: x.title, tags: [], source: x.name === COMPUTER ? 'computer' : 'device' })),
    // (a part of the score as a live part's input, decision 202)
    ...(liveParts.length ? parts : []).map((p): Candidate => ({
      id: scoreInputId(p.id),
      kind: 'input',
      title: p.label,
      group: title,
      about: voicesOf(p).length ? 'A part of the score, its notes played on this instrument in place of its own' : 'A part of the score, its notes played on this instrument',
      tags: [],
      source: 'mine',
      drums: p.drums,
    })),
    ...interfaces.map((x): Candidate => ({ id: x.name, kind: 'output', title: x.title, about: x.label, tags: [], source: 'device' })),
  ]);
  const pickIndex = $derived(indexOf(pickCandidates));
  const searchPick = $derived(searchOf(pickIndex));
  /** The play's scope as this stage can fill it: a part's sound only where it plays on cells, the audio places where it has audio lanes, no score laid over yet. */
  const pickScope = $derived.by((): Scope => {
    const whole = playScope(perf, parts);
    const voicedOnCells = (id: string) => !!targetOf(perf.voicings.find((v) => v.part === id)?.to ?? '')?.cells;
    const slots = whole.slots
      .filter((x) => !mini || !x.id.startsWith('input'))
      .filter((x) => x.id !== 'over' && (x.id !== 'output' || interfaces.length > 0))
      .filter((x) => audioLanes || (master && x.id === 'audio:main') || !(x.id === 'audio:main' || x.id === 'audio-part' || x.id === 'effect' || x.id.startsWith('audio-of:')))
      .filter((x) => !x.id.startsWith('audio:') || x.id === 'audio:main' || x.id.startsWith('audio:group:') || voicedOnCells(x.id.slice(6)))
      .map((x) => {
        if (x.id === `input:${handsVoice?.part.id}`) return { ...x, has: [...(x.has ?? []), COMPUTER] };
        if (x.id === 'events:every' && (perf.transpose || transposeShown)) return { ...x, has: [...(x.has ?? []), TRANSPOSE_CARD] };
        const part = x.id.startsWith('events:') ? x.id.slice(7) : '';
        if (part && part !== 'every' && (laneTransposed[part] || perf.voicings.some((v) => v.part === part && v.transpose)))
          return { ...x, has: [...(x.has ?? []), TRANSPOSE_CARD] };
        if (x.id.startsWith('events-of:')) return { ...x, has: [...(x.has ?? []), TRANSPOSE_CARD, ARRANGE_STAGE, MERGE_STAGE] };
        return x;
      });
    return { ...whole, slots };
  });
  // the lists that change, picked in the window (decision 191 step 4): an audio part's source, its output, its setup, a kept play
  const sourcePick = $derived(
    listPick('source', 'What the audio part plays', [
      ...recordings.map((x) => pageChoice(x, 'recording')),
      { value: 'input', title: 'This computer’s input', about: 'Its first two inputs, live', kind: 'recording', source: 'computer' },
    ]),
  );
  const outputChoice = $derived(
    listPick('output', 'Where it is heard', [
      { value: '', title: 'the app’s output', kind: 'output', source: 'computer' },
      ...interfaces.map((x): ListChoice => ({ value: x.name, title: x.title, about: x.label, kind: 'output', source: 'device' })),
    ]),
  );
  const setupPick = $derived(listPick('setup', 'The setup it is performed with', [{ value: '', title: 'any setup', source: 'computer' }, ...setupPages.map((x) => pageChoice(x))]));
  const keptPick = $derived(
    listPick(
      'kept',
      'A kept performance',
      kept.map((x) => pageChoice(x)),
    ),
  );
  /** A field's scope: its one slot, its ✕ the play's. */
  const fieldPick = (slot: string): Scope | undefined => {
    const s = pickScope.slots.find((x) => x.id === slot);
    return s && fieldScope(s, pickScope);
  };
  /** The "+ part" scope: an event part or an audio part. */
  const partPick = $derived.by((): Scope => ({
    id: 'part',
    label: 'A new part',
    slots: pickScope.slots.filter((x) => x.id === 'event-part' || x.id === 'audio-part'),
    wider: pickScope,
  }));
  const idOfRow = (row: PickRow) => row.key.slice(row.key.indexOf(':') + 1);
  /** The play with a candidate put in: a group's page as the group it holds, its parts changed here from then on (decision 193). */
  function withPicked(p: Performance, slot: string, id: string, wet?: StageValues): Performance {
    const page = pageNamed(id) as ItemPage | undefined;
    const sound = /^(audio(-of)?:|effect$)/.test(slot) ? soundGroupPicked(id, page) : undefined;
    if (sound) return addInSlot(p, slot, CROSSOVER_STAGE, soundGroupValues(sound));
    if (!/^events:/.test(slot)) return addInSlot(p, slot, id, wet);
    const drums = parts.some((x) => `events:${x.id}` === slot && x.drums);
    const group = page?.engine === 'arrange' ? groupOfPage(page.meta) : id === ARRANGE_STAGE ? newGroup(drums) : undefined;
    return group ? addInSlot(p, slot, ARRANGE_STAGE, groupValues(group)) : addInSlot(p, slot, id);
  }
  /** A processor's values on a shared effect: a control of it called `dry` at 0, the parts heard dry in the mixer already (decision 197). */
  async function wetOf(slot: string, id: string): Promise<StageValues | undefined> {
    if (slot !== 'effect' && !slot.startsWith('audio:effect:')) return undefined;
    const t = await chainTexts([id]);
    const controls = 'why' in t || !t.texts[0] ? [] : audioControls(t.texts[0]);
    return controls.some((c) => freeKeyOf(c, controls) === 'dry') ? { dry: 0 } : undefined;
  }
  /** What is picked put in its place: a Transpose card shown, a live part made for its input, else added to the play. */
  function putPicked(row: PickRow, place: PickPlace) {
    void hearPicked(undefined);
    const id = idOfRow(row);
    if (place.id === 'go') {
      // the play's scope widened to everywhere: going to it
      const at = pageNamed(id);
      if (at) route.go(viewOf(at.kind), at.name);
      picked(row.key, place.id);
      return;
    }
    if (id === TRANSPOSE_CARD) {
      if (place.id === 'events:every') transposeShown = true;
      else laneTransposed = { ...laneTransposed, [place.id.slice(7)]: true };
    } else if (place.id === 'event-part') addLivePart(id);
    else if (/^input(-of)?:/.test(place.id)) addInput(place.id, id);
    else void wetOf(place.id, id).then((wet) => set(withPicked(perf, place.id, id, wet)));
    picked(row.key, place.id);
  }
  // a candidate heard on an ephemeral stage (the owner's ask, decision 191): a copy of the play with it put in, under a
  // key of its own, never kept; the real stage untouched
  let hearingPick = $state(false);
  async function hearPicked(row: PickRow | undefined, place?: PickPlace) {
    if (!row || !place) {
      if (hearingPick) playback.stop();
      hearingPick = false;
      return;
    }
    const id = idOfRow(row);
    if (id === TRANSPOSE_CARD || place.id === 'event-part' || /^input(-of)?:/.test(place.id) || place.id === 'output' || place.id === 'go') return;
    hearingPick = true;
    try {
      const copy = withPicked($state.snapshot(perf) as Performance, place.id, id, await wetOf(place.id, id));
      await perform(file, copy, { key: `${key}#pick`, title: `${title}, with ${row.c.title}`, from }, false, played);
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
      hearingPick = false;
    }
  }
  // Ctrl K adds to this play while it is shown (decision 191 step 5)
  $effect(() =>
    pickHere.set({
      get candidates() {
        return pickCandidates;
      },
      get scope() {
        return pickScope;
      },
      put: putPicked,
      hear: hearPicked,
      get hearing() {
        return hearingPick;
      },
    }),
  );
  /** What it began as where it plays: a transposition while it plays is heard as a move from it. */
  let began: Performance | null = null;
  /**
   * Moved by semitones (decision 160, every stage's since decision 185 step 6): where it plays, as its mode says, in place
   * where it can be, else played again as changed.
   */
  function setTranspose(to: number) {
    const was = perf.transpose;
    set({ ...perf, transpose: to });
    if (!playback.playing(key) || !began) return;
    const at = transposeLive(key, file, began, to, transposeMode);
    if (!at) return;
    liveTurn = JSON.stringify(perf);
    if (at.backInMs === undefined) return;
    setTimeout(() => {
      // (once: back to what it was, unless it was moved again meanwhile)
      if (perf.transpose !== to) return;
      set({ ...perf, transpose: was });
      liveTurn = JSON.stringify(perf);
    }, at.backInMs);
  }

  /** Its pinned parts' knobs set by the page it stands on (an instrument's own knobs), heard there already: kept, not played again. */
  export function retune(knobs: Readonly<Record<string, number>> | undefined) {
    const voicings = perf.voicings.map((v) => {
      if (pinned[v.part] === undefined || pinned[v.part] !== v.to) return v;
      const { knobs: _, ...rest } = v;
      return knobs && Object.keys(knobs).length ? { ...rest, knobs: { ...knobs } } : rest;
    });
    set({ ...perf, voicings });
    liveTurn = JSON.stringify(perf);
  }

  /**
   * A processor's ministage (decision 190 step 3): its subject's controls opened as it starts, drawn on the front panel and
   * not again on its card; the parts it runs on (their level in the mix row, as any part's).
   */
  const subjectParts = $derived(mini && subject ? parts.filter((p) => eventsOfPart(perf, p.id).includes(subject)) : []);
  $effect(() => {
    if (!mini || !subject || opened) return;
    const p = subjectParts[0];
    const n = p ? eventsOfPart(perf, p.id).indexOf(subject) : -1;
    if (p && n >= 0 && engineOfStage(subject) === undefined) untrack(() => openStage(`events:${p.id}`, n, subject));
  });

  /**
   * Played as saved, to compare with Play on its transport, which plays it as it is now (the owner's ask of 2026-12-23):
   * what the page starts it as, under a key of its own, so the stage's own changes stay as they are.
   */
  const savedKey = $derived(`${key}#saved`);
  const savedOn = $derived(playback.playing(savedKey) || playback.preparing === savedKey);
  async function playSaved() {
    if (savedOn) return playback.stop();
    problem = '';
    try {
      // (as the tree's ▶ plays it, what it starts as here: decision 201)
      await playAsSaved({
        ...(page && isItem(page) ? { page } : {}),
        key: savedKey,
        title: `${title}, as saved`,
        file,
        ...(text !== undefined ? { text } : {}),
        performance: $state.snapshot(defaults) as Performance,
        from,
      });
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    }
  }

  /** Played from where Play starts it, or stopped where it plays: what an instrument's Hear does. */
  export function hear(): Promise<void> {
    if (playing || busy) return Promise.resolve(playback.stop());
    return play();
  }

  /**
   * Played again as changed where it can't change in place (the owner's ask, 2026-12-22): from where it plays, at its
   * next bar, what plays now going on until then; from where Play starts it when it isn't playing. Never from the top.
   */
  let againLater: ReturnType<typeof setTimeout> | undefined;
  /**
   * A change it can't hear in place, waiting while it plays (the owner's ask of 2026-12-23): the changes bar offers
   * Restart, which plays it again from its next bar, every change heard; nothing cuts what plays until then.
   */
  let waiting = $state(false);
  /** What waits beyond the play's own changes (the click, a tempo past its text's range). */
  let waitingFor = $state.raw<ReadonlySet<ChangeKind>>(new Set());
  function waitRestart(kind?: ChangeKind) {
    if (!playback.playing(key) || recording) return;
    waiting = true;
    if (kind) waitingFor = new Set([...waitingFor, kind]);
  }
  $effect(() => {
    if (!playing) ((waiting = false), (waitingFor = new Set()));
  });
  function playAgain() {
    clearTimeout(againLater);
    const at = playback.playing(key) && !recording ? playback.at() : undefined;
    if (at === undefined) return void play();
    const bar = barSecondsOf(file, perf.tempo);
    const lap = duration > 0 && perf.loop ? duration : 0;
    const to = nextBarAt(at, bar, lap);
    const start = lap > 0 && to >= lap ? 0 : to;
    // (asked a little before the bar: a start takes about that long to be heard)
    // (a Stop pressed while it waits for the bar holds)
    const { stops } = playback;
    againLater = setTimeout(() => playback.stops === stops && playback.playing(key) && void play(false, start), Math.max(0, (to - at) * 1000 - AGAIN_AHEAD));
  }
  /** How long before the bar a play started again is asked for, ms. */
  const AGAIN_AHEAD = 150;
  $effect(() => () => clearTimeout(againLater));

  async function play(record = false, start = from) {
    clearTimeout(againLater);
    waiting = false;
    waitingFor = new Set();
    problem = '';
    if (setupLine && setupLine.verdict !== 'clear') {
      problem = setupLine.says;
      return;
    }
    try {
      began = $state.snapshot(perf) as Performance;
      await perform(file, perf, { key, title, from: start, ...(page ? { page: page.name } : preset ? { page: preset.name } : {}) }, record, played);
      recording = record && playsLive(key);
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    }
  }
  // a take (decision 116): played live and recorded from its first frame, its moves kept, until Stop keeps it
  let recording = $state(false);
  $effect(() => {
    if (!playing && !busy) recording = false;
  });
  const lastTake = $derived(takes.last?.key === key ? takes.last : null);
  const renderedTake = $derived(lastTake && takes.rendered ? takes.rendered : null);
  let renderingTake = $state(false);
  async function renderTakeIt() {
    problem = '';
    renderingTake = true;
    try {
      await renderTake();
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    } finally {
      renderingTake = false;
    }
  }
  // the take's knob moves kept as sweeps (decision 124): on the voices, and on the performance's page where it is one
  let sweeping = $state(false);
  const takeSweeps = $derived(lastTake ? lastTake.take.moves.filter((m) => 'knob' in m && m.knob !== undefined && m.voicing !== undefined).length : 0);
  async function keepSweeps() {
    if (!lastTake) return;
    problem = '';
    sweeping = true;
    try {
      const r = await sweepsOfTake(lastTake);
      if (!r.sweeps.size) return void (problem = r.problems.length ? `No sweep kept: ${r.problems.join('; ')}.` : 'No knob of cells moved in that take.');
      const next = { ...perf, voicings: perf.voicings.map((v, i) => (r.sweeps.has(i) ? { ...v, sweeps: { ...(v.sweeps ?? {}), ...r.sweeps.get(i)! } } : v)) };
      set(next);
      if (preset) await updatePerformance(preset, preset.source && 'page' in preset.source ? preset.source.page : key, next);
      if (r.problems.length) problem = `Not every move kept: ${r.problems.join('; ')}.`;
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    } finally {
      sweeping = false;
    }
  }
  const letGo = (i: number, v: Voicing, name: string) => {
    const { [name]: _, ...sweeps } = v.sweeps ?? {};
    changeVoice(i, { sweeps });
  };
  // the tempo moved while it plays live (cells' decision 127): set in place, one move at a time, ending on the last
  let tempoLater: ReturnType<typeof setTimeout> | undefined;
  const tempoTo = latest(async (now: Performance) => {
    clearTimeout(tempoLater);
    // (where it can't move in place, played again as changed once the slider settles)
    if (!(await tempoLive(key, file, now))) tempoLater = setTimeout(() => waitRestart('tempo'), 200);
  });
  // a click on its beats (decision 187), off unless asked for: a line of cells' kit mixed into the text it plays from
  let click = $state(false);
  /** What its changes bar lists: its changes, and what else waits for Restart (the click). */
  const listed = $derived([
    ...(changedHere ? openChanges : []),
    ...(waitingFor.has('click') ? [{ id: 'click', label: click ? 'The click added' : 'The click taken off', waits: true }] : []),
  ]);
  const played = $derived.by((): ScoreText | undefined => {
    if (!text || !click) return text;
    const m = file.meters[0];
    const meter = m ? `${m.numerator}/${m.denominator}` : '4/4';
    return typeof text === 'string' ? withClick(text, meter) : { ...text, text: withClick(text.text, meter) };
  });
  // the transport its score's text offers (decision 187): its tempo's and swing's free()s on its bar
  const transport = $derived(text ? transportOf(typeof text === 'string' ? text : text.text) : null);
  function setTempo(v: number) {
    set({ ...perf, tempo: v });
    if (!playsLive(key)) return;
    liveTurn = JSON.stringify(perf);
    tempoTo($state.snapshot(perf) as Performance);
  }

  // changed while it plays: played again as changed, once the changes settle
  let last = '';
  $effect(() => {
    const now = JSON.stringify(perf);
    const was = last;
    last = now;
    if (!was || now === was) return;
    if (now === liveTurn) return; // (turned live: heard already)
    if (!playback.playing(key)) return;
    const snap = () => $state.snapshot(untrack(() => perf)) as Performance;
    // (stopped while the change settled: it stays stopped)
    const again = (live: typeof mixLive) => {
      const { stops } = playback;
      // (else its piece written anew from its notes, its processors of events in it, and swapped in on its beat where it
      // plays alone on cells' shell: an Arpeggiator's rate, a processor added or taken off; the stage plan's step 1.2)
      if (playback.playing(key))
        void live(key, snap())
          .then((ok) => ok || (playback.stops === stops && reloadLive(key, file, snap())))
          .then((ok) => ok || playback.stops !== stops || waitRestart());
    };
    // (only its mix changed: its strips swapped in on its beat where it plays alone on cells' shell, decision 184)
    const unmixed = (x: string) => JSON.stringify({ ...JSON.parse(x), mix: undefined });
    if (unmixed(now) === unmixed(was)) {
      const t = setTimeout(() => again(mixLive), 60);
      return () => clearTimeout(t);
    }
    // (its parts of cells put on other instruments of cells, or off, swapped in on its beat where it plays from its text, #272)
    const t = setTimeout(() => again(voicesLive), 200);
    return () => clearTimeout(t);
  });

  // its start moved while it plays: played again from there
  let lastFrom = untrack(() => from);
  $effect(() => {
    const f = from;
    if (f === lastFrom) return;
    lastFrom = f;
    if (untrack(() => playback.playing(key))) void play();
  });

  // its score changed while it plays (a drum pattern's steps, decision 118): swapped in on its beat where it plays live,
  // else played again as changed, once the changes settle
  let lastFile = untrack(() => file);
  $effect(() => {
    const f = file;
    if (f === lastFile) return;
    lastFile = f;
    if (!untrack(() => playback.playing(key))) return;
    const t = setTimeout(() => {
      const { stops } = playback;
      void reloadLive(key, f, $state.snapshot(untrack(() => perf)) as Performance).then((ok) => ok || playback.stops !== stops || waitRestart());
    }, 120);
    return () => clearTimeout(t);
  });

  async function keepAs(name = naming) {
    if (!page) return;
    const at = await savePerformance(page, perf, name);
    naming = '';
    if (at) openPerformance(at);
  }
  const rendered = $derived(perf.voicings.some((v) => targetOf(v.to)?.kind !== 'midi' && !!targetOf(v.to)) || audioParts.length > 0);
  const pick = (t: AuditionTarget) => chosen.choose(t);
  // the clock it runs on (decision 080): a device leading, its tempo and its Start; or this computer sending one
  const leader = $derived(clocks.leader());
  const led = $derived(clocks.leading());
  const sendsTo = $derived(clocks.leads() ? (clocks.chosen?.followers ?? []).map((f) => f.split('/').pop()).join(', ') : '');
  const isArmed = $derived(armed.key === key);
  function arm(on: boolean) {
    if (!on) return armed.disarm();
    problem = '';
    armed.arm(file, perf, { key, title, ...(page ? { page: page.name } : preset ? { page: preset.name } : {}) }, (why) => (problem = why), played);
  }
  $effect(() => {
    // re-armed as changed, so its Start plays it as it stands now
    if (armed.key === key) arm(true);
    void perf;
  });
  $effect(() => () => {
    if (armed.key === key) armed.disarm();
  });

  // each part a line, its instrument chosen there; the part chosen highlighted, its voices and knobs open under it
  const chosenPart = $derived(parts.find((p) => p.id === selected) ?? parts[0]);

  // the stage as its table or as a graph (decision 189), the same play either way; the choice kept in this browser for
  // every stage, the table first, and a stage as narrow as a phone's the table whatever was kept
  let lens = $state<'table' | 'graph'>(keptText('lens.stage') === 'graph' ? 'graph' : 'table');
  const setLens = (l: 'table' | 'graph') => ((lens = l), keepText('lens.stage', l));
  const narrow = new MediaQuery('max-width: 640px');
  /** The rack's columns as tabs when narrow (decision 190): the score's parts, then its audio parts and live parts. */
  // the parts as columns, one order and one colour each on the table and the graph (decision 193)
  const columns = $derived(
    stageColumns(
      parts,
      audioParts.map((a) => a.name),
      liveParts.map((x) => x.name ?? ''),
      mixGroups,
      mixNameOf,
    ),
  );
  const columnFor = $derived(new Map(columns.map((c) => [c.id, c])));
  const columnKeys = $derived(columns.map((c) => c.id));
  const placed = (id: string) => (narrow.current ? 2 : (columnFor.get(id)?.at ?? 0) + 2);
  const colourOf = (id: string) => columnFor.get(id)?.colour ?? 'var(--accent)';
  // every card's face open where the rack has room for them (the owner's ask, 2026-12-22): a column this wide at least,
  // measured on the stage's own width, which its page sets and its faces don't move
  let partsWidth = $state(0);
  let performerEl = $state<HTMLElement>();
  // (read a frame later, not bound: the faces it opens move the page's layout within the observer's own frame)
  $effect(() => {
    const el = performerEl;
    if (!el) return;
    let frame = 0;
    const watch = new ResizeObserver(([e]) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => (partsWidth = Math.round(e!.contentRect.width)));
    });
    watch.observe(el);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
    };
  });
  const ROOMY_COLUMN = 170;
  // (the rows' heads take about half a column)
  // (narrower again by a scrollbar's width or so it stays: the faces it opens must not close it, nor the page shake)
  let roomy = $state(false);
  $effect(() => {
    const column = partsWidth / (columnKeys.length + 0.5);
    const can = !mini && !narrow.current && partsWidth > 0;
    const next = can && (untrack(() => roomy) ? column >= ROOMY_COLUMN - 20 : column >= ROOMY_COLUMN);
    if (next !== untrack(() => roomy)) roomy = next;
  });
  const columnTabs = $derived(columns.map(({ id, label }) => ({ id, label })));
  let tabbed = $state<string>();
  const shownColumn = $derived(tabbed && columnKeys.includes(tabbed) ? tabbed : (chosenPart?.id ?? columnKeys[0] ?? ''));
  function chooseColumn(id: string) {
    tabbed = id;
    if (parts.some((p) => p.id === id)) selected = id;
  }
  /** Whether the stage draws what splits the score and what joins the parts (decision 193): where there is more than one, off a ministage. */
  const arranged = $derived(!mini && parts.length > 1);
  const joined = $derived(!mini && audioLanes && columnKeys.length > 1);
  /** What Arrange gives a part: the track and channel its notes are on. */
  const outletWords = (p: ScorePart): string => `track ${p.track + 1} · ch ${p.channel + 1}`;
  const graphed = $derived(lens === 'graph' && !narrow.current && !mini);
  // what readiness says of each stage and voice, as the setup's computer judges it (decision 189): a page the library
  // lacks, a device not plugged in; an engine's stage is always here
  const knows = $derived(setups.knows());
  const judged = (name: string) => {
    if (engineOfStage(name) !== undefined) return {};
    const { verdict, says } = pageVerdict(name, knows);
    return verdict ? { verdict, ...(says ? { says } : {}) } : {};
  };
  // where a device's sound comes back, from the loaded setup's routes (decision 189, setups and stages step 4)
  const withBack = (device: string) => {
    const back = backOf(device, setups.loadedPage()?.routes ?? [], knows);
    return back ? { back } : {};
  };
  // a device as a stage of audio: where its send goes out and its return comes back, or why it can't (decision 185)
  const hardwareSub = (name: string) => {
    if (!isDeviceStage(name)) return {};
    const r = hardwareRouteOf(name, setups.loadedPage()?.routes ?? []);
    return 'why' in r ? { sub: 'no send and return', verdict: 'warn' as const, says: r.why } : { sub: `via ${titleOf(r.via)} · out ${r.out.join('–')} · back ${r.in.join('–')}` };
  };
  const stageOf = (name: string) => ({ name, title: titleOf(name), ...(name === subject ? { subject: true } : {}), ...judged(name), ...hardwareSub(name) });
  const voiceOf = (to: string, pin = false): GraphVoice => {
    const t = targetOf(to);
    if (!t) return { title: to, sub: 'not here', heard: false, verdict: 'warn', says: `${titleOf(to)} is not here` };
    return {
      title: t.label,
      sub: kindWords(t),
      heard: t.kind !== 'midi',
      ...(t.kind === 'midi' && t.device ? { device: t.device, deviceTitle: t.group, ...withBack(t.device) } : {}),
      ...(engineOfStage(to) === undefined && pageNamed(to) ? { page: to } : {}),
      ...(pin ? { subject: true } : {}),
      ...(t.kind === 'midi' && t.device ? judged(t.device) : pageNamed(to) ? judged(to) : {}),
    };
  };
  const BY_WORDS = { range: 'by key', drum: 'by drum', velocity: 'by velocity', copy: 'a copy each' } as const;
  /** A chain of events' stages for the graph, a group's saying how it splits. */
  const stagedAt = (where: string) => {
    const { stages, values } = chainAt(where);
    return stages.map((name, i) => {
      if (name !== ARRANGE_STAGE) return stageOf(name);
      const g = groupOf(values[i]);
      return { ...stageOf(name), sub: `${BY_WORDS[g.by]} · into ${g.parts.length}` };
    });
  };
  /** A chain of audio's stages for the graph, a Crossover's saying its parts. */
  const soundAt = (where: string) => {
    const { stages, values } = chainAt(where);
    return stages.map((name, i) =>
      name === CROSSOVER_STAGE ? { ...stageOf(name), title: audioTitle(where, i, name), sub: soundGroupWords(soundGroupOf(values[i])) } : stageOf(name),
    );
  };
  /** What the graph draws, drawn or not: the current setup's stage takes it while it plays (decision 201). */
  const graphIn = $derived.by((): StageGraphIn | undefined => {
    if (!graphed && !playing && !busy) return undefined;
    const scored = parts.map((p): GraphPart => ({
      id: p.id,
      label: p.label,
      colour: colourOf(p.id),
      from: { kind: 'score', note: String(p.notes) },
      inputs: [
        ...(keysShown && handsVoice?.part.id === p.id ? [{ id: KEYS_INPUT, title: 'This computer’s keys', sub: 'on the part chosen' }] : []),
        ...partInputsOf(perf, p.id).map((x) => ({ ...inputOfPage(x.from, knows), sub: 'a controller' })),
      ],
      events: stagedAt(`events:${p.id}`),
      voices: voicesOf(p).map(({ v, i }) => {
        const x = { ...voiceOf(v.to, pinned[p.id] === v.to), key: String(i) };
        const more = [zoneWords(p.id, v.zone), v.transpose ? intervalName(v.transpose) : undefined].filter(Boolean);
        return more.length ? { ...x, sub: [x.sub, ...more].filter(Boolean).join(' · ') } : x;
      }),
      ...(perf.splits?.[p.id] ? { split: true } : {}),
      audio: soundAt(`part:${p.id}`),
      ...(strip(p) || mixedHere(p) ? { strip: { level: strip(p)?.level ?? 1, mute: !!strip(p)?.mute, solo: !!strip(p)?.solo } } : {}),
    }));
    const live = liveParts.map((x, at): GraphPart => ({
      id: `live:${x.name ?? at}`,
      label: x.name ?? `Live ${at + 1}`,
      colour: colourOf(liveColumn(x.name ?? '')),
      from: {
        kind: 'live',
        title: x.from === COMPUTER ? 'This computer’s keys' : fromWords(x.from!),
        ...(x.channel !== undefined && !Array.isArray(x.channel) ? { sub: `played live · ch ${x.channel}` } : {}),
        ...(x.from && x.from !== COMPUTER ? judged(x.from) : {}),
      },
      inputs: liveInputsOf(perf, x.name!)
        .slice(1)
        .map((i) => inputOfPage(i.from, knows)),
      events: (x.chain?.events ?? []).map(stageOf),
      voices: liveTargetOf(x) ? [voiceOf(liveTargetOf(x)!)] : [],
      audio: [],
    }));
    const audio = audioParts.map((a): GraphPart => ({
      id: `audio:${a.name}`,
      label: a.name,
      colour: colourOf(audioColumn(a.name)),
      from:
        'recording' in a.audio
          ? { kind: 'audio', title: titleOf(a.audio.recording), sub: 'a recording', page: a.audio.recording, ...judged(a.audio.recording) }
          : { kind: 'audio', title: audioInWords(a.audio, titleOf), sub: 'this computer’s input' },
      events: [],
      voices: [],
      audio: soundAt(`audio:${a.name}`),
      strip: { level: audioStrip(a.name)?.level ?? 1, mute: !!audioStrip(a.name)?.mute, solo: !!audioStrip(a.name)?.solo },
    }));
    return {
      score: { title, sub: `${parts.length} part${parts.length === 1 ? '' : 's'}`, ...(page ? { page: page.name, subject: !subject && !own } : {}) },
      every: [
        ...(perf.transpose || transposeShown ? [{ name: TRANSPOSE_STAGE, title: 'Transpose', sub: intervalName(perf.transpose ?? 0), knobs: partShifts }] : []),
        ...stagedAt('events:play'),
      ],
      // (in the columns' order, a group's parts together)
      parts: [...scored, ...audio, ...live].sort((a, b) => (columnFor.get(a.id)?.at ?? 0) - (columnFor.get(b.id)?.at ?? 0)),
      groups: mixGroups.map((g) => ({
        id: `group:${g.name}`,
        label: g.name,
        colour: 'var(--soft)',
        // (its rows as its columns stand)
        parts: g.parts
          .flatMap((name) => {
            const inner = groupNamed(name);
            const id = inner ? groupSpan(inner)[0] : columnKeys.find((x) => mixNameOf(x) === name);
            return id === undefined ? [] : [{ id: inner ? `group:${name}` : id, at: columnKeys.indexOf(id) }];
          })
          .sort((a, b) => a.at - b.at)
          .map((x) => x.id),
        audio: soundAt(`group:${g.name}`),
        strip: { level: g.level ?? 1, mute: !!g.mute, solo: !!g.solo },
      })),
      mixed: audioLanes,
      main: (perf.mix?.main ?? []).map(stageOf),
      sends: mixEffects.map((e) => ({
        name: `effect:${e.name}`,
        title: e.name,
        sub: e.audio.map((a, n) => audioTitle(`effect:${e.name}`, n, a)).join(' · '),
        back: true,
        rows: columns.flatMap((c) => {
          const part = partOf(c.id);
          const name = mixNameOf(c.id);
          if (name === undefined || (part && !sendable(part))) return [];
          return [{ label: c.label, colour: c.colour, part: c.id, plain: true, level: sendsFrom(name).find((x) => x.name === e.name)?.amount ?? 0 }];
        }),
      })),
      output: rendered ? (ownOutput ? titleOf(ownOutput) : 'the app’s output') : 'its devices’ own outputs',
      ...(rendered && ownOutput ? { outputPage: ownOutput } : {}),
    };
  });
  /** How far a part's knob on the play's Transpose reaches, semitones each way. */
  const SHIFT = 24;
  const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
  /** What the Transpose comes to on each part (cell-universe#442): the play's and its first voice's own; none on drums, kept on their keys. */
  const partShifts = $derived(
    Object.fromEntries(
      parts.flatMap((p) => {
        const first = voicesOf(p)[0]?.v;
        if (p.drums || !first) return [];
        const within = (n: number) => Math.max(-SHIFT, Math.min(SHIFT, n));
        const value = (perf.transpose ?? 0) + (first.transpose ?? 0);
        return [[p.id, { value: within(value), lo: -SHIFT, hi: SHIFT, rest: within(perf.transpose ?? 0), words: signed(value) }]];
      }),
    ),
  );
  /** A part's knob turned: its voices moved by as much, each kept as far from the others as it was, the play's own as it is. */
  function turnPart(id: string, to: number) {
    const now = partShifts[id]?.value;
    if (now === undefined || now === to) return;
    set({ ...perf, voicings: perf.voicings.map((v) => (v.part === id ? shiftedBy(v, to - now) : v)) });
  }
  // what its processors of events hold (cell-universe#442): a sequencer its steps, the others the notes given to them or
  // the chord they give, read from each part's notes stage by stage while the graph is drawn
  const insides = new Insides();
  const passing = $derived.by((): Passing[] => {
    if (!graphed) return [];
    const all = (where: string) => {
      const { stages, values } = chainAt(where);
      return stages.map((stage, n) => ({ where, n, stage, values: values[n] }));
    };
    return parts
      .filter((p) => voicesOf(p).length)
      .map((part) => ({ part, stages: [...all('events:play'), ...all(`events:${part.id}`)] }))
      .filter((p) => p.stages.length);
  });
  // (asked again only where a chain, its values or how it is played says something else)
  const passingKey = $derived(JSON.stringify([passing.map((p) => [p.part.id, p.stages]), perf.tempo, perf.swing, perf.transpose]));
  const INSIDES_MS = 250;
  $effect(() => {
    const f = file;
    void passingKey;
    // (and as a processor's own page is changed)
    for (const name of eventNames) pageNamed(name);
    const asked = untrack(() => ({ passing, play: { tempo: perf.tempo, swing: perf.swing, transpose: perf.transpose ?? 0 } }));
    if (!asked.passing.length) return untrack(() => insides.clear());
    const wait = setTimeout(() => void insides.read(f, asked.passing, asked.play), INSIDES_MS);
    return () => clearTimeout(wait);
  });
  /** The keys each holds now, by `insideKey`, followed a frame at a time as it plays. */
  let holding = $state.raw<Readonly<Record<string, readonly number[]>>>({});
  $effect(() => {
    const all = Object.entries(insides.of);
    if (!playing || !all.length) return void (holding = {});
    let frame = 0;
    let said = '';
    const follow = () => {
      const t = playback.at();
      const now = Object.fromEntries(all.map(([k, x]) => [k, t === undefined ? [] : x.keys(t)]));
      const says = JSON.stringify(now);
      if (says !== said) {
        said = says;
        holding = now;
      }
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  });
  type Place = { readonly where: string; readonly n: number };
  /** A sequencer's piece at a place, where one stands there. */
  const sequencerAt = ({ where, n }: Place) => sequencers[chainAt(where).stages[n] ?? ''];
  /** Whether a processor shows what it holds on its node; one of the play's own that is no sequencer says it on each part's row. */
  const showsInside = (at: ChainPlace): boolean => {
    const x = at.chain === 'every' || at.chain === 'events' ? placeOf(at) : undefined;
    return !!x && (sequencerAt(x) !== undefined || (at.chain === 'events' && !!insides.of[insideKey(x.where, x.n, at.part!)]));
  };
  /** What one holds of a part now: the keys by hand over the score's, where they are what goes through it. */
  const heldNow = ({ where, n }: Place, part: string) => {
    const id = insideKey(where, n, part);
    const x = insides.of[id];
    if (!x) return undefined;
    const h = handsVoice;
    if (x.kind === 'held' && h?.part.id === part && where === `events:${part}` && hands.playing(handsId) && chainAt(where).stages[n] === handsThrough(h.v).through) {
      const by = hands.held.size ? [...hands.held].sort((a, b) => a - b) : hands.latched;
      if (by.length) return { kind: x.kind, keys: by };
    }
    return { kind: x.kind, keys: holding[id] ?? [] };
  };
  const graph = $derived(graphed && graphIn ? stageGraphOf(graphIn, showsInside) : undefined);
  // (what it needs of a setup, read as it stands, for a layer that arms it: decision 201)
  $effect(() => {
    const name = subject ?? page?.name;
    if (!name || seed || mini) return;
    stagesNow.sayNeeds(name, needsOf(parts.map((p) => ({ voices: voicesOf(p).map(({ v }) => voiceOf(v.to)), audio: soundAt(`part:${p.id}`) }))));
  });
  // (playing, its tree on the current setup's stage, till another plays or it stops: decision 201)
  $effect(() => {
    // (said as it starts too: the page may be left before its first note, and it plays on)
    if ((playing || busy) && graphIn && hasTransport) stagesNow.say({ key, title, ...(page ? { page: page.name } : {}), input: $state.snapshot(graphIn) as StageGraphIn });
  });
  // the wires into a device lit while the app sees MIDI pass to it (decision 189, setups and stages step 4): traffic
  // watched while the graph is drawn
  $effect(() => (graphed ? traffic.watch() : undefined));
  const graphDevices = $derived([...new Set((graph?.nodes ?? []).filter((n) => n.kind === 'device' && n.page).map((n) => n.page!))]);
  const graphBusy = $derived(graphDevices.length ? busyOf(graphDevices) : new Set<string>());
  // what the graph lights as it plays: each part heard (on, not muted, soloed where any is) and its meter's share
  const sounding = $derived(
    new Set(
      playing
        ? [
            ...parts.filter((p) => voicesOf(p).length && !silentIn(perf, stripName(perf, p.id))).map((p) => p.id),
            ...audioParts.filter((a) => !silentIn(perf, a.name)).map((a) => `audio:${a.name}`),
          ]
        : [],
    ),
  );
  const levels = $derived.by(() => {
    const out: Record<string, number> = {};
    if (liveLevels.key === key) for (const p of parts) out[p.id] = meterShare(Math.max(0, ...voicesOf(p).map(({ i }) => liveLevels.of[i] ?? 0)));
    for (const g of mixGroups) if (audioMeters.of[g.name]) out[`group:${g.name}`] = meterShare(audioMeters.of[g.name]!.out);
    for (const a of audioParts) if (audioMeters.of[a.name]) out[`audio:${a.name}`] = meterShare(audioMeters.of[a.name]!.out);
    return out;
  });
  // the graph's edits (decision 189 step 3), each the table's own, at the place in the chain the graph names
  const partOf = (id: string | undefined) => parts.find((p) => p.id === id);
  const liveAt = (id: string | undefined) => liveParts.findIndex((x, at) => `live:${x.name ?? at}` === id);
  const audioPartOf = (id: string | undefined) => audioParts.find((a) => `audio:${a.name}` === id);
  /** A chain's stages as kept (the play's own Transpose not among them). */
  const chainOf = (at: ChainPlace): readonly string[] => {
    if (at.chain === 'every') return perf.events ?? [];
    if (at.chain === 'main') return perf.mix?.main ?? [];
    if (at.chain === 'group') return groupNamed(at.part!.slice(6))?.audio ?? [];
    const p = partOf(at.part);
    if (at.chain === 'events') return p ? eventsOfPart(perf, p.id) : (liveParts[liveAt(at.part)]?.chain?.events ?? []);
    return p ? audioOf(p) : (audioPartOf(at.part)?.stages ?? []);
  };
  const setChain = (at: ChainPlace, next: readonly string[]) => {
    if (at.chain === 'every') return setOwnEvents(next);
    if (at.chain === 'main') return setMain(next);
    if (at.chain === 'group') return set(withGroupAudio(perf, at.part!.slice(6), next));
    const p = partOf(at.part);
    if (at.chain === 'events') {
      if (p) return setEvents(p, next);
      const k = liveAt(at.part);
      const x = liveParts[k];
      if (x) changeLive(k, withLiveEvents(x, next));
      return;
    }
    if (p) return setAudio(p, next);
    const a = audioPartOf(at.part);
    if (a) changeAudioPart(a.name, { stages: [...next] });
  };
  /** A place's index among its chain's stages as kept: the graph counts the play's own Transpose first, where it is set. */
  const keptIndex = (at: ChainPlace) => (at.chain === 'every' ? at.index - (perf.transpose || transposeShown ? 1 : 0) : at.index);
  /** What a "+" on a wire offers: processors of events or of audio as fit there, those not on its chain; none where the table offers none. */
  const graphOffers = (at: ChainPlace): readonly { readonly value: string; readonly title: string }[] => {
    const on = chainOf(at);
    const audio = at.chain === 'audio' || at.chain === 'group' || at.chain === 'main';
    if (on.length >= (audio ? CHAIN_MOST : STAGE_MOST)) return [];
    const p = partOf(at.part);
    if (at.chain === 'audio' && p && !voicesOf(p).some(({ v }) => !!targetOf(v.to)?.cells)) return [];
    const pages = (audio ? audioProcessors : at.chain === 'events' && p?.drums ? [] : processors).map((x) => ({ value: x.name, title: x.title }));
    const own = (audio ? [CROSSOVER_STAGE] : at.chain === 'events' && !p ? [] : [ARRANGE_STAGE, MERGE_STAGE]).map((value) => ({ value, title: titleOf(value) }));
    return [...own, ...pages].filter((x) => !on.includes(x.value));
  };
  const graphInsert = (at: ChainPlace, name: string) => {
    const on = chainOf(at);
    const k = Math.max(0, Math.min(on.length, keptIndex(at)));
    setChain(at, [...on.slice(0, k), name, ...on.slice(k)]);
  };
  const graphRemove = (n: GraphNode) => {
    if (n.voice !== undefined) return removeVoice(Number(n.voice));
    if (!n.at) return;
    const k = keptIndex(n.at);
    if (k < 0) return ((transposeShown = false), setTranspose(0));
    setChain(
      n.at,
      chainOf(n.at).filter((_, j) => j !== k),
    );
  };
  /** Where a stage's face opens, as the table's cards name it. */
  const placeOf = (at: ChainPlace): { readonly where: string; readonly n: number } | undefined => {
    if (at.chain === 'every') return keptIndex(at) < 0 ? undefined : { where: 'events:play', n: keptIndex(at) };
    if (at.chain === 'main') return { where: 'main', n: at.index };
    if (at.chain === 'group') return { where: at.part!, n: at.index };
    if (at.chain === 'events') return partOf(at.part) || liveAt(at.part) >= 0 ? { where: `events:${at.part}`, n: at.index } : undefined;
    return partOf(at.part) ? { where: `part:${at.part}`, n: at.index } : at.part ? { where: at.part, n: at.index } : undefined;
  };
  /** The node whose face is open under the graph (decision 200), by id: one at a time; none, that of the stage opened on the table. */
  let nodeOpen = $state<string>();
  const stageOpened = (n: GraphNode) => {
    const pl = n.at && placeOf(n.at);
    return !!pl && opened?.where === pl.where && opened.n === pl.n;
  };
  const graphOpened = (n: GraphNode) => (nodeOpen === undefined ? stageOpened(n) : nodeOpen === n.id);
  const graphOpen = (n: GraphNode) => {
    if (graphOpened(n)) {
      if (stageOpened(n)) opened = null;
      return void (nodeOpen = undefined);
    }
    nodeOpen = n.id;
    const pl = n.at && placeOf(n.at);
    const name = n.at && chainOf(n.at)[keptIndex(n.at)];
    opened = pl && name ? { where: pl.where, n: pl.n, name } : null;
    // (turned through nothing, it stays while its face is open)
    if (n.at?.chain === 'every' && !pl) transposeShown = true;
  };
  /** A stage dragged in the graph may move: any but the page's own and the play's Transpose. */
  const graphCanMove = (n: GraphNode) => !!n.at && !n.subject && keptIndex(n.at) >= 0;
  /** A stage moved: taken out of its chain and put in at its new place, in its own chain or another part's of its kind. */
  const graphMove = (n: GraphNode, to: ChainPlace) => {
    if (!n.at) return;
    const name = chainOf(n.at)[keptIndex(n.at)];
    if (!name) return;
    const same = n.at.chain === to.chain && n.at.part === to.part;
    if (!same && (chainOf(to).includes(name) || !graphOffers(to).some((o) => o.value === name))) return;
    // (what it is set to goes with it, a group's parts too)
    const from = placeOf(n.at);
    const here = from ? chainAt(from.where).values[from.n] : undefined;
    setChain(
      n.at,
      chainOf(n.at).filter((_, j) => j !== keptIndex(n.at!)),
    );
    graphInsert(to, name);
    const at = placeOf(to);
    if (same || !here || !at) return;
    const put = chainAt(at.where).stages.indexOf(name);
    if (put >= 0) setValuesAt(at.where, put, () => here);
  };
  /** Whether a stage has controls where it is used: a processor of audio's, a group's, or one of events written in cells. */
  const hasControls = (n: GraphNode) => {
    const name = n.at && placeOf(n.at) && chainOf(n.at)[keptIndex(n.at)];
    if (!name) return false;
    return (
      n.at!.chain === 'audio' ||
      n.at!.chain === 'group' ||
      n.at!.chain === 'main' ||
      name === ARRANGE_STAGE ||
      name === MERGE_STAGE ||
      (engineOfStage(name) === undefined && !!(pageNamed(name) as ItemPage | undefined)?.cells)
    );
  };
  /** The voices a node of instruments stands for: its own, or a device's, each with its part. */
  const voicesAt = (n: GraphNode) =>
    n.kind === 'instrument' && n.voice !== undefined
      ? perf.voicings.flatMap((v, i) => (String(i) === n.voice ? [{ v, i }] : []))
      : n.kind === 'device'
        ? perf.voicings.flatMap((v, i) => (n.rows?.some((r) => r.part === v.part) && targetOf(v.to)?.device === n.page ? [{ v, i }] : []))
        : [];
  const graphHref = (name: string) => {
    const p = pageNamed(name);
    return engineOfStage(name) === undefined && p ? pageHref(p) : undefined;
  };
  $effect(() => {
    if (chosenPart && selected !== chosenPart.id) selected = chosenPart.id;
  });
  /** The targets that fit a part, by id, shown first where its voice is chosen: drums for drums, else those named for its range. */
  const fitting = (part: ScorePart): string[] => suggestionsFor(part, targets).map((t) => t.id);

  // one set of keys, played by hand on a part's instrument (#235's companion): its first voice of cells, or a device's
  // voice on its channel; heard alone, beside the performance, a part's knobs its voice's
  const handsPart = $derived(selected ?? null);
  const handsVoice = $derived.by(() => {
    const part = parts.find((p) => p.id === handsPart);
    return (part && handsVoiceOf(perf, part, targetOf)) ?? null;
  });
  const handsId = $derived(handsVoice ? `${key}#${handsVoice.part.id}` : '');
  /** Its keys from the C at or below the part's lowest note to the C at or above its highest, two octaves at least. */
  const handsSpan = $derived.by(() => {
    if (!handsVoice) return null;
    const [lo, hi] = handsVoice.part.range;
    const low = lo - (((lo % 12) + 12) % 12);
    return { low, high: Math.max(low + 24, hi + ((12 - (hi % 12)) % 12)) };
  });
  /** Whether this computer's keys stand under the stage, an input of the part chosen (decision 202). */
  const keysShown = $derived(keys && !mini && !!handsVoice);
  /** The keys' node on the graph, no page's name. */
  const KEYS_INPUT = '#keys';
  const struck = new Struck();
  $effect(() => void (hands.bpm = Math.round(bpm(file.tempos[0]!) * perf.tempo * 100) / 100));
  const strikeKey = (note: number, velocity: number) => handsVoice && struck.strike(hands, handsId, handsVoice, note, velocity);
  const unstrikeKey = (note: number) => struck.letGo(note);
  // (a part chosen anew, or the view gone: what was held let go, its shell closed)
  $effect(() => {
    const id = handsId;
    return () => {
      struck.letAllGo();
      hands.close(id);
    };
  });
  /** A MIDI note by its name and octave, middle C C4: `E4`. */
  const noteName = (n: number) => `${KEY_NAMES[n % 12]}${Math.floor(n / 12) - 1}`;
  // the keys of a part on an instrument of cells go through its lane's first processor of events, as its notes do
  // (decision 185 step 6): its own piece over the keys held, its `&held` or `&in`; note for note where it has none
  $effect(() => {
    const h = handsVoice;
    const id = handsId;
    if (!h?.target.cells) return;
    // (with the values its card sets here, decision 186: a control moved opens the keys' shell anew at the next key)
    const { through: first, values: here } = handsThrough(h.v);
    if (untrack(() => hands.through[id]) !== first || JSON.stringify(untrack(() => hands.values[id])) !== JSON.stringify(here)) hands.choose(id, first, here);
  });
  /** The devices put on a part (decision 202), by their ports: theirs alone, not the part chosen's. A live part's is, while it plays. */
  const putOn = $derived.by(() => {
    const names = new Set([...parts.flatMap((p) => partInputsOf(perf, p.id)), ...(playing ? liveParts.flatMap((x) => liveInputsOf(perf, x.name!)) : [])].map((x) => x.from));
    return new Set(
      devices
        .pages()
        .filter((d) => names.has(d.name))
        .flatMap((d) => [devices.foundFor(d)?.input?.id, devices.portsOf(d, 'played')?.input?.id]),
    );
  });
  // a keyboard's or pads' MIDI, heard on any input but those put on a part, plays the part the keys play: only listened to
  $effect(() => {
    const midi = devices.midi;
    if (!midi || !handsVoice) return;
    return midi.tap((m) => {
      if (m.dir !== 'rx' || untrack(() => putOn).has(m.id)) return;
      const [status = 0, note = 0, velocity = 0] = m.data;
      const kind = status & 0xf0;
      if (kind === 0x90 && velocity > 0) strikeKey(note, velocity);
      else if (kind === 0x80 || kind === 0x90) unstrikeKey(note);
    });
  });
  // the controllers put on its parts, heard while the stage is open (decision 202)
  // (changed, heard on as it is now: what is held stays held; let go of as the stage closes)
  let unhear = () => {};
  let heardAs = '';
  $effect(() => {
    void devices.found;
    if (heardAs !== key) unhear();
    heardAs = key;
    unhear = partInputs.hear(key, 'stage', { performance: $state.snapshot(perf) as Performance, parts, targetOf });
  });
  $effect(() => () => unhear());
</script>

{#snippet activityLight(on: boolean, what: string)}
  <!-- a part's activity light (the stage plan's step 5): lit while what it says passes, read each frame as it plays -->
  <span class="led" class:on data-lit={on || undefined} aria-hidden="true" title={on ? `Lit: ${what} now` : undefined}></span>
{/snippet}

{#snippet eventFace(where: string, n: number, e: string, label: string)}
  <!-- a processor of events' controls where it is used (decision 186's values): an engine's or the Transpose's have none here -->
  {#if engineOfStage(e) === undefined && e !== TRANSPOSE_STAGE && (pageNamed(e) as ItemPage | undefined)?.cells}
    <button
      type="button"
      class="ghost icon"
      aria-label="{titleOf(e)}’s controls on {label}"
      aria-pressed={opened?.where === where && opened.n === n}
      title="Its controls here: kept on this play, heard as it plays again"
      onclick={() => openStage(where, n, e)}
    >
      <Icon name="settings" />
    </button>
    {@render panelToggle(where, n, e)}
    {@render stageFace(where, n, label)}
  {:else if e === ARRANGE_STAGE || e === MERGE_STAGE}
    {@render stageFace(where, n, label)}
  {/if}
{/snippet}

{#snippet panelToggle(where: string, n: number, name: string)}
  <!-- its face on the front panel (decision 190 step 6): kept on the play, drawn there and not on its card -->
  <button
    type="button"
    class="ghost icon panel-toggle"
    aria-label="{titleOf(name)} on the front panel"
    aria-pressed={onPanelAt(where, n)}
    title={onPanelAt(where, n) ? 'On the front panel: its controls there, turned by a controller learned to its slots' : 'Put its controls on the front panel'}
    onclick={() => togglePanel(where, n)}
  >
    <Icon name="tiles" />
  </button>
{/snippet}

{#snippet audioControlsOf(where: string, n: number, name: string, label: string)}
  <!-- a Crossover's face is always on its card -->
  {#if name !== CROSSOVER_STAGE}
    <button
      type="button"
      class="ghost icon"
      aria-label="{titleOf(name)}’s controls on {label}"
      aria-pressed={opened?.where === where && opened.n === n}
      title="Its controls here: kept on this play, moved as it plays"
      onclick={() => openStage(where, n, name)}
    >
      <Icon name="settings" />
    </button>
    {@render panelToggle(where, n, name)}
  {/if}
{/snippet}

{#snippet transposeControls()}
  <Transpose compact value={perf.transpose} steps={TRANSPOSE_STEPS} name={intervalName} label="Transpose" onchange={setTranspose} />
  {#if perf.transpose}<span class="soft small">{intervalName(perf.transpose)}</span>{/if}
  <Segmented small label="When a transposition is heard" options={WHEN} value={transposeMode} onchange={(v) => (transposeMode = v)} />
{/snippet}

{#snippet voiceControls(v: Voicing, i: number, p: ScorePart)}
  <div class="stage-face voice-face">
    <Face face={voiceFace(v)} label={p.label} onchange={(name, x) => faceMoved(i, v, name, x)}>
      {#snippet after(f)}
        {@const dk = deviceKnob(v.to, f.name)}
        {@const k = shownKnobs(v).find((k) => k.name === f.name)!}
        {#if !dk?.choices && v.sweeps?.[f.name]}
          {@const w = v.sweeps[f.name]!}
          <button
            type="button"
            class="ghost learn swept"
            aria-label="{p.label}: {f.name} swept; let its sweep go"
            title="{f.name} plays its sweep: {w.values.length} steps of {w.step}, from {Math.round(Math.min(...w.values) * 100)} to {Math.round(
              Math.max(...w.values) * 100,
            )} %. Turning it takes it back; click to let the sweep go."
            onclick={() => letGo(i, v, f.name)}
          >
            swept ×
          </button>
        {/if}
        {#if !dk?.choices}<button
            type="button"
            class="ghost learn"
            class:bound={!!knobLearn.controlOf({ to: v.to, knob: f.name })}
            aria-pressed={knobLearn.isLearning({ to: v.to, knob: f.name })}
            aria-label="{p.label}: {learnTitle(v.to, k)}"
            title={learnTitle(v.to, k)}
            onclick={() => learnClick(v.to, k)}
          >
            {knobLearn.isLearning({ to: v.to, knob: f.name }) ? 'move…' : (knobLearn.controlOf({ to: v.to, knob: f.name })?.cc ?? 'learn')}
          </button>{/if}
        {#if dk}<button type="button" class="ghost learn" aria-label="Take {dk.label} off {p.label}'s voice" onclick={() => removeDeviceKnob(i, v, f.name)}> × </button>{/if}
      {/snippet}
    </Face>
    {#if targetOf(v.to)?.knobs?.length}
      {@const left = targetOf(v.to)!.knobs!.filter((k) => !holds(v, k))}
      {#if left.length}
        <select
          class="ghost small"
          aria-label="Add a knob of {targetOf(v.to)!.label} to {p.label}"
          title="Its driver's sound parameters on this voice, its patch first, each sent as its maker documents it, then the controls learned on its device's page"
          onchange={(e) => {
            addDeviceKnob(i, v, e.currentTarget.value);
            e.currentTarget.value = '';
          }}
        >
          <option value="">+ knob</option>
          {#each left as k (k.name)}<option value={k.name}>{k.label}</option>{/each}
        </select>
      {/if}
    {/if}
  </div>
{/snippet}

{#snippet stageFace(where: string, n: number, label: string)}
  {@const programs = opened?.where === where && opened.n === n ? programsOfStage(opened.name) : undefined}
  {@const stage = chainAt(where).stages[n]}
  {#if stage === ARRANGE_STAGE}
    <!-- a group of notes (decision 193): its split, its parts each with processors of its own, its Merge -->
    {@const notes = notesAt(where)}
    <div class="stage-face group">
      <GroupFace
        group={groupOf(chainAt(where).values[n])}
        {label}
        drums={notes.drums}
        range={notes.range}
        struck={notes.struck}
        onchange={(g) => setValuesAt(where, n, (was) => groupValues(g, was))}
      />
    </div>
  {:else if stage === MERGE_STAGE}
    <div class="stage-face">
      <MergeFace rules={mergeRulesOf(chainAt(where).values[n])} label="Merge on {label}" onchange={(r) => setValuesAt(where, n, (was) => ({ ...was, ...r }))} />
    </div>
  {:else if stage === CROSSOVER_STAGE}
    <!-- a group of sound (decision 193 step 6): its split over the spectrum, its parts each with processors and a strip -->
    <div class="stage-face group">
      <CrossoverFace
        group={soundGroupOf(chainAt(where).values[n])}
        {label}
        processors={audioProcessors}
        tap={stageTap(where, playedAt(chainAt(where).stages, n))}
        onchange={(g) => setSound(where, n, g)}
      />
    </div>
  {:else if stage && sequencers[stage] && !onPanelAt(where, n)}
    <!-- a sequencer (decision 203): its steps and how it is played, the same face as a device's -->
    {#if roomy || (opened?.where === where && opened.n === n)}
      <div class="stage-face sequencer" role="group" aria-label="{titleOf(stage)} on {label}" data-stage-face={where}>
        <SequencerFace
          text={sequencers[stage]!}
          values={chainAt(where).values[n]}
          {label}
          place={() => sequencerPlace(where, n)}
          record={recordAt(where, n)}
          onset={(values) => setValuesAt(where, n, () => values)}
        />
      </div>
    {/if}
  {:else if programs && opened}
    <!-- a device's stage: its program recalled as it starts, the one thing its driver may send it (decision 004) -->
    <div class="stage-face" role="group" aria-label="{titleOf(opened.name)} on {label}" data-stage-face={where}>
      <label class="small">
        {programs.label}
        <select
          class="ghost small"
          aria-label="{titleOf(opened.name)}’s {programs.label.toLowerCase()} on {label}"
          value={String(chainAt(where).values[n]?.program ?? '')}
          onchange={(e) => setStageValue(where, n, 'program', e.currentTarget.value === '' ? undefined : Number(e.currentTarget.value))}
        >
          <option value="">as it is</option>
          {#each programs.values as x (x.value)}<option value={String(x.value)}>{x.label}</option>{/each}
        </select>
      </label>
    </div>
  {:else if opened?.where === where && opened.n === n && openedFace && !onPanelAt(where, n)}
    <div class="stage-face" role="group" aria-label="{titleOf(opened.name)} on {label}" data-stage-face={where}>
      <Face face={openedFace} label={titleOf(opened.name)} onchange={stageMoved} />
    </div>
  {:else if roomy && !onPanelAt(where, n)}
    {@const name = chainAt(where).stages[n]}
    {@const face = name ? cardFace(where, n, name) : null}
    {#if name && face}
      <div class="stage-face" role="group" aria-label="{titleOf(name)} on {label}" data-stage-face={where}>
        <Face {face} label={titleOf(name)} onchange={(k, x) => movedAt(where, n, cardControls[name] ?? [], k, x)} />
      </div>
    {/if}
  {/if}
{/snippet}

<section class="performer" aria-label="Perform" bind:this={performerEl}>
  {#if setupLine && setupLine.verdict !== 'clear'}
    <p class="row needs">
      <Dot tone="look" title={setupLine.verdict} />
      <span>{setupLine.says}</span>
      {#if needs}<button type="button" onclick={() => needs && setups.runOn(needs)}>{setupLine.fixes?.[0]?.label}</button>{:else}<span class="soft small">
          It is not in the library.
        </span>{/if}
    </p>
  {/if}
  {#if hasTransport}<Transport
      {key}
      {busy}
      changed={moved('transport')}
      loop={perf.loop}
      bpm={bpm(file.tempos[0]!)}
      tempo={perf.tempo}
      swing={perf.swing}
      tempoRange={transport?.tempo}
      swingRange={transport?.swing}
      {duration}
      {from}
      onplay={() => play()}
      onpause={(at) => {
        from = Math.max(0, at);
        playback.stop();
      }}
      onstop={() => playback.stop()}
      onloop={(on) => {
        set({ ...perf, loop: on });
        // (turned on what plays, but for a recording, which comes round or not as it started)
        if (playing && !audioParts.length) liveTurn = JSON.stringify(perf);
      }}
      ontempo={setTempo}
      onswing={(v) => set({ ...perf, swing: v })}
      onseek={seek}
    >
      {#snippet record()}
        {#if ofCells}
          <button
            type="button"
            class="icon"
            class:taking={recording}
            aria-label={recording ? 'Recording a take as it plays' : 'Play and record a take'}
            aria-pressed={recording}
            title={recording
              ? 'Recording what plays, its knobs turned and all: Stop keeps it as a recording'
              : 'Play it live and record what plays, its knobs turned and all, from its first frame'}
            disabled={playing || busy}
            onclick={() => play(true)}
          >
            <Icon name="record" />
          </button>
        {/if}
        {#if text}
          <button
            type="button"
            class="icon"
            aria-label="Click"
            class:again={again('click')}
            aria-pressed={click}
            title={click ? 'A click on every beat, its downbeat louder: tap to stop it' : 'Add a click on every beat of its meter, its downbeat louder'}
            onclick={() => {
              click = !click;
              if (playback.playing(key)) waitRestart('click');
            }}
          >
            <Icon name="clock" />
          </button>
        {/if}
      {/snippet}
      {#if !narrow.current && !mini}{@render lensSwitch()}{/if}
    </Transport>{/if}
  {#if leader}
    <p class="clock">
      <Icon name="clock" />
      {led?.bpm ? `Follows ${leader.title} at ${led.bpm} BPM` : `${leader.title} leads; no clock heard from it yet`}
      <label><input type="checkbox" checked={isArmed} onchange={(e) => arm(e.currentTarget.checked)} /> Play on its Start, stop on its Stop</label>
    </p>
  {:else if sendsTo}
    <p class="clock"><Icon name="clock" /> Sends a clock and Start to {sendsTo} as it plays</p>
  {/if}

  <!-- one element for its changes (the owner's ask of 2026-12-23): how it plays, what changed (in its details), Keep,
       Revert, and Restart where a change waits for it; a stage with no transport keeps each change at once -->
  {#if hasTransport && !mini && layerHere.length}
    <p class="layered small" data-layered>
      <span>
        Under {setups.loadedPage()?.title ?? 'the loaded setup'}: {layerHere.length} change{layerHere.length === 1 ? '' : 's'} heard over the page, the page left as saved.
      </span>
      {#each layerConflicts as c (c.path)}
        <span class="conflict" role="note">
          {c.path} was {valueWords(c.was)} when kept; the page says {valueWords(valueAtPath(ownDefaults, pathOfText(c.path)))} now, the layer’s {valueWords(c.value)} heard.
          <button type="button" class="ghost small" onclick={() => void setups.takePage(c)}>Take the page’s</button>
        </span>
      {/each}
    </p>
  {/if}
  {#if hasTransport && !mini && (changedHere || waiting || (text && fromItsText.by[key] !== undefined) || againAt.length)}
    <ChangesBar
      label={changedHere ? 'Changed here' : 'How it plays'}
      summary={changedHere ? `Changed from ${seed ? 'what this page starts it as' : preset ? 'as kept' : 'its defaults'}, not kept yet.` : ''}
      changes={listed}
      changed={changedHere}
      {keep}
      onrevert={revert}
      {waiting}
      onrestart={playAgain}
    >
      {#snippet lead()}
        {#if text && fromItsText.by[key] !== undefined}
          <span
            class="how small"
            class:own={fromItsText.by[key] === ''}
            data-from-text={fromItsText.by[key] === '' ? 'yes' : 'no'}
            title={fromItsText.by[key] === ''
              ? 'Each part on the instrument chosen below'
              : `Played as written, its parts of cells play ${typeof text === 'string' ? 'its own text' : 'its player'}`}
          >
            {#if fromItsText.by[key] === ''}<Icon name="cells" size="1em" /> Live from {typeof text === 'string' ? 'its own text' : 'its player'} of cells{:else}Live from its
              notes, as {fromItsText.by[key]}{/if}
          </span>
        {/if}
      {/snippet}
      {#snippet actions()}
        <button
          type="button"
          class="small"
          aria-pressed={savedOn}
          title="Play it as saved, its changes here left as they are: Play on the transport plays it as it is now"
          onclick={() => void playSaved()}
        >
          <Icon name={savedOn ? 'stop' : 'play'} size="0.9em" />{savedOn ? 'Stop' : 'Play as saved'}
        </button>
      {/snippet}
      {#snippet notes()}
        {#if againAt.length}
          <p class="again-legend small" role="note">
            <span aria-hidden="true">↻</span>
            Changed as it plays, {againAt.map((k) => AGAIN_WORDS[k]).join(', ')} wait for Restart: it plays again from the next bar, what sounds cut there. The rest is heard in place.
          </p>
        {/if}
      {/snippet}
    </ChangesBar>
  {/if}
  {#if mini && changedHere && hasTransport}
    <ChangesBar
      label="Changed here"
      summary="Changed from {seed ? 'what this page starts it as' : preset ? 'as kept' : 'its defaults'}, not kept yet."
      changes={listed}
      changed={changedHere}
      {keep}
      onrevert={revert}
      {waiting}
      onrestart={playAgain}
    />
  {/if}
  {#snippet fieldPlus(slot: string, label: string, chosen: string)}
    {@const scoped = fieldPick(slot)}
    {#if scoped}<PickButton {chosen} {label} class="ghost small add" scope={scoped} search={searchPick} onpick={putPicked} onhear={hearPicked} hearing={hearingPick} />{/if}
  {/snippet}
  {#snippet everySelect(first: string)}{@render fieldPlus('events:every', 'Every part: through a processor', first)}{/snippet}
  {#snippet playPlus()}
    <PickButton
      chosen="+"
      label="Add to the play"
      title="Add to the play: a voice, a processor, a part, an output"
      class="small play-plus"
      scope={pickScope}
      search={searchPick}
      onpick={putPicked}
      onhear={hearPicked}
      hearing={hearingPick}
    />
  {/snippet}
  <!-- a lane's +: anything added to it, whichever column it goes in, a shut column opened by what it adds -->
  {#snippet lensSwitch()}
    <span class="lens">
      {@render playPlus()}
      <Segmented
        small
        label="The stage as"
        value={lens}
        options={[
          { value: 'table', label: 'Table' },
          { value: 'graph', label: 'Graph' },
        ]}
        onchange={setLens}
      />
    </span>
  {/snippet}
  {#if !narrow.current && !hasTransport && !mini}<div class="lens">{@render lensSwitch()}</div>{/if}
  {#if score}
    <!-- the score at the top of the rack, its roll a row of its own above the parts (decision 190 step 2) -->
    <div class="score-row" role="group" aria-label="The score">
      <span class="row-label"><Icon name="score" size="1em" />Score</span>
      <div class="score-cell">{@render score()}</div>
    </div>
  {/if}
  {#snippet mixRoute(name: string, label: string)}
    <MixRoute play={perf} {name} {label} names={mixNames} base={groupBase(name)} onchange={set} />
  {/snippet}
  {#snippet groupStrip(g: (typeof mixGroups)[number], shut = false)}
    <MixStrip label={g.name} strip={{ part: g.name, ...g }} mixed {soloed} {shut} onchange={(x) => set(withGroupStrip(perf, g.name, x))} />
  {/snippet}
  <!-- what plays a part (decision 202): its notes in the score, this computer's keys while it is chosen, the controllers put on it -->
  {#snippet inputChip(x: PartInput, label: string, onremove: (() => void) | undefined)}
    <span class="chip" data-input={x.from} title="Played live from {inputWords(x)}">
      <Icon name={x.from === COMPUTER ? 'keyboard' : 'plug'} size="1em" /><span class="from-words">{x.from === COMPUTER ? 'keys' : fromWords(x.from)}</span>
      {#if onremove}<button type="button" class="ghost icon" aria-label="Take {fromWords(x.from)} off {label}" onclick={onremove}><Icon name="close" /></button>{/if}
    </span>
  {/snippet}
  {#snippet scoreInputs(p: ScorePart)}
    {@const inputs = partInputsOf(perf, p.id)}
    <span
      class="chip"
      data-input="score"
      title="Its notes in the score: {p.notes}, {p.range[0] === p.range[1] ? p.range[0] : `${p.range[0]} to ${p.range[1]}`}{p.drums ? ', drums' : ''}"
    >
      <Icon name="score" size="1em" /><span class="num">{p.notes}</span>
      {#if scoreRemovable(perf, p.id)}<button
          type="button"
          class="ghost icon"
          aria-label="Take the score off {p.label}"
          title="Played by its controllers alone, a live part"
          onclick={() => set(withoutScoreInput(perf, p.id))}
        >
          <Icon name="close" />
        </button>{/if}
    </span>
    {#if handsVoice?.part.id === p.id}<span
        class="chip keys"
        data-input="keys"
        title="This computer’s keys, below, and any controller put on no part play the part chosen: they move with it, and are not kept"
      >
        <Icon name="keyboard" size="1em" /><span class="from-words">keys</span>
      </span>{/if}
    {#each inputs as x, n (n)}{@render inputChip(x, p.label, () =>
        setPartInputs(
          p.id,
          inputs.filter((_, j) => j !== n),
        ),
      )}{/each}
    {@render fieldPlus(`input:${p.id}`, `${p.label}: played by`, '+ input')}
  {/snippet}
  {#snippet liveInputs(x: PlayPart)}
    {@const inputs = liveInputsOf(perf, x.name!)}
    {#each inputs as i, n (n)}{@render inputChip(
        i,
        x.name!,
        inputs.length > 1
          ? () =>
              set(
                withLiveInputs(
                  perf,
                  x.name!,
                  inputs.filter((_, j) => j !== n),
                ),
              )
          : undefined,
      )}{/each}
    {@render fieldPlus(`input-of:${x.name}`, `${x.name}: played by`, '+ input')}
  {/snippet}
  {#snippet inputsFace(ids: readonly string[])}
    <!-- the inputs of parts on the graph, as the table's cells hold them -->
    <div class="inputs-face">
      {#each ids as id (id)}
        {@const p = partOf(id)}
        {@const x = liveParts[liveAt(id)]}
        {#if p || x}<div class="row" role="group" aria-label="{p?.label ?? x?.name}’s inputs">
            <span class="name">{p?.label ?? x?.name}</span>{#if p}{@render scoreInputs(p)}{:else if x}{@render liveInputs(x)}{/if}
          </div>{/if}
      {/each}
    </div>
  {/snippet}
  {#snippet graphFace(n: GraphNode)}
    {#if n.kind === 'mix' || n.kind === 'bus'}
      <!-- the Mixer's face (decision 193): its strips side by side, as under the table's columns -->
      <div class="mixer-face" role="group" aria-label={n.kind === 'mix' ? 'The mixer’s strips' : `${n.title}’s strips`}>
        {#each n.rows ?? [] as r (r.part)}
          {@const p = partOf(r.part)}
          {@const a = audioPartOf(r.part)}
          {@const g = r.part.startsWith('group:') ? groupNamed(r.part.slice(6)) : undefined}
          {#if p || a || g}<div class="mixer-strip" style:--part={r.colour}>
              <span class="name">{r.label}</span>
              {#if p}<MixStrip label={p.label} strip={strip(p)} mixed={mixedHere(p)} {soloed} onchange={(x) => setStrip(p, x)} {...sendsProps(p)} />
              {:else if a}<MixStrip label={a.name} strip={audioStrip(a.name)} mixed {soloed} onchange={(x) => set(withStrip(perf, a.name, x))} {...sendsOn(a.name)} />
              {:else if g}{@render groupStrip(g)}{/if}
              {@render mixRoute(p ? stripName(perf, p.id) : (a ?? g)!.name, r.label)}
            </div>{/if}
        {/each}
      </div>
    {/if}
    {#each voicesAt(n) as { v, i } (i)}
      {@const p = partOf(v.part)}
      {#if p && v.to !== own}
        {#if n.kind === 'device'}<h4 class="voice-of">{p.label} · {targetOf(v.to)?.label ?? v.to}</h4>{/if}
        {@render voiceControls(v, i, p)}
      {:else if p}<p class="soft small">This page’s own instrument: its knobs are on the page.</p>{/if}
    {/each}
    {@const pl = n.at && placeOf(n.at)}
    {#if pl && hasControls(n)}{@render stageFace(pl.where, pl.n, partOf(n.part)?.label ?? n.part ?? 'every part')}
    {:else if n.at?.chain === 'every' && !pl}<div class="row">{@render transposeControls()}</div>
    {:else if n.at}<p class="soft small">Its settings are on its page.</p>
    {:else if n.kind === 'output'}<div class="row">{@render outputPick()}</div>
    {:else if n.kind === 'score' || n.kind === 'arrange'}{@render inputsFace(parts.filter((p) => voicesOf(p).length).map((p) => p.id))}
    {:else if n.kind === 'source' && !audioPartOf(n.part)}{@render inputsFace([
        ...new Set([...(n.part ? [n.part] : []), ...(graph?.wires.flatMap((w) => (w.from === n.id && w.part ? [w.part] : [])) ?? [])]),
      ])}
    {:else if n.kind === 'source'}<p class="soft small">What it hears is chosen on the table, in its part’s column.</p>{/if}
  {/snippet}
  {#snippet graphGlance(n: GraphNode)}
    {@const x = n.at && placeOf(n.at)}
    {@const text = x && sequencerAt(x)}
    {#if x && text !== undefined}
      <SequencerGlance {text} values={chainAt(x.where).values[x.n]} place={() => sequencerPlace(x.where, x.n)} />
    {:else if x && n.part}
      {@const held = heldNow(x, n.part)}
      {#if held}<KeysGlance {...held} />{/if}
    {/if}
  {/snippet}
  <!-- (the last of the play's own that holds anything of the part) -->
  {#snippet graphRowGlance(_: GraphNode, part: string)}
    {@const held = (perf.events ?? [])
      .map((_, n) => heldNow({ where: 'events:play', n }, part))
      .filter((x) => x)
      .at(-1)}
    {#if held}<KeysGlance {...held} />{/if}
  {/snippet}
  {#if graph}<StageGraph
      {graph}
      chosen={chosenPart?.id}
      hrefOf={graphHref}
      onselect={(id) => (selected = id)}
      {sounding}
      {levels}
      offers={graphOffers}
      oninsert={graphInsert}
      onremove={graphRemove}
      onopen={graphOpen}
      isOpen={graphOpened}
      canOpen={() => true}
      onmove={graphMove}
      canMove={graphCanMove}
      onturn={(_, part, to) => turnPart(part, to)}
      face={graphFace}
      {seamOf}
      busy={graphBusy}
      glance={graphGlance}
      rowGlance={graphRowGlance}
    />{/if}
  <!-- the stage as a rack (decisions 185, 190): a column a part, read top to bottom as its notes go: its input, its
       processors of events, its voices, its processors of audio, its strip; the play's own processors above them -->
  {#snippet rowHead(r: Column, icon: IconName, label: string)}
    <button
      type="button"
      class="ghost col-head"
      aria-expanded={!rowsShut.has(r)}
      aria-label="{label}: {rowsShut.has(r) ? 'open the row' : 'shut the row to its summary'}"
      onclick={() => toggleRow(r)}
    >
      <Icon name={icon} size="1em" />{label}<span class="fold" aria-hidden="true">{rowsShut.has(r) ? '▸' : '▾'}</span>
    </button>
  {/snippet}
  {#if narrow.current && columnKeys.length > 1}
    <!-- narrow, the columns are tabs: one part at a time, the rows as they are (decision 190) -->
    <div class="narrow-head">{@render playPlus()}<TabList tabs={columnTabs} value={shownColumn} label="Parts" onchange={chooseColumn} /></div>
  {/if}
  <div
    hidden={graphed}
    class="parts"
    class:tabbed={narrow.current}
    class:mini
    class:joined
    class:single={columnKeys.length === 1}
    class:one-voice={mini && parts.every((p) => voicesOf(p).every(({ v }) => v.to === own))}
    class:shut-events={mini && eventsShut}
    class:shut-audio={mini && audioShut}
    class:row-shut-input={rowsShut.has('input')}
    class:row-shut-events={rowsShut.has('events')}
    class:row-shut-ons={rowsShut.has('ons')}
    class:row-shut-audio={rowsShut.has('audio')}
    class:row-shut-mix={rowsShut.has('mix')}
    style:--cols={narrow.current ? 1 : columnKeys.length}
    data-focus={focusCol}
    bind:this={partsEl}
    role="list"
    aria-label="Parts and their voices"
  >
    <div class="heads">
      <span class="part-head">
        <span class="col-head" aria-hidden="true"><Icon name="list" size="1em" />Part</span>
        <!-- one "+ part": a live part of events (decision 184), this computer's keys or a controller played into an
           instrument while it plays; or an audio part (decision 186), a recording laid on the play's start or this
           computer's input, through its own chain -->
        {#if !mini && partPick.slots.length}<PickButton
            chosen="+ part"
            label="Add a part"
            class="ghost small add"
            scope={partPick}
            search={searchPick}
            onpick={putPicked}
            onhear={hearPicked}
            hearing={hearingPick}
          />{/if}
      </span>
      {@render rowHead('input', 'note', 'Input')}
      <span class="shut-head">
        {#if mini && eventsShut}<button
            type="button"
            class="ghost shut"
            aria-label="Add an event processor"
            title="Events: no part goes through a processor of events yet; open the row to add one"
            onclick={() => (eventsOpen = true)}
          >
            <Icon name="processor" size="1em" />+ events
          </button>{:else}{@render rowHead('events', 'processor', 'Events')}{/if}
      </span>
      {@render rowHead('ons', 'instrument', 'Voices')}
      <span class="shut-head">
        {#if mini && audioShut && !audioLanes}<span aria-hidden="true"></span>{:else if mini && audioShut}<button
            type="button"
            class="ghost shut"
            aria-label="Add an audio processor"
            title="Audio: no part goes through a processor of audio yet; open the row to add one"
            onclick={() => (audioOpen = true)}
          >
            <Icon name="wave" size="1em" />+ audio
          </button>{:else}{@render rowHead('audio', 'wave', 'Audio')}{/if}
      </span>
      {@render rowHead('mix', 'gain', 'Mixer')}
    </div>
    {#if arranged}
      <!-- Arrange (decision 193): what splits the score into its parts, its outlets in line with the columns they open -->
      <span class="row-label arrange-label"><Icon name="arrange" size="1em" />Arrange</span>
      <div class="arrange" role="group" aria-label="Arrange: the score into its parts" style:--span={narrow.current ? 1 : Math.max(...parts.map((p) => placed(p.id))) - 1}>
        <span class="group-name">Arrange <span class="soft small">by part, into {parts.length}</span></span>
        {#each parts as p (p.id)}
          <button
            type="button"
            class="outlet"
            class:off={!voicesOf(p).length}
            aria-pressed={chosenPart?.id === p.id}
            aria-label="{p.label}: {outletWords(p)}"
            title="{p.label}: {outletWords(p)} of the score. Click to choose it"
            style:--part={colourOf(p.id)}
            style:--at={placed(p.id) - 1}
            onclick={() => chooseColumn(p.id)}
          >
            <span class="name">{p.label}</span><span class="rule">{outletWords(p)}</span>
          </button>
        {/each}
      </div>
    {/if}
    {#if joined}
      <!-- the Mixer (decision 193): what joins the parts again, a frame around their strips -->
      <div class="mixer" aria-hidden="true"></div>
      <span class="group-name mixer-name" class:moved={moved('groups')}>Mixer <span class="soft small">{columnKeys.length} parts into one</span></span>
      {#each mixGroups as g (g.name)}
        {@const span = groupSpan(g)}
        {@const own = `group:${g.name}`}
        {#if span.length}
          <!-- a group of its parts (decision 193 step 5): under their strips, across their columns, its processors, its strip -->
          <div
            class="bus"
            class:away={narrow.current && !span.includes(shownColumn)}
            class:moved={moved(own) || moved(`chain:audio:${own}`)}
            role="group"
            aria-label="{g.name}: {g.parts.map(labelInMix).join(', ')}"
            data-group={g.name}
            style:grid-row="bus {groupHigh(mixGroups, g)}"
            style:grid-column={narrow.current ? '2' : `${placed(span[0]!)} / span ${span.length}`}
          >
            <span class="bus-head">
              <span class="tails" aria-hidden="true">
                {#each span as id (id)}<i style:background={colourOf(id)}></i>{/each}
              </span>
              <input
                class="ghost bus-name"
                aria-label="{g.name}: its name"
                value={g.name}
                size={Math.max(6, g.name.length)}
                maxlength="40"
                onchange={(e) => {
                  set(
                    renameGroup(
                      perf,
                      g.name,
                      e.currentTarget.value,
                      mixNames.map((x) => x.name),
                    ),
                  );
                  // (a name taken already is not kept)
                  e.currentTarget.value = groupNamed(e.currentTarget.value.trim())?.name ?? g.name;
                }}
              />
              <button
                type="button"
                class="ghost icon"
                aria-label="Take {g.name} away"
                title="Its parts back in the mix they were in"
                onclick={() => set(withoutGroup(perf, g.name))}
              >
                <Icon name="close" />
              </button>
            </span>
            {#if narrow.current}<span class="soft small">{g.parts.map(labelInMix).join(', ')}</span>{/if}
            <span class="bus-chain">
              {#each g.audio as a, n (a)}
                <div class="card audio-card" class:moved={moved(`audio:${own}:${a}`)} data-audio={a}>
                  {#if audioSummary(own, n, a)}<span class="sum">{audioSummary(own, n, a)}</span>{/if}
                  <a href={pageNamed(a) ? pageHref(pageNamed(a)!) : undefined} title="{g.name} goes through {audioTitle(own, n, a)}">{audioTitle(own, n, a)}</a>
                  {@render audioControlsOf(own, n, a, `${g.name}`)}
                  <button
                    type="button"
                    class="ghost icon"
                    aria-label="Take {audioTitle(own, n, a)} off {g.name}"
                    onclick={() =>
                      set(
                        withGroupAudio(
                          perf,
                          g.name,
                          g.audio.filter((x) => x !== a),
                        ),
                      )}
                  >
                    <Icon name="close" />
                  </button>
                  {@render stageFace(own, n, g.name)}
                </div>
              {/each}
              {#if g.audio.length < CHAIN_MOST}{@render fieldPlus(`audio:${own}`, `${g.name}: through a processor`, '+ audio')}{/if}
            </span>
            <span class="bus-strip">
              {@render groupStrip(g, rowsShut.has('mix'))}
              {#if audioMeters.of[g.name]}
                <Meter thin value={meterShare(audioMeters.of[g.name]!.out)} label="{g.name}’s level" text={meterWords(audioMeters.of[g.name]!.out)} />
              {/if}
              {#if !rowsShut.has('mix')}{@render mixRoute(g.name, g.name)}{/if}
            </span>
          </div>
        {/if}
      {/each}
    {/if}
    {#if parts.length && (mini ? !eventsShut && everyUsed : true)}
      <!-- the play's own processors of events: each part's notes go through them first, each part on its own
           (decision 186); its transposition one of them, a card like any other (decision 185 step 8) -->
      <div class="part every" role="listitem" data-part="every" style:--part="var(--soft)">
        <div class="line">
          <span class="head"><span class="name">{parts.length > 1 ? 'Every part' : 'The score'}</span></span>
          <span class="col events" class:moved={moved('chain:events:play')} class:again={again('events')} role="group" aria-label="The play’s own processors of events">
            {#if perf.transpose || transposeShown}
              <span class="card events-card transpose-card" class:again={again('transpose')} data-event="transpose">
                <span class="card-name">Transpose</span>
                <button type="button" class="ghost icon" aria-label="Take Transpose off every part" onclick={() => ((transposeShown = false), setTranspose(0))}>
                  <Icon name="close" />
                </button>
                <span class="stage-face">
                  {@render transposeControls()}
                </span>
              </span>
            {/if}
            {#each perf.events ?? [] as e, n (e)}
              <span class:subject={e === subject} class:moved={moved(`events:play:${e}`)} class="card events-card" data-event={e}>
                <a href={engineOfStage(e) === undefined && pageNamed(e) ? pageHref(pageNamed(e)!) : undefined}>{titleOf(e)}</a>
                <button
                  type="button"
                  class="ghost icon"
                  hidden={e === subject}
                  aria-label="Take {titleOf(e)} off every part"
                  onclick={() => setOwnEvents((perf.events ?? []).filter((x) => x !== e))}
                >
                  <Icon name="close" />
                </button>
                {@render eventFace('events:play', n, e, 'every part')}
              </span>
            {/each}
            {#if (perf.events?.length ?? 0) < STAGE_MOST}{@render everySelect('+ processor')}{/if}
          </span>
        </div>
      </div>
    {/if}
    {#each parts as p (p.id)}
      {@const mine = voicesOf(p)}
      {@const isChosen = chosenPart?.id === p.id}
      {@const events = eventsOfPart(perf, p.id)}
      {@const audio = audioOf(p)}
      {@const noting = playing && notesOn.has(p.id)}
      {@const sounding = partSounds(
        p.id,
        mine.map(({ i }) => i),
      )}
      <div
        class="part"
        class:off={!mine.length}
        class:chosen={isChosen}
        class:away={narrow.current && shownColumn !== p.id}
        role="listitem"
        style:--part={colourOf(p.id)}
        style:--at={placed(p.id)}
        data-part={p.id}
      >
        <div class="line">
          <span class="head" class:moved={moved(`part:${p.id}`)} class:again={again('voices')}>
            <input type="checkbox" class="on" checked={mine.length > 0} aria-label="Play {p.label}" onchange={(e) => toggle(p, e.currentTarget.checked)} />
            <button
              type="button"
              class="who"
              aria-pressed={isChosen}
              aria-label="Choose {p.label}"
              title="Choose {p.label}: its voices and knobs, its keys"
              onclick={() => (selected = p.id)}
            >
              {#if parts.length > 1}<span class="swatch" title="Its notes’ colour on the roll"></span>{/if}
              <span class="name">{p.label}</span>
              {@render activityLight(noting, 'its notes')}
            </button>
          </span>
          <span class="col input">
            {#if input}{@render input(p)}{:else}{@render scoreInputs(p)}{/if}
          </span>
          <span class="col events" class:moved={moved(`chain:events:${p.id}`)} class:again={again('events')} role="group" aria-label="{p.label}’s processors of events">
            {#if !p.drums && mine.length && (laneTransposed[p.id] || mine.some(({ v }) => v.transpose))}
              <!-- its voices' transpositions, a card among its processors (decision 185 step 8): one control a voice, as they may differ -->
              <span class="card events-card transpose-card" class:again={again('voices')} data-event="transpose">
                <span class="card-name">Transpose</span>
                <button
                  type="button"
                  class="ghost icon"
                  aria-label="Take Transpose off {p.label}"
                  onclick={() => {
                    laneTransposed = { ...laneTransposed, [p.id]: false };
                    for (const { v, i } of mine) if (v.transpose) changeVoice(i, { transpose: 0 });
                  }}
                >
                  <Icon name="close" />
                </button>
                <span class="stage-face">
                  {#each mine as { v, i } (i)}
                    <Transpose
                      compact
                      value={v.transpose ?? 0}
                      steps={TRANSPOSE_STEPS}
                      name={intervalName}
                      label="{p.label} on this voice, transposed"
                      onchange={(t) => changeVoice(i, { transpose: t })}
                    />
                    {#if mine.length > 1}<span class="soft small">{targetOf(v.to)?.label ?? v.to}</span>{/if}
                  {/each}
                </span>
              </span>
            {/if}
            {#each events as e, n (e)}
              <span class:subject={e === subject} class:moved={moved(`events:${p.id}:${e}`)} class="card events-card" data-event={e}>
                {@render activityLight(noting, 'notes through it')}
                <a
                  href={engineOfStage(e) === undefined && pageNamed(e) ? pageHref(pageNamed(e)!) : undefined}
                  title="Its notes go through {titleOf(e)}{n ? `, after ${titleOf(events[n - 1]!)}` : ''}"
                >
                  {titleOf(e)}
                </a>
                <button
                  type="button"
                  class="ghost icon"
                  hidden={e === subject}
                  aria-label="Take {titleOf(e)} off {p.label}"
                  onclick={() =>
                    setEvents(
                      p,
                      events.filter((x) => x !== e),
                    )}
                >
                  <Icon name="close" />
                </button>
                {@render eventFace(`events:${p.id}`, n, e, p.label)}
              </span>
            {/each}
            {#if mine.length && events.length < STAGE_MOST}
              <!-- a processor its notes go through (#272, decision 183): an arpeggiator, a sequence, one written in cells -->
              {@render fieldPlus(`events:${p.id}`, `${p.label}: through a processor`, '+ processor')}
            {:else if !events.length}<span class="none">–</span>{/if}
          </span>
          <span class="col ons" role="group" aria-label="{p.label}’s instruments">
            {#if mine.length > 1 && !mini}
              <!-- its notes split over its voices (decision 193 step 5), or a copy to each -->
              {@const split = voiceSplitOf(perf, p.id)}
              <div class="card voice-split" class:moved={moved(`split:${p.id}`)} role="group" aria-label="{p.label}, split over its voices">
                <span class="card-name">Arrange</span>
                <SplitFace
                  group={split ?? { by: 'copy', at: [], drums: [], parts: mine.map(() => ({ stages: [] })), join: { same: 'both', atOnce: 'all' } }}
                  label="{p.label}’s voices"
                  {...notesAt(`events:${p.id}`)}
                  tint={(i) => groupHex(i)}
                  onchange={(g) => set(split && g.by === split.by ? withVoiceSplit(perf, p.id, g) : splitVoicesBy(perf, p.id, g.by))}
                />
              </div>
            {/if}
            <!-- a card a voice (the mockups' instrument card): what it is, how it is set; the chosen part's open on their faces -->
            {#each mine as { v, i } (i)}
              {@const summary = cardSummary(voiceFace(v))}
              {@const takes = zoneWords(p.id, v.zone)}
              <div class="card voice-card" class:subject={pinned[p.id] === v.to} class:moved={moved(`voice:${p.id}:${v.to}`)} class:again={again('knob')} data-voice={v.to}>
                {@render activityLight(playing && (liveLevels.key === key && (liveLevels.of[i] ?? -1) >= 0 ? soundOf(i) : noting), 'its sound')}
                {#if pinned[p.id] === v.to && (!onpin || v.to === own)}
                  <span class="locked" data-pinned={v.to} title="{p.label} plays {targetOf(v.to)?.label ?? v.to}: this page’s instrument, chosen on the page">
                    <Icon name="instrument" size="1em" />{targetOf(v.to)?.label ?? v.to}
                  </span>
                {:else}<TargetPicker
                    {targets}
                    chosen={targetOf(v.to)}
                    onchoose={(t) => (onpin && pinned[p.id] === v.to ? onpin(p.id, t.id) : (pick(t), changeVoice(i, { to: t.id })))}
                    label="{p.label}{mine.length > 1 ? ` voice ${mine.findIndex((x) => x.i === i) + 1}` : ''} on"
                    suggested={fitting(p)}
                    compact
                    showLabel={false}
                    withOutput={false}
                  />
                  {#if isChosen}<button type="button" class="ghost icon" aria-label="Take this voice off {p.label}" onclick={() => removeVoice(i)}>
                      <Icon name="close" />
                    </button>{/if}
                {/if}
                {#if takes}<span class="takes" style:--part={groupHex(v.zone!)} data-takes={v.zone}>{takes}</span>{/if}
                {#if targetOf(v.to)}<span class="sum isum" data-summary={v.to}>{kindWords(targetOf(v.to)!)}{summary && !isChosen && !roomy ? ` · ${summary}` : ''}</span>
                {:else}<span class="warn small">{v.to} is not here</span>{/if}
                {#if (isChosen || roomy) && v.to !== own}
                  {@render voiceControls(v, i, p)}
                {/if}
              </div>
            {:else}
              <button type="button" class="ghost add" onclick={() => addVoice(p)}>silent · give it a voice</button>
            {/each}
            {#if mine.length}<button
                type="button"
                class="ghost small add"
                aria-label="Add a voice to {p.label}"
                title="Another instrument playing {p.label}, mixed with it"
                onclick={() => addVoice(p)}
              >
                <Icon name="plus" size="0.9em" />voice
              </button>{/if}
          </span>
          <span class="col audio" class:moved={moved(`chain:audio:${p.id}`)} role="group" aria-label="{p.label}’s processors of audio">
            {#each audio as a, n (a)}
              <div class:subject={a === subject} class:moved={moved(`audio:${p.id}:${a}`)} class="card audio-card" data-audio={a}>
                {@render activityLight(sounding, 'its sound through it')}
                {#if audioSummary(`part:${p.id}`, n, a)}<span class="sum">{audioSummary(`part:${p.id}`, n, a)}</span>{/if}
                <a
                  href={engineOfStage(a) === undefined && pageNamed(a) ? pageHref(pageNamed(a)!) : undefined}
                  title={targetOf(mine[0]?.v.to ?? '')?.cells
                    ? `Its sound goes through ${audioTitle(`part:${p.id}`, n, a)}${n ? `, after ${titleOf(audio[n - 1]!)}` : ''}`
                    : `Kept on its chain: heard after an instrument of cells alone`}
                >
                  {audioTitle(`part:${p.id}`, n, a)}
                </a>
                {@render audioControlsOf(`part:${p.id}`, n, a, `${p.label}’s sound`)}
                <button
                  type="button"
                  class="ghost icon"
                  hidden={a === subject}
                  aria-label="Take {audioTitle(`part:${p.id}`, n, a)} off {p.label}’s sound"
                  onclick={() =>
                    setAudio(
                      p,
                      audio.filter((x) => x !== a),
                    )}
                >
                  <Icon name="close" />
                </button>
                {@render stageFace(`part:${p.id}`, n, `${p.label}’s sound`)}
              </div>
            {/each}
            {#if mine.length && targetOf(mine[0]!.v.to)?.cells && audio.length < CHAIN_MOST}
              <!-- a processor of audio its sound goes through (decision 185 step 7): its instrument on a shell of its own, the chain behind it -->
              {@render fieldPlus(`audio:${p.id}`, `${p.label}: its sound through a processor`, '+ audio')}
            {:else if !audio.length}<span class="none">–</span>{/if}
          </span>
          <span class="col mix" class:moved={moved(`mix:${p.id}`)} class:again={again('mix')}>
            {#if joined}<span class="strip-name">{p.label}</span>{/if}
            <MixStrip
              label={p.label}
              strip={strip(p)}
              mixed={!mine.length ? undefined : mixedHere(p)}
              {soloed}
              shut={rowsShut.has('mix')}
              onchange={(x) => setStrip(p, x)}
              {...sendsProps(p)}
            />
            {#if joined && mixedHere(p) && !rowsShut.has('mix')}{@render mixRoute(stripName(perf, p.id), p.label)}{/if}
            <!-- its level as it plays live on cells' shell, read back by cells' taps (decision 133 there) -->
            {#if liveLevels.key === key}
              {@const level = Math.max(-1, ...mine.map(({ i }) => liveLevels.of[i] ?? -1))}
              {@const db = level > 0 ? 20 * Math.log10(level) : -Infinity}
              {#if level >= 0}<span class="level">
                  <Meter thin value={Math.max(0, (db + METER_FLOOR) / METER_FLOOR)} label="{p.label}’s level" text={Number.isFinite(db) ? `${db.toFixed(0)} dBFS` : 'silent'} />
                </span>{/if}
            {/if}
          </span>
        </div>
      </div>
    {/each}
    {#each audioParts as a (a.name)}
      {@const st = audioStrip(a.name)}
      <div
        class="part audio-part"
        class:away={narrow.current && shownColumn !== `audio:${a.name}`}
        role="listitem"
        style:--part={colourOf(audioColumn(a.name))}
        style:--at={placed(audioColumn(a.name))}
        data-audio-part={a.name}
      >
        <div class="line">
          <span class="head">
            <span class="who" title={a.name}><Icon name="wave" size="1em" /><span class="name">{a.name}</span></span>
            <button type="button" class="ghost icon" aria-label="Take {a.name} off" title="Take {a.name} off the play" onclick={() => dropAudioPart(a.name)}>
              <Icon name="close" />
            </button>
          </span>
          <span class="col input">
            {#if 'recording' in a.audio}
              <PickButton
                chosen={titleOf(a.audio.recording)}
                label="{a.name}: what it plays"
                class="ghost small"
                scope={sourcePick.scope}
                search={sourcePick.search}
                onpick={(r) => {
                  const v = sourcePick.valueOf(r);
                  changeAudioPart(a.name, { audio: v === 'input' ? { input: [1, 2] } : { recording: v } });
                }}
              />
            {:else}
              <!-- this computer's input, which interface chosen in this browser (not kept on the play) -->
              <select
                class="ghost small"
                aria-label="{a.name}: this computer’s input"
                title="This computer’s audio input, heard live as it comes: {audioInWords(a.audio, titleOf)}"
                value={audioInput.label}
                onfocus={() => void audioInput.list()}
                onchange={(e) => {
                  const v = e.currentTarget.value;
                  if (v.startsWith('recording:')) changeAudioPart(a.name, { audio: { recording: v.slice(10) } });
                  else audioInput.choose(v);
                }}
              >
                <option value="">This computer’s input</option>
                {#each audioInput.devices as d (d.id)}<option value={d.label}>{d.label}</option>{/each}
                {#if audioInput.label && !audioInput.devices.some((d) => d.label === audioInput.label)}<option value={audioInput.label}>{audioInput.label}</option>{/if}
                {#each recordings as x (x.name)}<option value="recording:{x.name}">{x.title}</option>{/each}
              </select>
            {/if}
          </span>
          <span class="col events"><span class="none" title="An audio part has no notes">–</span></span>
          <span class="col instrument"><span class="soft small">its sound</span></span>
          <span class="col audio" role="group" aria-label="{a.name}’s processors of audio">
            {#each a.stages as x, n (x)}
              <div class:subject={x === subject} class="card audio-card" data-audio={x}>
                {#if audioSummary(`audio:${a.name}`, n, x)}<span class="sum">{audioSummary(`audio:${a.name}`, n, x)}</span>{/if}
                <a
                  href={pageNamed(x) ? pageHref(pageNamed(x)!) : undefined}
                  title="Its sound goes through {audioTitle(`audio:${a.name}`, n, x)}{n ? `, after ${titleOf(a.stages[n - 1]!)}` : ''}"
                >
                  {audioTitle(`audio:${a.name}`, n, x)}
                </a>
                {@render audioControlsOf(`audio:${a.name}`, n, x, `${a.name}’s sound`)}
                <button
                  type="button"
                  class="ghost icon"
                  hidden={x === subject}
                  aria-label="Take {audioTitle(`audio:${a.name}`, n, x)} off {a.name}’s sound"
                  onclick={() => changeAudioPart(a.name, { stages: a.stages.filter((y) => y !== x) })}
                >
                  <Icon name="close" />
                </button>
                {@render stageFace(`audio:${a.name}`, n, `${a.name}’s sound`)}
              </div>
            {/each}
            {#if a.stages.length < CHAIN_MOST}
              {@render fieldPlus(`audio-of:${a.name}`, `${a.name}: its sound through a processor`, '+ audio')}
            {/if}
          </span>
          <span class="col mix">
            {#if joined}<span class="strip-name">{a.name}</span>{/if}
            <MixStrip label={a.name} strip={st} mixed {soloed} shut={rowsShut.has('mix')} onchange={(x) => set(withStrip(perf, a.name, x))} {...sendsOn(a.name)} />
            {#if joined && !rowsShut.has('mix')}{@render mixRoute(a.name, a.name)}{/if}
          </span>
        </div>
        {#if audioMeters.of[a.name]}
          {@const m = audioMeters.of[a.name]!}
          <!-- what comes in and what its chain plays out, as it plays (an audio processor's page's meters) -->
          <div class="meters" role="group" aria-label="{a.name}’s levels" data-latency={m.latency}>
            <span class="soft small">in</span><Meter thin value={meterShare(m.input)} label="{a.name}: what comes in" text={meterWords(m.input)} />
            <span class="soft small">out</span><Meter thin value={meterShare(m.out)} label="{a.name}: what it plays out" text={meterWords(m.out)} />
            {#if a.stages.length}<span class="soft small full">heard {Math.round(m.latency * 1000)} ms after it comes in</span>{/if}
          </div>
        {/if}
      </div>
    {/each}
    {#each liveParts as x, at (x.name)}
      {@const to = liveTargetOf(x)}
      {@const evs = x.chain?.events ?? []}
      <div
        class="part live-part"
        class:away={narrow.current && shownColumn !== `live:${x.name}`}
        role="listitem"
        style:--part={colourOf(liveColumn(x.name ?? ''))}
        style:--at={placed(liveColumn(x.name ?? ''))}
        data-live-part={x.name}
      >
        <div class="line">
          <span class="head">
            <span class="who" title={x.name}><Icon name="keyboard" size="1em" /><span class="name">{x.name}</span></span>
            <button
              type="button"
              class="ghost icon"
              aria-label="Take {x.name} off"
              title="Take {x.name} off the play"
              onclick={() => setLiveParts(liveParts.filter((_, j) => j !== at))}
            >
              <Icon name="close" />
            </button>
          </span>
          <span class="col input">
            {@render liveInputs(x)}
          </span>
          <span class="col events" role="group" aria-label="{x.name}’s processors of events">
            {#each evs as e, n (e)}
              <span class:subject={e === subject} class="card events-card" data-event={e}>
                <a
                  href={engineOfStage(e) === undefined && pageNamed(e) ? pageHref(pageNamed(e)!) : undefined}
                  title="Its notes go through {titleOf(e)}{n ? `, after ${titleOf(evs[n - 1]!)}` : ''}"
                >
                  {titleOf(e)}
                </a>
                {@render eventFace(`${LIVE_EVENTS}${x.name}`, n, e, x.name ?? '')}
                <button
                  type="button"
                  class="ghost icon"
                  hidden={e === subject}
                  aria-label="Take {titleOf(e)} off {x.name}"
                  onclick={() =>
                    changeLive(
                      at,
                      withLiveEvents(
                        x,
                        evs.filter((y) => y !== e),
                      ),
                    )}
                >
                  <Icon name="close" />
                </button>
              </span>
            {/each}
            {#if processors.length && evs.length < STAGE_MOST}
              {@render fieldPlus(`events-of:${x.name}`, `${x.name}: through a processor`, '+ processor')}
            {/if}
          </span>
          <span class="col ons">
            {#if to && !targetOf(to)}<span class="chip" title="{x.name} plays {liveIntoWords(x)}">{liveIntoWords(x)}</span>{/if}
            <TargetPicker
              {targets}
              chosen={to ? targetOf(to) : undefined}
              onchoose={(t) => (pick(t), changeLive(at, withLiveTarget(x, t.id)))}
              label="{x.name} on"
              compact
              showLabel={false}
              withOutput={false}
            />
            {#if to && targetOf(to)}<span class="sum isum">{kindWords(targetOf(to)!)}</span>{/if}
          </span>
          <span class="col audio"><span class="none">–</span></span>
          <span class="col mix"><span class="soft small" title="A live part is heard as its instrument plays it">live</span></span>
        </div>
      </div>
    {/each}
  </div>
  {#snippet outputPick()}
    {#if rendered}
      <!-- its own output (decision 186): an audio interface it is heard on while it plays, else the app's choice -->
      {#if interfaces.length || ownOutput}<PickButton
          chosen={ownOutput ? `${titleOf(ownOutput)}${interfaces.some((x) => x.name === ownOutput) ? '' : ' (not plugged in)'}` : 'the app’s output'}
          label="Its output"
          class="ghost small"
          scope={outputChoice.scope}
          search={outputChoice.search}
          onpick={(r) => setOutput(outputChoice.valueOf(r))}
        />{/if}
      {#if !ownOutput}<OutputPicker />{/if}
    {:else}<span class="soft small">its devices’ own outputs</span>{/if}
  {/snippet}
  {#if mini && audioLanes && !(perf.mix?.main ?? []).length}
    <!-- a ministage's output alone (decision 190 step 3): where it is heard; its level is on the front panel -->
    <div class="master mini-out" role="group" aria-label="Its output">
      <span class="row-label"><Icon name="speaker" size="1em" />Output</span>
      <span class="mixrow">
        {#if rendered && !interfaces.length && !ownOutput}<span class="soft small">the app’s output</span>{/if}
        {@render outputPick()}
      </span>
    </div>
  {:else if audioLanes || master}
    {#if audioLanes && (!mini || mixEffects.length)}
      <!-- the effects its parts share (decision 197): what the strips send them, through their processors, back into the mixer -->
      <div class="effects" role="group" aria-label="Shared effects">
        <span class="row-label" class:moved={moved('effects')}><Icon name="wave" size="1em" />Effects</span>
        <span class="mixrow">
          {#each mixEffects as e (e.name)}
            {@const own = `effect:${e.name}`}
            <div class="effect" class:moved={moved(own) || moved(`chain:audio:${own}`)} role="group" aria-label="{e.name}, shared" data-effect={e.name}>
              <span class="bus-head">
                <input
                  class="ghost bus-name"
                  aria-label="{e.name}: its name"
                  value={e.name}
                  size={Math.max(6, e.name.length)}
                  maxlength="40"
                  onchange={(ev) => {
                    const to = ev.currentTarget.value.trim();
                    // (a name taken already is not kept)
                    if (!to || mixEffects.some((x) => x.name === to)) ev.currentTarget.value = e.name;
                    else set(renameEffect(perf, e.name, to));
                  }}
                />
                <button type="button" class="ghost icon" aria-label="Take {e.name} away" title="The effect and what is sent to it" onclick={() => set(withoutEffect(perf, e.name))}>
                  <Icon name="close" />
                </button>
              </span>
              <span class="bus-chain">
                {#each e.audio as a, n (a)}
                  <div class="card audio-card" class:moved={moved(`audio:${own}:${a}`)} data-audio={a}>
                    {#if audioSummary(own, n, a)}<span class="sum">{audioSummary(own, n, a)}</span>{/if}
                    <a href={pageNamed(a) ? pageHref(pageNamed(a)!) : undefined} title="What is sent to {e.name} goes through {audioTitle(own, n, a)}">{audioTitle(own, n, a)}</a>
                    {@render audioControlsOf(own, n, a, e.name)}
                    {#if e.audio.length > 1}<button
                        type="button"
                        class="ghost icon"
                        aria-label="Take {audioTitle(own, n, a)} off {e.name}"
                        onclick={() =>
                          set(
                            withEffectAudio(
                              perf,
                              e.name,
                              e.audio.filter((x) => x !== a),
                            ),
                          )}
                      >
                        <Icon name="close" />
                      </button>{/if}
                    {@render stageFace(own, n, e.name)}
                  </div>
                {/each}
                {#if e.audio.length < CHAIN_MOST}{@render fieldPlus(`audio:${own}`, `${e.name}: through a processor`, '+ audio')}{/if}
              </span>
              <span class="effect-strip">
                <MixStrip label={e.name} strip={{ part: e.name, ...e }} mixed solos={false} onchange={(x) => set(withEffectStrip(perf, e.name, x))} />
                {#if audioMeters.of[own]}
                  <Meter thin value={meterShare(audioMeters.of[own]!.out)} label="{e.name}’s level" text={meterWords(audioMeters.of[own]!.out)} />
                {/if}
              </span>
              {#if !perf.mix?.strips.some((s) => s.sends?.[e.name])}<span class="soft small">nothing sent to it yet: turn a strip’s {e.name} knob</span>{/if}
            </div>
          {/each}
          {@render fieldPlus('effect', 'A new effect the parts share', mixEffects.length ? '+ effect' : 'no shared effect · + effect')}
        </span>
      </div>
    {/if}
    <!-- past the mixer (decision 184): its main chain, out where this computer plays -->
    <div class="master" role="group" aria-label="Master">
      <span class="row-label"><Icon name="wave" size="1em" />Master</span>
      <span class="mixrow">
        {#each perf.mix?.main ?? [] as a, n (a)}<div
            class:subject={a === subject}
            class:moved={moved(`main:${a}`)}
            class="card audio-card"
            data-main={a}
            title="What it plays on this computer goes through {audioTitle('main', n, a)}"
          >
            {#if audioSummary('main', n, a)}<span class="sum">{audioSummary('main', n, a)}</span>{/if}
            {audioTitle('main', n, a)}
            {@render audioControlsOf('main', n, a, 'the main chain')}
            <button
              type="button"
              class="ghost icon"
              hidden={a === subject}
              aria-label="Take {audioTitle('main', n, a)} off the main chain"
              onclick={() => setMain((perf.mix?.main ?? []).filter((x) => x !== a))}
            >
              <Icon name="close" />
            </button>
            {@render stageFace('main', n, 'the main chain')}
          </div>{/each}
        {#if (perf.mix?.main ?? []).length < CHAIN_MOST}
          {@render fieldPlus('audio:main', 'The main chain: through a processor', (perf.mix?.main ?? []).length ? '+ audio' : 'no main chain · + audio')}
        {:else if !(perf.mix?.main ?? []).length}<span class="soft small">no main chain</span>{/if}
        <span class="soft" aria-hidden="true">→</span>
        {#if audioLanes}{@render outputPick()}{:else}<span class="soft small">this computer’s outputs</span>{/if}
      </span>
    </div>{/if}
  {#if (mini && (subjectParts.length || handsVoice)) || panelStages.length || panel}
    <!-- the front panel (decision 190): on a ministage the page's subject's face, and the
         face of what the keys play; the stages toggled onto it; between the stage and the keys, its controls numbered as
         cell-ui's slots (its decision 021) -->
    <FrontPanel bind:this={frontPanel} onslots={(all) => (slotNames = all.map((x) => x.label))}>
      {#if panel}
        <PanelModule name={panel.name} kind="this page" pinned lit={playing}>{@render panel.face()}</PanelModule>
      {/if}
      {#if mini && subject && subjectParts.length}
        <PanelModule name={titleOf(subject)} kind="this page" pinned lit={playing && subjectParts.some((p) => notesOn.has(p.id))}>
          {#if opened?.name === subject}{@render stageFace(opened.where, opened.n, titleOf(subject))}{/if}
        </PanelModule>
      {/if}
      {#if mini && handsVoice && handsVoice.v.to !== own}
        <PanelModule name={handsVoice.target.label} kind="the keys play it" tint={groupHex(parts.indexOf(handsVoice.part))} pinned lit={playing && notesOn.has(handsVoice.part.id)}>
          <Face face={voiceFace(handsVoice.v)} label={handsVoice.part.label} onchange={(name, x) => faceMoved(handsVoice!.i, handsVoice!.v, name, x)} />
        </PanelModule>
      {/if}
      {#each panelStages as x (`${x.where} ${x.n}`)}
        {@const f = cardFace(x.where, x.n, x.name)}
        <PanelModule name={titleOf(x.name)} kind={placeWords(x.where)} tint={placeTint(x.where)} lit={placeLit(x.where)} onclose={() => togglePanel(x.where, x.n)}>
          {#if f}<Face face={f} label="{titleOf(x.name)} on {placeWords(x.where)}" onchange={(name, v) => movedAt(x.where, x.n, cardControls[x.name] ?? [], name, v)} />
          {:else}<span class="soft small">its controls…</span>{/if}
        </PanelModule>
      {/each}
    </FrontPanel>
    <!-- a controller learned to the panel's slots, one after another, kept on the setup the app runs on (decision 129) -->
    <p class="row soft small panel-learn" role="group" aria-label="The front panel’s controller">
      {#if learningSlot}
        <span>Turn the control for slot {learningSlot} ({slotNames[learningSlot - 1] ?? ''})…</span>
        <button type="button" class="ghost small" onclick={stopLearningSlots}>Done</button>
      {:else}
        <span>
          {boundSlots
            ? `${boundSlots} of ${slotNames.length} slots turned by a controller`
            : 'Its controls are numbered: a controller learned to them turns whatever stands there.'}
        </span>
        <button type="button" class="ghost small" disabled={!slotNames.length} onclick={() => learnSlot(1)}>Learn a controller</button>
      {/if}
    </p>
  {/if}
  {#if keys && handsVoice && handsSpan}
    <div class="hands" aria-label="Keys">
      <p class="soft small keys-head" data-part={handsVoice.part.id}>
        <span class="swatch" style:background={groupHex(parts.indexOf(handsVoice.part))}></span>
        The keys play <strong>{handsVoice.part.label}</strong> on {handsVoice.target.label}
      </p>
      <Keys
        low={handsSpan.low}
        high={handsSpan.high}
        switcher
        label="{handsVoice.part.label}’s keys"
        height="4.5rem"
        sounding={hands.playing(handsId) ? hands.held : undefined}
        onnote={(e) => (e.on ? strikeKey(e.note, e.velocity) : unstrikeKey(e.note))}
      />
      {#if hands.playing(handsId) && hands.waited !== null}<p class="soft small" data-waited={hands.waited}>
          Played by hand on cells’ live player: a key heard {Math.round(hands.waited * 1000)} ms after it is struck.
        </p>{/if}
      {#if hands.playing(handsId) && hands.latched.length}<p class="soft small" data-latched={hands.latched.join(' ')}>
          Latched: {hands.latched.map(noteName).join(' ')} plays on till a new chord is struck.
        </p>{/if}
      {#if hands.problem && hands.playing(handsId)}<p class="warn small">{hands.problem}</p>{/if}
    </div>
  {/if}
  {#if lastTake}
    <p class="row take" data-frames={lastTake.frames} data-rate={lastTake.take.rate} data-played={lastTake.played} data-late={lastTake.late} data-wait={lastTake.worstWait ?? ''}>
      <span>Take kept: <a href="#/recordings/{lastTake.page}">{lastTake.page.split('/').pop()}</a></span>
      <span class="soft small num">
        {(lastTake.frames / lastTake.take.rate).toFixed(1)} s · {lastTake.take.moves.length} moves · {lastTake.late} late{lastTake.worstWait !== null
          ? ` · turns heard within ${Math.round(lastTake.worstWait * 1000)} ms`
          : ''}
      </span>
      <button type="button" class="ghost" onclick={renderTakeIt} disabled={renderingTake} aria-busy={renderingTake}>
        <Icon name="render" />{renderingTake ? 'Rendering…' : 'Render its moves headless'}
      </button>
      {#if takeSweeps && ofCells}<button
          type="button"
          class="ghost"
          onclick={keepSweeps}
          disabled={sweeping}
          aria-busy={sweeping}
          title="Its knob moves written by cells as lines on the piece's grid, kept on the voices{preset ? ` and on ${preset.title}` : ''}: they play as they were turned"
        >
          <Icon name="import" />{sweeping ? 'Keeping…' : 'Keep its sweeps'}
        </button>{/if}
      {#if renderedTake}<span class="soft small num" aria-label="The take against its render" data-db={renderedTake.differenceDb}>
          {renderedTake.differenceDb === -Infinity ? 'the same, sample for sample' : `${renderedTake.differenceDb.toFixed(1)} dB apart`}
        </span>{/if}
    </p>
  {/if}
  {#if hasTransport && ofCells && (page || preset)}
    <p class="row">
      <button type="button" onclick={renderIt} disabled={rendering} aria-busy={rendering}><Icon name="import" />{rendering ? 'Rendering…' : 'Render to a recording'}</button>
      <span class="soft small">Its voices of cells, whole, rendered by cells into a recording; a device’s or this browser’s are left out.</span>
    </p>
  {/if}

  {#if hasTransport && (setupPages.length || perf.setup)}
    <p class="row">
      <label class="soft small">
        Performed with
        <PickButton
          chosen={setupPick.titleOf(perf.setup, perf.setup ?? 'any setup')}
          label="The setup it is performed with"
          class="ghost small"
          scope={setupPick.scope}
          search={setupPick.search}
          onpick={(r) => {
            const { setup: _, ...rest } = perf;
            const name = setupPick.valueOf(r);
            set(name ? { ...rest, setup: name } : rest);
          }}
        />
      </label>
      {#if setupLine?.verdict === 'clear'}<span class="soft small">its controls, clock and patch are this setup's</span>{/if}
    </p>
  {/if}
  {#if page || preset}
    <div class="row presets">
      <span class="label">Kept</span>
      {#if preset}
        <span>{preset.title}</span>
      {:else if page}
        {#if kept.length}
          <PickButton
            chosen="Recall a kept one…"
            label="A kept performance"
            class="ghost small"
            scope={keptPick.scope}
            search={keptPick.search}
            onpick={(r) => {
              const k = kept.find((x) => x.name === keptPick.valueOf(r));
              if (k) set(performanceOf(k.meta));
            }}
          />
        {/if}
        {#if !kept.length}<span class="soft small">none yet: changed, it is kept from the bar above</span>{/if}
      {/if}
    </div>
  {/if}
  {#if problem}<p class="warn">{problem}</p>{/if}
</section>

<style>
  .parts[hidden] {
    display: none;
  }
  .lens {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 6px;
    margin-left: auto;
  }
  .narrow-head {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  /* the play's one "+" (decision 191), beside the lens */
  .lens :global(.play-plus),
  .narrow-head :global(.play-plus) {
    font-weight: 700;
    min-width: 2.2em;
  }
  /* cell-ui's front panel (its decision 021), framed as the stage's rows are */
  .performer :global(.front-panel) {
    padding: 0.6rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
  }
  .performer :global(.front-panel .stage-face) {
    flex-basis: auto;
    padding: 0;
  }
  .score-row {
    display: grid;
    grid-template-columns: 6.5rem minmax(0, 1fr);
    column-gap: 0.35rem;
  }
  .row-label {
    display: inline-flex;
    align-items: flex-start;
    gap: 0.3rem;
    padding: 0.4rem 0.2rem;
    font-size: 0.7rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--soft);
  }
  .score-cell {
    display: grid;
    gap: 0.4rem;
    min-width: 0;
  }
  .how {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    margin: 0;
    color: var(--soft);
  }
  /* the rack (decision 190): a column a part, its rows as its notes go down (input, events, voices, audio, mix), the row
     heads at the left, the play's own processors in a row above the parts; the part chosen lit in its colour */
  .parts {
    display: grid;
    grid-template-columns: 6.5rem repeat(var(--cols, 1), minmax(9.5rem, 1fr));
    grid-template-rows: [arrange] auto [every] auto [part] auto [input] auto [events] auto [ons] auto [audio] auto [mixer] auto [mix] auto repeat(4, [bus] auto);
    column-gap: 0.35rem;
    overflow-x: auto;
  }
  .parts.tabbed {
    grid-template-columns: 5.2rem minmax(0, 1fr);
  }
  .heads,
  .part,
  .line {
    display: contents;
  }
  .heads {
    font-size: 0.7rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--soft);
  }
  .heads > :nth-child(1) {
    grid-row: part;
  }
  .heads > :nth-child(2) {
    grid-row: input;
  }
  .heads > :nth-child(3) {
    grid-row: events;
  }
  .heads > :nth-child(4) {
    grid-row: ons;
  }
  .heads > :nth-child(5) {
    grid-row: audio;
  }
  .heads > :nth-child(6) {
    grid-row: mix;
  }
  .heads > * {
    grid-column: 1;
    align-self: stretch;
    display: flex;
    align-items: flex-start;
    padding: 0.4rem 0.2rem;
    border-top: 1px solid var(--line);
  }
  .heads > :nth-child(1) {
    border-top: 0;
  }
  .line > .head {
    grid-row: part;
  }
  .line > .col.input {
    grid-row: input;
  }
  .line > .col.events {
    grid-row: events;
  }
  .line > .col.ons,
  .line > .col.instrument {
    grid-row: ons;
  }
  .line > .col.audio {
    grid-row: audio;
  }
  .line > .col.mix {
    grid-row: mix;
  }
  /* a column: its cells one strip down the rows, its spine in its part's colour */
  .line > * {
    grid-column: var(--at);
    align-self: stretch;
    align-content: flex-start;
    padding: 0.35rem 0.5rem;
    border-top: 1px solid var(--line);
    border-left: 3px solid color-mix(in srgb, var(--part) 35%, transparent);
    background: var(--raise);
    transition: background 0.12s;
  }
  .line > .head {
    border-top: 0;
    border-radius: var(--radius) var(--radius) 0 0;
  }
  .line > .col.mix {
    border-radius: 0 0 var(--radius) var(--radius);
  }
  .line > .head .name {
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .part.chosen .line > * {
    border-left-color: var(--part);
    background: color-mix(in srgb, var(--part) 9%, var(--raise));
  }
  .part.away .line > * {
    display: none;
  }
  /* "+ part" under the Part row's head: a part added where parts stand (decision 190) */
  .heads > .part-head {
    flex-direction: column;
    gap: 0.3rem;
  }
  .part-head :global(.add) {
    max-width: 100%;
  }
  /* a ministage (decision 190 step 3): only the rows that apply or hold something; its level in the mix row */
  .mini.shut-events .heads > :nth-child(3),
  .mini.shut-events .line > .col.events,
  .mini.shut-audio .heads > :nth-child(5),
  .mini.shut-audio .line > .col.audio,
  .mini.one-voice .heads > :nth-child(4),
  .mini.one-voice .line > .col.ons,
  .mini.one-voice .line > .col.instrument {
    display: none;
  }
  .mini .card.subject .stage-face,
  .mini .card.subject :global(button[aria-label*='controls on']),
  .mini .voice-face,
  .mini .col .add,
  .mini .col :global(.pick-button.add),
  .mini.single .line > .head,
  .mini.single .heads > :nth-child(1) {
    display: none;
  }
  .mini.single .line > .col.input {
    border-top: 0;
    border-radius: var(--radius) var(--radius) 0 0;
  }
  .mini .line > :last-child,
  .mini .line > .col.ons {
    border-radius: 0 0 var(--radius) var(--radius);
  }
  /* what splits the score, across the parts it gives, its outlets standing over their columns (decision 193) */
  .arrange-label {
    grid-row: arrange;
    grid-column: 1;
  }
  .arrange {
    grid-row: arrange;
    grid-column: 2 / span var(--span);
    display: grid;
    grid-template-columns: subgrid;
    row-gap: 0.25rem;
    margin-bottom: 0.5rem;
    padding: 0.35rem 0.5rem;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--panel);
  }
  .arrange .group-name {
    grid-column: 1 / -1;
  }
  .parts.tabbed .arrange {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.5rem;
  }
  .parts.tabbed .arrange .group-name {
    flex-basis: 100%;
  }
  /* (narrow, its outlets side by side by name, their rule in their title) */
  .parts.tabbed .outlet .rule {
    display: none;
  }
  .group-name {
    font-weight: 600;
    font-size: 0.85rem;
  }
  .group-name .small {
    font-weight: 400;
  }
  .outlet,
  .outlet:hover {
    grid-column: var(--at);
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.5rem;
    align-items: baseline;
    justify-content: flex-start;
    min-width: 0;
    padding: 0.25rem 0.2rem 0.1rem;
    border: 0;
    border-top: 3px solid var(--part);
    border-radius: 0;
    background: none;
    box-shadow: none;
    color: inherit;
    font: inherit;
    font-size: 0.82rem;
    text-align: left;
    cursor: pointer;
  }
  .outlet[aria-pressed='true'] {
    border-top-color: var(--part);
    background: color-mix(in srgb, var(--part) 14%, transparent);
  }
  .outlet.off {
    opacity: 0.5;
  }
  .outlet .rule {
    font-family: var(--mono, ui-monospace, monospace);
    font-size: 0.72rem;
    color: var(--soft);
  }
  /* what joins them: one frame around the parts' strips, its name over them */
  .mixer {
    grid-row: mixer / -1;
    grid-column: 2 / -1;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--panel);
  }
  .mixer-name {
    grid-row: mixer;
    grid-column: 2 / -1;
    padding: 0.35rem 0.5rem;
  }
  .joined .line > .col.mix {
    margin: 0 0.3rem 0.35rem;
    border-top: 0;
    border-left-width: 0;
    background: none;
    box-shadow: inset 0 3px 0 color-mix(in srgb, var(--part) 60%, transparent);
    border-radius: 0;
  }
  .joined .heads > :nth-child(6) {
    grid-row: mixer / -1;
  }
  /* a group of parts: a card under its parts' strips, their colours coming in at its top */
  .bus {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: start;
    gap: 0.4rem 0.8rem;
    min-width: 0;
    margin: 0 0.3rem 0.4rem;
    padding: 0.35rem 0.5rem;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--raise);
    --part: var(--soft);
  }
  .bus.away {
    display: none;
  }
  .bus-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.2rem;
    min-width: 0;
  }
  .tails {
    position: absolute;
    inset: 0 0.5rem auto;
    display: flex;
    gap: 0.2rem;
  }
  .tails i {
    flex: 1;
    height: 3px;
  }
  .bus-name {
    min-width: 0;
    max-width: 12rem;
    font-weight: 600;
  }
  .bus > .soft {
    grid-column: 1 / -1;
    grid-row: 2;
  }
  .bus-chain {
    grid-column: 1 / -1;
    grid-row: 3;
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 0.35rem;
    min-width: 0;
  }
  .bus-chain .card {
    flex: 1 1 9rem;
    min-width: 0;
  }
  .bus-strip {
    grid-column: 2;
    grid-row: 1;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }
  /* which of its part's notes a voice plays */
  .takes {
    flex: 1 0 100%;
    padding-left: 0.4rem;
    border-left: 3px solid var(--part);
    font-size: 0.8rem;
    color: var(--soft);
  }
  .card.voice-split {
    flex: 1 0 100%;
    width: 100%;
    max-width: none;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 0.35rem;
    padding: 0.35rem 0.45rem;
    white-space: normal;
    min-width: 0;
  }
  .joined .line > .col.audio {
    border-radius: 0 0 var(--radius) var(--radius);
    margin-bottom: 0.5rem;
  }
  /* the play's own processors: a row of their own above the parts, across every column */
  .part.every .line > .head {
    grid-row: every;
    grid-column: 1;
    border: 0;
    background: none;
    font-size: 0.7rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--soft);
  }
  .part.every .line > .col.events {
    grid-row: every;
    grid-column: 2 / -1;
    margin-bottom: 0.5rem;
    border: 1px solid var(--line);
    border-left: 3px solid var(--soft);
    border-radius: var(--radius);
  }
  /* a row shut to its summary (decision 190): its cards' names, no faces, no "+" */
  .row-shut-input .col.input :global(select),
  .row-shut-input .col.input :global(.pick-button.add),
  .row-shut-events .col.events .stage-face,
  .row-shut-events .col.events :global(.pick-button.add),
  .row-shut-events .col.events :global(button[aria-label$='controls on']),
  .row-shut-ons .col.ons .stage-face,
  .row-shut-ons .col.ons .add,
  .row-shut-audio .col.audio .stage-face,
  .row-shut-audio .col.audio :global(.pick-button.add),
  .row-shut-mix .col.mix .level {
    display: none;
  }
  .heads :global(.col-head) {
    gap: 0.3rem;
    padding: 0.4rem 0.2rem;
    border: 0;
    background: none;
    font: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
    color: inherit;
    cursor: pointer;
  }
  .fold {
    margin-left: 0.2rem;
  }
  /* the cell worked in: its column widened, lit on the chosen part */
  .parts[data-focus='input'] .part.chosen .col.input,
  .parts[data-focus='events'] .part.chosen .col.events,
  .parts[data-focus='ons'] .part.chosen .col.ons,
  .parts[data-focus='audio'] .part.chosen .col.audio,
  .parts[data-focus='mix'] .part.chosen .col.mix {
    border-radius: var(--radius);
    background: color-mix(in srgb, var(--part) 7%, transparent);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--part) 35%, transparent);
  }
  /* a row no part uses: its cells empty, its "+" in its head */
  .shut-events .col.events > *,
  .shut-audio .col.audio > * {
    display: none;
  }
  .shut-head {
    min-width: 0;
  }
  .col-head {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }
  .shut {
    padding: 0.05rem 0.4rem;
    display: inline-flex;
    gap: 0.3rem;
    align-items: center;
    white-space: nowrap;
    font-size: 0.7rem;
    letter-spacing: 0.08em;
    text-transform: none;
    color: var(--soft);
    border: 1px dashed var(--line);
    border-radius: 0.4rem;
    background: var(--bg);
  }
  .shut:hover {
    color: var(--text);
    border-color: var(--accent);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 0.2rem;
    min-width: 0;
  }
  .col {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem;
    min-width: 0;
  }
  /* (a button's own display would show it hidden: a card's ×, kept off its subject) */
  .card [hidden] {
    display: none;
  }
  .col.input :global(select) {
    max-width: 100%;
    min-width: 0;
  }
  .chip .from-words {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .col.input .chip {
    max-width: 100%;
    min-width: 0;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.05rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: 1rem;
    font-size: 0.78rem;
    color: var(--soft);
    white-space: nowrap;
  }
  .chip .icon {
    padding: 0 0.15rem;
    min-height: 0;
  }
  .inputs-face {
    display: grid;
    gap: 0.5rem;
  }
  .inputs-face .name {
    min-width: 8rem;
  }
  .chip.keys {
    border-style: dashed;
    color: var(--accent);
  }
  .card {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    padding: 0.05rem 0.2rem 0.05rem 0.45rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    font-size: 0.82rem;
    white-space: nowrap;
  }
  .events-card {
    box-shadow: inset 3px 0 0 var(--stage-events, #a77bff);
  }
  /* an instrument's card: what plays the part, its face open on the chosen part (decision 185 step 8) */
  .voice-card {
    box-shadow: inset 3px 0 0 var(--stage-instrument, #5aa9ff);
    padding: 0.15rem 0.3rem 0.15rem 0.45rem;
    width: 100%;
  }
  .voice-card .locked {
    display: inline-flex;
    gap: 0.3rem;
    align-items: center;
    flex: 1 1 0;
    min-width: 0;
  }
  .voice-card :global(.target-picker),
  .voice-card :global(button.picker) {
    flex: 1 1 0;
    min-width: 0;
  }
  .voice-face {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    align-items: center;
  }
  .audio-card {
    box-shadow: inset 3px 0 0 var(--stage-audio, #ffb547);
    padding-right: 0.45rem;
  }
  .card a {
    flex: 1 1 0;
    min-width: 0;
    white-space: nowrap;
    color: inherit;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .card {
    max-width: 100%;
    flex-wrap: wrap;
  }
  .col :global(.pick-button.add) {
    width: auto;
    max-width: 100%;
  }
  .card .icon {
    padding: 0 0.15rem;
  }
  .sum {
    flex-basis: 100%;
    order: 9;
    font-family: var(--mono, ui-monospace, monospace);
    font-size: 0.72rem;
    color: var(--soft);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sum.isum {
    order: 0;
  }
  .none {
    color: var(--soft);
    opacity: 0.6;
  }
  /* a strip (MixStrip), its meter under it */
  .strip-name {
    flex-basis: 100%;
    font-size: 0.82rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .col.mix {
    align-content: flex-start;
  }
  .mixer-face {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }
  .mixer-strip {
    display: grid;
    gap: 0.3rem;
    align-content: start;
    padding-top: 0.25rem;
    border-top: 3px solid var(--part);
  }
  .mixer-strip .name {
    max-width: 5rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .master,
  .effects {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.8rem;
    align-items: center;
    padding: 0.4rem 0.6rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .master .row-label,
  .effects .row-label {
    width: 6.5rem;
    padding: 0;
  }
  .effect {
    display: grid;
    grid-template: 'head head' auto 'strip chain' auto / auto minmax(0, 1fr);
    align-items: start;
    gap: 0.3rem;
    padding: 0.4rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    --part: var(--soft);
  }
  .effect .bus-chain {
    grid-area: chain;
  }
  .effect .bus-head,
  .effect > .soft {
    grid-column: 1 / -1;
  }
  .effect-strip {
    grid-area: strip;
    display: grid;
    gap: 0.3rem;
  }
  .mixrow {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
  }
  .part .who,
  .part .who:hover,
  .part .who[aria-pressed='true'] {
    display: flex;
    justify-content: flex-start;
    align-items: baseline;
    box-shadow: none;
    gap: 0.6rem;
    min-width: 0;
    padding: 0.25rem 0.2rem;
    border: 0;
    background: none;
    color: inherit;
    text-align: left;
    cursor: pointer;
    font: inherit;
  }
  .audio-part .who {
    gap: 0.3rem;
    padding-right: 0;
  }
  .who .name {
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .swatch {
    flex: none;
    align-self: center;
    width: 0.7rem;
    height: 0.7rem;
    border-radius: 2px;
    background: var(--part);
  }
  .part.off .swatch {
    opacity: 0.4;
  }
  .part.off .name {
    color: var(--soft);
  }
  .level {
    display: block;
    width: 2.5rem;
  }
  .add {
    color: var(--soft);
  }
  .keys-head {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0;
  }

  .clock {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    color: var(--soft);
    font-size: 0.9em;
  }
  .performer {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 1rem;
    align-items: center;
    margin: 0;
  }
  .hands {
    display: grid;
    gap: 0.4rem;
  }
  .taking {
    color: var(--warn);
  }
  .take {
    gap: 0.5rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .learn {
    font-size: 0.7rem;
    padding: 0 0.25rem;
    color: var(--soft);
    font-variant-numeric: tabular-nums;
  }
  .learn.bound {
    color: var(--ok);
  }
  .learn[aria-pressed='true'] {
    color: var(--warn);
  }
  .num {
    font-variant-numeric: tabular-nums;
  }
  .soft {
    color: var(--soft);
  }
  .small {
    font-size: 0.8rem;
  }
  .warn {
    color: var(--warn);
    margin: 0;
  }
  .meters {
    display: grid;
    grid-template-columns: 2rem minmax(0, 14rem);
    gap: 0.2rem 0.5rem;
    align-items: center;
    padding: 0.2rem 0.6rem 0.4rem;
  }
  .meters .full {
    grid-column: 1 / -1;
  }
  .stage-face {
    order: 10;
    flex-basis: 100%;
    min-width: 0;
    max-width: 100%;
    white-space: normal;
    padding: 0.3rem 0 0.2rem;
  }
  /* (a card with its face open takes its column's width, its face wrapping inside it) */
  .card:has(.stage-face) {
    width: 100%;
  }
  /* a transposition's card: its name, then its controls on its face (decision 185 step 8) */
  .card-name {
    flex: 1 1 0;
    min-width: 0;
    white-space: nowrap;
  }
  .transpose-card .stage-face {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    align-items: center;
  }
  /* a part's activity light: dim while it rests, its colour while its notes or sound pass */
  .led {
    display: inline-block;
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--line);
    vertical-align: middle;
  }
  .led.on {
    background: var(--part, var(--accent));
    box-shadow: 0 0 6px var(--part, var(--accent));
  }
  /* a place whose change plays it again from its next bar while it plays: a mark in its corner, the legend under the transport */
  .again {
    position: relative;
  }
  .again::before {
    content: '↻';
    position: absolute;
    top: 0;
    left: 3px;
    font-size: 0.7rem;
    line-height: 1;
    color: var(--warn);
    pointer-events: none;
  }
  .again-legend {
    margin: 0.2rem 0;
    color: var(--warn);
  }
  /* a place changed from what the page starts it as, not kept yet: a dot in its corner, as the bar's */
  .moved {
    position: relative;
  }
  .moved::after {
    content: '';
    position: absolute;
    top: 3px;
    right: 3px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--look, var(--accent));
    pointer-events: none;
  }
  .card.subject {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 12%, var(--panel));
  }
  .audio-card:has(.stage-face) {
    border-color: var(--stage-audio, #ffb547);
  }
  .layered {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    margin: 0.4rem 0;
    color: var(--muted);
  }
  .layered .conflict {
    color: var(--warn, var(--text));
  }
</style>
