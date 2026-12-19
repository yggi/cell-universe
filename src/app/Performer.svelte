<script lang="ts">
  // A score performed (decision 069), all of it in one place: play and stop, the loop, a tempo, a swing and the whole
  // moved by an interval; each part on as many voices as the person adds (a device's voice, an instrument of cells', this
  // browser), each voice moved by semitones of its own; the output the rendered ones are heard on; and the performance
  // kept as a page, a kept one recalled or changed to this. What a score's page was last performed as is kept in this
  // browser. Changed while it plays, it plays again as changed. A voice on an instrument of cells shows its knobs (its
  // signature's shares, decision 105), and the voices of cells render to a recording, whole.
  import {
    TRANSPOSE_STEPS,
    bpm,
    intervalName,
    partVoice,
    performanceOf,
    samePerformance,
    scorePartsOf,
    stripOf,
    withStrip,
    type ItemPage,
    type MidiFile,
    type Performance,
    type ScorePart,
  } from '../core';
  import { untrack } from 'svelte';
  import { Slider, Transpose, PlayButton, Dot, Meter } from '@yggi/cell-ui/ui';
  import Icon from './Icon.svelte';
  import OutputPicker from './OutputPicker.svelte';
  import { clocks } from './clock.svelte';
  import type { Knob } from '../core/cells/perform';
  import { panelOfPage } from '../web/cells/client';
  import { Keys } from '@yggi/cell-ui/widgets';
  import { groupHex } from '@yggi/cell-ui/dsp';
  import { hands } from './hands.svelte';
  import { devices } from './devices.svelte';
  import {
    armed,
    keepPerformance,
    lastPerformance,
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
    suggestionsFor,
    voiceFor,
  } from './perform.svelte';
  import { route } from './route.svelte';
  import { knobLearn } from './knob-learn.svelte';
  import Face from './stage/Face.svelte';
  import type { Face as FaceOf, FaceParam } from '../core/perform/face';
  import { controlName, latest, voicesTurned } from '../core/perform/learn';
  import { setupReadiness } from '../core/perform/readiness';
  import { setups } from './setups.svelte';
  import { session } from './session.svelte';
  import type { SetupControl, SetupPage } from '../core';
  import { knobMessages, restingChoice, sixteenthMs, waitFor, type DeviceKnob } from '../core/perform/device-knobs';
  import { choiceOf, type Choice, type Sweep, type Voicing } from '../core/perform/performance';
  import { playback } from './playback.svelte';
  import Readhead from './Readhead.svelte';
  import TargetPicker from './TargetPicker.svelte';
  import { chosen, targets as declared, type AuditionTarget } from './targets.svelte';
  import { isEventProcessor } from './auditions.svelte';
  import { everyPage } from './remotes.svelte';

  /** A part's meter, in dB below full scale at its empty end: its voices' peak as cells' taps read it. */
  const METER_FLOOR = 48;

  let {
    file,
    key,
    title,
    page,
    preset,
    performance = $bindable(),
    from = 0,
    text,
    selected = $bindable(),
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
    /** The score's own text of cells, where it has one: played as it is where its parts allow (decision 154). */
    text?: string;
    /** The part chosen (its id): highlighted, its voices and knobs open, its keys below, a note added into it. */
    selected?: string;
  } = $props();

  const parts = $derived(scorePartsOf(file));
  const targets = $derived(declared());
  const start = (): Performance => (preset ? performanceOf(preset.meta) : page ? lastPerformance(page.name, scorePartsOf(file)) : lastPerformance(key, scorePartsOf(file)));
  let perf = $state<Performance>(start());
  $effect(() => void (performance = perf));
  let problem = $state('');
  let naming = $state('');

  const playing = $derived(playback.playing(key));
  const busy = $derived(playback.preparing === key);
  const kept = $derived(page ? performancesOf(page.name) : []);
  const changedFromPreset = $derived(!!preset && !samePerformance(perf, performanceOf(preset.meta)));

  function set(next: Performance) {
    perf = next;
    if (!preset) keepPerformance(page?.name ?? key, next);
    if (next.loop !== playback.loop && playing) playback.setLoop(next.loop);
  }
  const voicesOf = (part: ScorePart) => perf.voicings.map((v, i) => ({ v, i })).filter((x) => x.v.part === part.id);
  const targetOf = (id: string): AuditionTarget | undefined => targets.find((t) => t.id === id);
  function addVoice(part: ScorePart) {
    const mine = new Set(voicesOf(part).map((x) => x.v.to));
    const first = voiceFor(part, targets);
    // (a second voice of the same part: another of its kind, else this browser)
    const to =
      first && !mine.has(first.id)
        ? first
        : (targets.find((t) => !mine.has(t.id) && t.role !== 'passed' && (t.role === 'drums') === part.drums) ?? targets.find((t) => !mine.has(t.id)));
    if (to) set({ ...perf, voicings: [...perf.voicings, { part: part.id, to: to.id }] });
  }
  const removeVoice = (i: number) => set({ ...perf, voicings: perf.voicings.filter((_, j) => j !== i) });
  // each part's strip in the mix (decision 184): its level and pan where this computer plays it, muted or soloed anywhere
  const strip = (part: ScorePart) => stripOf(perf, part.id);
  const setStrip = (part: ScorePart, change: Parameters<typeof withStrip>[2]) => set(withStrip(perf, part.id, change));
  /** Whether a part is heard through this computer (cells or this browser): its level and pan apply; a device's mix is its own. */
  const mixedHere = (part: ScorePart) => voicesOf(part).some(({ v }) => !!targetOf(v.to) && targetOf(v.to)!.kind !== 'midi');
  const panWords = (x: number) => (Math.abs(x) < 0.025 ? 'middle' : `${Math.round(Math.abs(x) * 100)} % ${x < 0 ? 'left' : 'right'}`);
  const soloed = $derived(!!perf.mix?.strips.some((x) => x.solo));
  const changeVoice = (
    i: number,
    change: Partial<{
      to: string;
      transpose: number;
      through: string | null;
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
        // (the processor its notes go through stays as its voice changes, #272; null takes it away)
        const through = change.through === null ? undefined : (change.through ?? v.through);
        // (another instrument has another panel: its knobs start at its defaults)
        const knobs = to === v.to ? (change.knobs ?? v.knobs) : undefined;
        const chosen = to === v.to ? (change.chosen ?? v.chosen) : undefined;
        const sweeps = to === v.to ? (change.sweeps ?? v.sweeps) : undefined;
        return {
          part: v.part,
          to,
          ...(transpose ? { transpose } : {}),
          ...(through ? { through } : {}),
          ...(knobs && Object.keys(knobs).length ? { knobs } : {}),
          ...(chosen && Object.keys(chosen).length ? { chosen } : {}),
          ...(sweeps && Object.keys(sweeps).length ? { sweeps } : {}),
        };
      }),
    });

  /** The processors a part's notes may go through (#272): every processor of events but a performance, by title. */
  const processors = $derived(
    everyPage()
      .filter((x): x is ItemPage => isEventProcessor(x as ItemPage))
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
    const go = () => turnLive(key, now, i, k.name, x, k.live && !swept).then((ok) => ok || void play());
    clearTimeout(loadLater);
    if (k.live && !swept) return go();
    loadLater = setTimeout(go, 200);
    return Promise.resolve();
  }

  // a controller's control bound to a knob on the setup the app runs on (decision 129): turned as the slider turns it, one
  // turn at a time, ending on the last value it sent, on every voice of its instrument whatever part it plays
  const turners = new Map<string, (x: number) => void>();
  function turnBound(c: SetupControl, x: number) {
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

  async function play(record = false) {
    problem = '';
    if (setupLine && setupLine.verdict !== 'clear') {
      problem = setupLine.says;
      return;
    }
    try {
      await perform(file, perf, { key, title, from, ...(page ? { page: page.name } : preset ? { page: preset.name } : {}) }, record, text);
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
    if (!(await tempoLive(key, file, now))) tempoLater = setTimeout(() => void play(), 200);
  });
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
    // (only its mix changed: its strips swapped in on its beat where it plays alone on cells' shell, decision 184)
    const unmixed = (x: string) => JSON.stringify({ ...JSON.parse(x), mix: undefined });
    if (unmixed(now) === unmixed(was)) {
      const t = setTimeout(() => void mixLive(key, snap()).then((ok) => ok || void play()), 60);
      return () => clearTimeout(t);
    }
    // (its parts of cells put on other instruments of cells, or off, swapped in on its beat where it plays from its text, #272)
    const t = setTimeout(() => void voicesLive(key, snap()).then((ok) => ok || void play()), 200);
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
      void reloadLive(key, f, $state.snapshot(untrack(() => perf)) as Performance).then((ok) => ok || void play());
    }, 120);
    return () => clearTimeout(t);
  });

  async function keepAs() {
    if (!page) return;
    const at = await savePerformance(page, perf, naming);
    naming = '';
    if (at) openPerformance(at);
  }
  const rendered = $derived(perf.voicings.some((v) => targetOf(v.to)?.kind !== 'midi' && !!targetOf(v.to)));
  const pick = (t: AuditionTarget) => chosen.choose(t);
  // the clock it runs on (decision 080): a device leading, its tempo and its Start; or this computer sending one
  const leader = $derived(clocks.leader());
  const led = $derived(clocks.leading());
  const sendsTo = $derived(clocks.leads() ? (clocks.chosen?.followers ?? []).map((f) => f.split('/').pop()).join(', ') : '');
  const isArmed = $derived(armed.key === key);
  function arm(on: boolean) {
    if (!on) return armed.disarm();
    problem = '';
    armed.arm(file, perf, { key, title, ...(page ? { page: page.name } : preset ? { page: preset.name } : {}) }, (why) => (problem = why), text);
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
  $effect(() => {
    if (chosenPart && selected !== chosenPart.id) selected = chosenPart.id;
  });
  /** The targets that fit a part, by id, shown first where its voice is chosen: drums for drums, else those named for its range. */
  const fitting = (part: ScorePart): string[] => suggestionsFor(part, targets).map((t) => t.id);

  // one set of keys, played by hand on a part's instrument (#235's companion): its first voice of cells, or a device's
  // voice on its channel; heard alone, beside the performance, a part's knobs its voice's
  const handsPart = $derived(selected ?? null);
  const handsTargetOf = (part: ScorePart) =>
    voicesOf(part)
      .map(({ v, i }) => ({ v, i, target: targetOf(v.to) }))
      .find((x) => !!x.target?.cells || (x.target?.kind === 'midi' && !!x.target.output && !!x.target.channel));
  const handsable = (part: ScorePart) => !!handsTargetOf(part);
  const handsVoice = $derived.by(() => {
    const part = parts.find((p) => p.id === handsPart && handsable(p));
    const x = part && handsTargetOf(part);
    return part && x?.target ? { part, v: x.v, i: x.i, target: x.target } : null;
  });
  const handsId = $derived(handsVoice ? `${key}#${handsVoice.part.id}` : '');
  /** Its keys from the C at or below the part's lowest note to the C at or above its highest, two octaves at least. */
  const handsSpan = $derived.by(() => {
    if (!handsVoice) return null;
    const [lo, hi] = handsVoice.part.range;
    const low = lo - (((lo % 12) + 12) % 12);
    return { low, high: Math.max(low + 24, hi + ((12 - (hi % 12)) % 12)) };
  });
  const struck = new Map<number, (data: readonly number[]) => void>();
  function strikeKey(note: number, velocity: number) {
    const h = handsVoice;
    if (!h) return;
    const send = h.target.cells
      ? (data: readonly number[]) => hands.send(handsId, h.target, data, h.v.knobs, partVoice(h.part))
      : (data: readonly number[]) => h.target.output?.()?.send([(data[0]! & 0xf0) | (h.target.channel! - 1), data[1]!, data[2]!]);
    struck.set(note, send);
    send([0x90, note, Math.max(1, Math.min(127, velocity))]);
  }
  function unstrikeKey(note: number) {
    struck.get(note)?.([0x80, note, 0]);
    struck.delete(note);
  }
  // (a part chosen anew, or the view gone: what was held let go, its shell closed)
  $effect(() => {
    const id = handsId;
    return () => {
      [...struck.keys()].forEach(unstrikeKey);
      hands.close(id);
    };
  });
  // a keyboard's or pads' MIDI, heard on any input, plays the part the keys play: only listened to
  $effect(() => {
    const midi = devices.midi;
    if (!midi || !handsVoice) return;
    return midi.tap((m) => {
      if (m.dir !== 'rx') return;
      const [status = 0, note = 0, velocity = 0] = m.data;
      const kind = status & 0xf0;
      if (kind === 0x90 && velocity > 0) strikeKey(note, velocity);
      else if (kind === 0x80 || kind === 0x90) unstrikeKey(note);
    });
  });
</script>

<section class="performer" aria-label="Perform">
  {#if setupLine && setupLine.verdict !== 'clear'}
    <p class="row needs">
      <Dot tone="look" title={setupLine.verdict} />
      <span>{setupLine.says}</span>
      {#if needs}<button type="button" onclick={() => needs && setups.runOn(needs)}>{setupLine.fixes?.[0]?.label}</button>{:else}<span class="soft small">
          It is not in the library.
        </span>{/if}
    </p>
  {/if}
  <div class="transport" role="group" aria-label="Transport">
    <div class="buttons">
      <PlayButton playing={playing || busy} {busy} primary stopLabel={busy ? 'Starting…' : 'Stop'} onplay={() => play()} onstop={() => playback.stop()} />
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
      <button type="button" class="icon" aria-label="Loop" aria-pressed={perf.loop} title="Loop: it comes round at its end" onclick={() => set({ ...perf, loop: !perf.loop })}>
        <Icon name="loop" />
      </button>
    </div>
    <label class="slide">
      <span class="label">Tempo</span>
      <Slider min="0.5" max="2" step="0.01" value={perf.tempo} oninput={setTempo} />
      <span class="num">{Math.round(bpm(file.tempos[0]!) * perf.tempo)} BPM</span>
    </label>
    <label class="slide">
      <span class="label">Swing</span>
      <Slider min="0.5" max="0.75" step="0.01" value={perf.swing} oninput={(v) => set({ ...perf, swing: v })} />
      <span class="num">{Math.round(perf.swing * 100)} %</span>
    </label>
    <div class="slide transpose">
      <span class="label">Transpose</span>
      <Transpose compact value={perf.transpose} steps={TRANSPOSE_STEPS} name={intervalName} label="Transpose" onchange={(v) => set({ ...perf, transpose: v })} />
      {#if perf.transpose}<span class="soft small">{intervalName(perf.transpose)}</span>{/if}
    </div>
  </div>
  {#if text && fromItsText.by[key] !== undefined}
    <p class="how small" class:own={fromItsText.by[key] === ''} data-from-text={fromItsText.by[key] === '' ? 'yes' : 'no'}>
      {#if fromItsText.by[key] === ''}<Icon name="cells" size="1em" /> Live from its own text of cells, each part on the instrument chosen below{:else}Live from its notes, as
        {fromItsText.by[key]}; played as written, its parts of cells play its own text{/if}
    </p>
  {/if}
  {#if leader}
    <p class="clock">
      <Icon name="clock" />
      {led?.bpm ? `Follows ${leader.title} at ${led.bpm} BPM` : `${leader.title} leads; no clock heard from it yet`}
      <label><input type="checkbox" checked={isArmed} onchange={(e) => arm(e.currentTarget.checked)} /> Play on its Start, stop on its Stop</label>
    </p>
  {:else if sendsTo}
    <p class="clock"><Icon name="clock" /> Sends a clock and Start to {sendsTo} as it plays</p>
  {/if}
  {#if playing}<Readhead {key} />{/if}

  <div class="parts" role="list" aria-label="Parts and their voices">
    {#each parts as p, at (p.id)}
      {@const mine = voicesOf(p)}
      {@const isChosen = chosenPart?.id === p.id}
      <div class="part" class:off={!mine.length} class:chosen={isChosen} role="listitem" style:--part={parts.length > 1 ? groupHex(at) : 'var(--accent)'} data-part={p.id}>
        <div class="line">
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
            <span class="meta num">{p.notes} notes · {p.range[0] === p.range[1] ? p.range[0] : `${p.range[0]}–${p.range[1]}`}{p.drums ? ' · drums' : ''}</span>
          </button>
          <!-- its level as it plays live on cells' shell, read back by cells' taps (decision 133 there) -->
          <span class="level">
            {#if liveLevels.key === key}
              {@const level = Math.max(-1, ...mine.map(({ i }) => liveLevels.of[i] ?? -1))}
              {@const db = level > 0 ? 20 * Math.log10(level) : -Infinity}
              {#if level >= 0}<Meter
                  thin
                  value={Math.max(0, (db + METER_FLOOR) / METER_FLOOR)}
                  label="{p.label}’s level"
                  text={Number.isFinite(db) ? `${db.toFixed(0)} dBFS` : 'silent'}
                />{/if}
            {/if}
          </span>
          <span class="ms">
            <button
              type="button"
              class="ghost small"
              aria-pressed={!!strip(p)?.mute}
              aria-label="Mute {p.label}"
              title="Mute: {p.label} not heard as it plays"
              onclick={() => setStrip(p, { mute: !strip(p)?.mute })}
            >
              M
            </button>
            <button
              type="button"
              class="ghost small"
              class:quiet={soloed && !strip(p)?.solo}
              aria-pressed={!!strip(p)?.solo}
              aria-label="Solo {p.label}"
              title="Solo: only the soloed parts heard"
              onclick={() => setStrip(p, { solo: !strip(p)?.solo })}
            >
              S
            </button>
          </span>
          <span class="ons">
            {#each mine as { v, i } (i)}
              <TargetPicker
                {targets}
                chosen={targetOf(v.to)}
                onchoose={(t) => (pick(t), changeVoice(i, { to: t.id }))}
                label="{p.label}{mine.length > 1 ? ` voice ${mine.findIndex((x) => x.i === i) + 1}` : ''} on"
                suggested={fitting(p)}
                compact
                showLabel={false}
                withOutput={false}
              />
            {:else}
              <button type="button" class="ghost add" onclick={() => addVoice(p)}>silent · give it a voice</button>
            {/each}
          </span>
        </div>
        {#if isChosen && mine.length}
          <div class="strip" role="group" aria-label="{p.label}’s strip">
            {#if mixedHere(p)}
              <label class="knob">
                <span class="soft small">level</span>
                <Slider min="0" max="1" step="0.01" value={strip(p)?.level ?? 1} aria-label="{p.label}: level" oninput={(x) => setStrip(p, { level: x })} />
                <span class="num small">{Math.round((strip(p)?.level ?? 1) * 100)} %</span>
              </label>
              <label class="knob">
                <span class="soft small">pan</span>
                <Slider min="-1" max="1" step="0.05" value={strip(p)?.pan ?? 0} aria-label="{p.label}: pan" oninput={(x) => setStrip(p, { pan: x })} />
                <span class="num small">{panWords(strip(p)?.pan ?? 0)}</span>
              </label>
            {:else}
              <span class="soft small">Mixed on its device: its level and pan are the device’s own.</span>
            {/if}
          </div>
          <div class="voices">
            {#each mine as { v, i } (i)}
              <span class="voice">
                <span class="on-name">{targetOf(v.to)?.label ?? v.to}</span>
                {#if !targetOf(v.to)}<span class="warn small">{v.to} is not here</span>{/if}
                {#if !p.drums}<Transpose
                    compact
                    value={v.transpose ?? 0}
                    steps={TRANSPOSE_STEPS}
                    name={intervalName}
                    label="{p.label} on this voice, transposed"
                    onchange={(t) => changeVoice(i, { transpose: t })}
                  />{/if}
                {#if !p.drums && processors.length}
                  <!-- a processor its notes go through first (#272): an arpeggiator, a sequence, one written in cells -->
                  <label class="knob">
                    <span class="soft small">through</span>
                    <select
                      class="ghost small"
                      aria-label="{p.label}: through a processor"
                      value={v.through ?? ''}
                      onchange={(e) => changeVoice(i, { through: e.currentTarget.value || null })}
                    >
                      <option value="">nothing</option>
                      {#each processors as x (x.name)}<option value={x.name}>{x.title}</option>{/each}
                    </select>
                  </label>
                {/if}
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
                    {#if dk}<button type="button" class="ghost learn" aria-label="Take {dk.label} off {p.label}'s voice" onclick={() => removeDeviceKnob(i, v, f.name)}>
                        ×
                      </button>{/if}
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
                <button type="button" class="ghost icon" aria-label="Take this voice off {p.label}" onclick={() => removeVoice(i)}><Icon name="close" /></button>
              </span>
            {/each}
            <button type="button" class="ghost add" aria-label="Add a voice to {p.label}" onclick={() => addVoice(p)}><Icon name="plus" />voice</button>
          </div>
        {/if}
      </div>
    {/each}
  </div>
  {#if handsVoice && handsSpan}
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
      {#if hands.problem && hands.playing(handsId)}<p class="warn small">{hands.problem}</p>{/if}
    </div>
  {/if}
  {#if rendered}<p class="row"><OutputPicker /></p>{/if}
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
  {#if ofCells && (page || preset)}
    <p class="row">
      <button type="button" onclick={renderIt} disabled={rendering} aria-busy={rendering}><Icon name="import" />{rendering ? 'Rendering…' : 'Render to a recording'}</button>
      <span class="soft small">Its voices of cells, whole, rendered by cells into a recording; a device’s or this browser’s are left out.</span>
    </p>
  {/if}

  {#if setupPages.length || perf.setup}
    <p class="row">
      <label class="soft small">
        Performed with
        <select
          aria-label="The setup it is performed with"
          value={perf.setup ?? ''}
          onchange={(e) => {
            const { setup: _, ...rest } = perf;
            const name = e.currentTarget.value;
            set(name ? { ...rest, setup: name } : rest);
          }}
        >
          <option value="">any setup</option>
          {#each setupPages as s (s.name)}<option value={s.name}>{s.title}</option>{/each}
          {#if perf.setup && !needs}<option value={perf.setup}>{perf.setup}</option>{/if}
        </select>
      </label>
      {#if setupLine?.verdict === 'clear'}<span class="soft small">its controls, clock and patch are this setup's</span>{/if}
    </p>
  {/if}
  {#if page || preset}
    <div class="row presets">
      <span class="label">Kept</span>
      {#if preset}
        <span>{preset.title}</span>
        <button
          type="button"
          disabled={!changedFromPreset}
          onclick={() => preset && void updatePerformance(preset, preset.source && 'page' in preset.source ? preset.source.page : key, perf)}
        >
          <Icon name="import" />Keep as it plays now
        </button>
        <button type="button" class="ghost" disabled={!changedFromPreset} onclick={() => preset && (perf = performanceOf(preset.meta))}>As kept</button>
      {:else if page}
        {#if kept.length}
          <select
            aria-label="A kept performance"
            value=""
            onchange={(e) => {
              const k = kept.find((x) => x.name === e.currentTarget.value);
              if (k) set(performanceOf(k.meta));
              e.currentTarget.value = '';
            }}
          >
            <option value="">Recall a kept one…</option>
            {#each kept as k (k.name)}<option value={k.name}>{k.title}</option>{/each}
          </select>
        {/if}
        <input type="text" placeholder="{page.title}, performed" aria-label="The performance's title" bind:value={naming} />
        <button type="button" onclick={keepAs} disabled={!perf.voicings.length}><Icon name="plus" />Keep this performance</button>
      {/if}
    </div>
  {/if}
  {#if problem}<p class="warn">{problem}</p>{/if}
</section>

<style>
  /* the transport: play, take and loop, then tempo, swing and the whole moved, on one band that wraps */
  .transport {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem 1rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
  }
  .buttons {
    display: inline-flex;
    gap: 0.4rem;
    align-items: center;
  }
  .slide {
    display: inline-flex;
    gap: 0.5rem;
    align-items: center;
  }
  .slide :global(input[type='range']) {
    width: 6rem;
  }
  .slide .num {
    min-width: 3.6rem;
    color: var(--soft);
  }
  .how {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    margin: 0;
    color: var(--soft);
  }
  /* the parts: a line each, its instrument chosen on it; the part chosen lit in its colour, its voices open under it */
  .parts {
    display: grid;
    gap: 0.35rem;
  }
  .part {
    border: 1px solid var(--line);
    border-left: 3px solid color-mix(in srgb, var(--part) 35%, transparent);
    border-radius: var(--radius);
    background: var(--raise);
    transition:
      background 0.12s,
      border-color 0.12s;
  }
  .part.chosen {
    border-color: color-mix(in srgb, var(--part) 55%, var(--line));
    border-left-color: var(--part);
    background: color-mix(in srgb, var(--part) 9%, var(--raise));
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--part) 30%, transparent);
  }
  .line {
    display: grid;
    grid-template-columns: 1.4rem minmax(0, 1fr) auto auto minmax(9rem, auto);
    align-items: center;
    gap: 0.5rem;
    padding: 0.3rem 0.5rem;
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
  .who .name {
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .who .meta {
    color: var(--soft);
    font-size: 0.8rem;
    white-space: nowrap;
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
  .ons {
    display: inline-flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.35rem;
  }
  .voices {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.8rem;
    align-items: center;
    padding: 0.2rem 0.6rem 0.6rem 2.3rem;
  }
  .level {
    display: block;
    width: 6rem;
  }
  .ms {
    display: inline-flex;
    gap: 0.15rem;
  }
  .ms button {
    min-width: 1.6rem;
    padding: 0.1rem 0.3rem;
    font-weight: 600;
  }
  .ms button[aria-pressed='true'] {
    background: color-mix(in srgb, var(--part) 30%, var(--raise));
  }
  .ms .quiet {
    opacity: 0.5;
  }
  .strip {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 1rem;
    align-items: center;
    padding: 0.2rem 0.6rem 0 2.3rem;
  }
  .level:empty {
    width: 0;
  }
  .voice {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.35rem 0.6rem;
    align-items: center;
    padding: 0.3rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
  }
  .on-name {
    font-size: 0.85rem;
    color: var(--soft);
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
  .knob {
    display: inline-flex;
    gap: 0.25rem;
    align-items: center;
  }
  .knob :global(input[type='range']) {
    width: 5rem;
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
  .presets input {
    min-width: 12rem;
  }
</style>
