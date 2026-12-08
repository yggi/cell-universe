// The probe in the app (decisions 098 and 099): a setup's audio routing found by playing each device online and listening
// on every track of every input the computer has; where a mixer's driver declares its controls (`Driver.mixer`), the
// mixer set too, its strips heard one by one, its sends raised one at a time and its faders pulled under them. The steps
// are core's (`src/core/checks/probe.ts`); here they are sent, played and heard. The mixer's settings are asked for once,
// as every device's are (decision 073); a send the probe raised that runs away is lowered at once by the feedback guard.
// What it finds is kept on a page beside the setup's (decision 111), for a later verify, and proposed as the setup's routes.
import {
  BEFORE_MS,
  copiesOf,
  floorOf,
  hearingChecked,
  driverOf,
  FeedbackGuard,
  hearingValues,
  inputSteps,
  LATENCY_MS,
  peakDb,
  pointSteps,
  PROBE_BOUNDS,
  probeMs,
  proposedRoutes,
  resultOf,
  routingEvaluated,
  routingMapOf,
  routingVerified,
  sendSteps,
  silenceOf,
  silentValues,
  tracksOf,
  routingDifferences,
  type CheckLine,
  type CheckResult,
  type DevicePage,
  type Difference,
  type MixerSpec,
  type OpenedInput,
  type Observation,
  type ProbeSource,
  type ProbeStep,
  type ProbeTap,
  type Route,
  type RoutingMap,
  type SetupPage,
  type TapHeard,
} from '../core';
import { dialogs } from './dialogs.svelte';
import { openListening, type Listening } from '../web/recorder/listening';
import { deviceTargets } from './device-targets';
import { devices } from './devices.svelte';
import { channelsSet } from './drivers/channels';
import { keptMap, mapFile, tapWords } from './captures';
import { change } from './changes.svelte';
import { keepJson, keptJson } from './kept';
import { session } from './session.svelte';
import { hold } from './player';
import { setups, type SetupShape } from './setups.svelte';
import type { AuditionTarget } from './targets.svelte';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** How long a note rings after it is let go, the guard watching, ms; and how often the guard looks. */
const RING_MS = 700;
const GUARD_EVERY_MS = 100;
/** ms a mixer's settings are given to land before a note is played. */
const SETTLE_MS = 150;
/** A tap this loud while a send is raised is feeding back, whatever the guard has seen, dBFS. */
const CEILING_DB = -1;

/** A device the probe can play: its source, and how it is played. */
export interface Playable extends ProbeSource {
  readonly target: AuditionTarget;
  readonly key: number;
  readonly velocity: number;
  readonly channel: number;
}

/** A mixer the probe can set: its page, its spec, the channel its controls are on. */
export interface Mixer {
  readonly page: DevicePage;
  readonly spec: MixerSpec;
  readonly channel: number;
}

/** A probe kept for a setup: its map, the taps it heard on, when; on a page beside the setup's (decision 111), or in this browser. */
export interface KeptProbe {
  readonly map: RoutingMap;
  readonly taps: readonly ProbeTap[];
  readonly at: string;
  readonly where?: 'page' | 'browser';
}

/** Whether audio can pass through a device: a jack of its, not its USB, that takes audio in. */
function takesInput(page: DevicePage): boolean | undefined {
  const jacks = driverOf(page.driver)?.jacks;
  if (!jacks) return undefined;
  return jacks.some((j) => !j.usb && j.modes.some((m) => m.streams.some((s) => s.signal === 'audio' && s.direction === 'in')));
}

/** The note a device is probed with: its driver's trigger, else its drums' first pad, else middle C. */
function playable(page: DevicePage, target: AuditionTarget): Playable {
  const trigger = driverOf(page.driver)?.trigger;
  const pad = target.role === 'drums' ? target.voice?.pads?.[0]?.key : undefined;
  return {
    id: page.name,
    label: page.title,
    ...(takesInput(page) !== undefined ? { takesInput: takesInput(page)! } : {}),
    target,
    key: trigger?.note ?? pad ?? 60,
    velocity: trigger?.velocity ?? 100,
    channel: trigger?.channel ?? target.channel ?? 1,
  };
}

/** An input open for the probe: its page, its listening, its tracks. */
export type Opened = { page: DevicePage; listening: Listening; tracks: { name: string; channels: readonly number[]; jack?: string }[] };

/** ms of silence an input is listened to when opened. */
const SILENCE_MS = 400;

/** The channel counts a device's driver names tracks at: what its USB audio gives, where the driver knows. */
function expectedCounts(page: DevicePage): number[] {
  const d = driverOf(page.driver);
  return d?.recordTracks ? Array.from({ length: 32 }, (_, i) => i + 1).filter((n) => d.recordTracks!(n)) : [];
}

const keyOf = (setup: SetupPage | undefined) => `probe.${setup?.name ?? 'plugged'}`;

class Probe {
  running = $state(false);
  /** The step being taken, how far along. */
  at = $state<{ readonly says: string; readonly n: number; readonly of: number } | null>(null);
  map = $state.raw<RoutingMap | null>(null);
  taps = $state.raw<readonly ProbeTap[]>([]);
  result = $state.raw<CheckResult | null>(null);
  /** The routes the last probe shows that its setup lacks. */
  proposals = $state.raw<readonly Route[]>([]);
  /** The setup the last probe was of, by its page's name, or `plugged` for what was plugged in (decision 109). */
  of = $state<string | null>(null);
  /** What the guard did, in words. */
  guarded = $state.raw<readonly string[]>([]);
  error = $state('');
  /** What each input was heard to be (decision 101): opened, by a quick listen or by the probe, and its result. */
  opened = $state.raw<readonly OpenedInput[]>([]);
  hearing = $state.raw<CheckResult | null>(null);
  listening = $state(false);
  #stop = false;

  /** Every device online the probe can play, one voice each: the first that sounds. */
  sources(): Playable[] {
    const out: Playable[] = [];
    for (const t of deviceTargets()) {
      if (t.role === 'passed' || !t.device || out.some((p) => p.id === t.device)) continue;
      const page = devices.pages().find((p) => p.name === t.device);
      if (page) out.push(playable(page, t));
    }
    return out.slice(0, PROBE_BOUNDS.sources);
  }

  /** Every device online whose input the computer hears. */
  inputs(): DevicePage[] {
    return devices.pages().filter((p) => devices.audioFor(p)?.input);
  }

  /** The mixer online the probe can set: a driver that declares one, on a MIDI output. */
  mixer(): Mixer | undefined {
    for (const page of devices.pages()) {
      const spec = driverOf(page.driver)?.mixer;
      if (spec && devices.foundFor(page)?.output) return { page, spec, channel: channelsSet(page)[spec.part] ?? 1 };
    }
    return undefined;
  }

  /** What a probe would take, ms: the inputs phase, and with a mixer each send twice at most. */
  estimateMs(withMixer: boolean): number {
    const sources = this.sources();
    const m = withMixer ? this.mixer() : undefined;
    const play = BEFORE_MS + PROBE_BOUNDS.noteMs + RING_MS + LATENCY_MS;
    return probeMs(inputSteps(m?.spec, sources), play) + (m ? m.spec.sends.length * 2 * (play + SETTLE_MS) : 0);
  }

  /** What is kept in this browser for a setup forgotten (decision 109); a page is the library's, taken away as any page is. */
  forget(setup?: SetupPage): void {
    keepJson(keyOf(setup), undefined);
    this.keeps++;
  }
  /** Bumped when what is kept changes, so what reads it follows. */
  keeps = $state(0);

  /** The probe kept for a setup: its page beside the setup's (decision 111), else what this browser kept before there were pages. */
  kept(setup?: SetupPage): KeptProbe | undefined {
    void [this.keeps, session.library];
    const page = setup && keptMap(setup.name);
    if (page) return { map: page.map, taps: page.taps, at: page.captured, where: 'page' };
    return this.#browser(setup);
  }
  #browser(setup?: SetupPage): KeptProbe | undefined {
    const v = keptJson(keyOf(setup));
    return v && typeof v === 'object' && 'map' in v && 'taps' in v ? { ...(v as KeptProbe), where: 'browser' } : undefined;
  }
  /** A map kept in this browser alone, before there were pages, which a capture can keep as one. */
  unpaged(setup?: SetupPage): KeptProbe | undefined {
    void [this.keeps, session.library];
    return setup && keptMap(setup.name) ? undefined : this.#browser(setup);
  }

  stop() {
    this.#stop = true;
  }

  /**
   * A probe run: `evaluate` every phase the mixer allows, `verify` its inputs only, compared with the probe kept. With a
   * mixer, the person's word first that the room is safe, and their allowance for its settings; `scene` recalled after.
   */
  async run(o: { readonly mode: 'evaluate' | 'verify'; readonly setup?: SetupPage; readonly useMixer: boolean; readonly scene?: number }): Promise<void> {
    if (this.running) return;
    this.error = '';
    const was = o.mode === 'verify' ? this.kept(o.setup) : undefined;
    if (o.mode === 'verify' && !was) {
      this.error = 'Nothing kept to verify against: probe and capture first.';
      return;
    }
    const sources = this.sources();
    const inputs = this.inputs();
    const mixer = o.useMixer ? this.mixer() : undefined;
    if (!sources.length) this.error = 'No device with voices is plugged in on MIDI: nothing to play.';
    else if (!inputs.length) this.error = 'No input the computer hears is plugged in, or allowed yet: allow one in Record.';
    if (this.error) return;
    if (mixer && !(await this.#safe(mixer, o.scene))) return;

    this.running = true;
    this.#stop = false;
    this.of = o.setup?.name ?? 'plugged';
    this.map = null;
    this.result = null;
    this.proposals = [];
    this.guarded = [];
    let listenings: Opened[] = [];
    const lines: CheckLine[] = [];
    try {
      const got = await this.open(inputs);
      listenings = got.open;
      lines.push(...got.lines);
      if (!listenings.length) throw new Error('No input could be opened.');
      const taps: ProbeTap[] = listenings.flatMap(({ page, tracks }) =>
        tracks.map((t) => {
          const strip = mixer && page === mixer.page ? mixer.spec.strips.find((s) => s.jack === t.jack)?.n : undefined;
          return { id: `${page.name}#${t.name}`, device: page.name, label: t.name, ...(t.jack ? { jack: t.jack } : {}), ...(strip !== undefined ? { strip } : {}) };
        }),
      );
      this.taps = taps;

      const observations: Observation[] = [];
      const exec = async (steps: readonly ProbeStep[]) => {
        for (let i = 0; i < steps.length && !this.#stop; i++) {
          const step = steps[i]!;
          this.at = { says: step.says, n: i + 1, of: steps.length };
          if (step.kind === 'set') {
            this.#set(mixer!, step.values);
            await wait(SETTLE_MS);
          } else {
            const source = sources.find((s) => s.id === step.source)!;
            observations.push(await this.#play(source, step, listenings, mixer));
          }
        }
      };
      const mapNow = () => routingMapOf({ taps, sources, observations });

      await exec(inputSteps(mixer?.spec, sources));
      if (mixer && o.mode === 'evaluate' && !this.#stop) {
        await exec(sendSteps(mixer.spec, mapNow(), sources));
        await exec(pointSteps(mixer.spec, mapNow(), sources));
      }
      const map = mapNow();
      this.map = map;
      const title = (id: string) => setups.title(id);
      this.hearing = hearingChecked(this.opened, map, title);
      const checked = o.mode === 'verify' ? routingVerified(was!.map, map, { taps, title }) : routingEvaluated(map, { taps, title, ...(mixer ? { mixer: mixer.spec } : {}) });
      const stopped: CheckLine[] = this.#stop ? [{ verdict: 'look', says: 'Stopped before the end: what it found so far.' }] : [];
      this.result = resultOf('routing', o.mode, [...checked.lines, ...lines, ...stopped, ...this.guarded.map((g) => ({ verdict: 'warn' as const, says: g }))]);
      const has = (o.setup ?? setups.current()).routes;
      this.proposals = proposedRoutes(map, { taps, ...(mixer ? { mixer: { device: mixer.page.name, spec: mixer.spec } } : {}), has });
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    } finally {
      for (const l of listenings) l.listening.close();
      if (mixer) this.#close(mixer, o.scene);
      this.running = false;
      this.at = null;
    }
  }

  /** Each input opened at all its channels, its tracks named by its driver, and what it gives and holds in a moment's silence. */
  async open(inputs: readonly DevicePage[]): Promise<{ open: Opened[]; lines: CheckLine[] }> {
    const open: Opened[] = [];
    const lines: CheckLine[] = [];
    const opened: OpenedInput[] = [];
    for (const page of inputs) {
      try {
        const driver = driverOf(page.driver);
        let count = 0;
        const listening = await openListening({
          deviceId: devices.audioFor(page)!.input!.id,
          seconds: 15,
          keep: (channels) => ((count = channels), Array.from({ length: channels }, (_, i) => i)),
        });
        const tracks = (driver?.recordTracks?.(count) ?? tracksOf(count)).map((t) => ({ name: t.name, channels: t.channels, ...(t.jack ? { jack: t.jack } : {}) }));
        open.push({ page, listening, tracks });
        const to = listening.now();
        await wait(SILENCE_MS);
        const silence = (await listening.read(to, listening.now())) ?? [];
        const copies = copiesOf(silence);
        opened.push({
          device: page.name,
          title: page.title,
          label: listening.label,
          channels: listening.channels,
          expected: expectedCounts(page),
          taps: tracks.map((t) => `${page.name}#${t.name}`),
          ...(copies !== undefined ? { copies } : {}),
          ...(silence.length ? { floorDb: floorOf(silence) } : {}),
        });
      } catch (e) {
        lines.push({ verdict: 'look', says: `${page.title} was not listened to: ${e instanceof Error ? e.message : String(e)}` });
      }
    }
    this.opened = opened;
    return { open, lines };
  }

  /** Every input listened to for a moment, nothing played: what each gives and holds, the first step of telling it from a microphone. */
  async listen(): Promise<void> {
    if (this.running || this.listening) return;
    this.listening = true;
    try {
      const { open, lines } = await this.open(this.inputs());
      for (const o of open) o.listening.close();
      const said = hearingChecked(this.opened);
      this.hearing = resultOf('connection', 'evaluate', [...said.lines, ...lines]);
    } finally {
      this.listening = false;
    }
  }

  /** The person's word that a probe through the mixer is safe, and their allowance for its settings. */
  async #safe(mixer: Mixer, scene: number | undefined): Promise<boolean> {
    const sceneWord = scene !== undefined ? `scene ${mixer.spec.scenes?.[scene] ?? scene + 1} recalled after` : 'every level and send left off after';
    const ok = await dialogs.ask({
      title: `Probe through ${mixer.page.title}?`,
      body: `The probe sets ${mixer.page.title}'s levels and sends from here and plays each device in turn; its mix as it stands is lost unless saved to a scene on it. ${sceneWord[0]!.toUpperCase()}${sceneWord.slice(1)}.`,
      list: [
        'Master, monitor and phones down: a send that returns to itself feeds back.',
        'A send the probe raised that runs away is lowered at once; one it did not raise is yours to pull down.',
        "What it can't set (gain, the master, the pre/post switch) stays as you left it.",
      ],
      confirm: 'Probe',
    });
    if (!ok) return false;
    const probing = { ...hearingValues(mixer.spec) };
    for (const s of mixer.spec.strips) for (const id of Object.values(s.sends)) probing[id] = mixer.spec.probe;
    const recall = scene !== undefined && mixer.spec.recall ? [mixer.spec.recall(scene, mixer.channel)] : [];
    return devices.allows(
      mixer.page,
      [...mixer.spec.messages(probing, mixer.channel), ...recall],
      'person',
      `The probe sets ${mixer.page.title}'s levels and sends, one at a time.`,
    );
  }

  #set(mixer: Mixer, values: Readonly<Record<string, number>>): void {
    for (const m of mixer.spec.messages(values, mixer.channel))
      if (!devices.play(mixer.page, m, undefined, 'person', true)) throw new Error(`${mixer.page.title} is not plugged in, or its settings may not be sent.`);
  }

  /** The mixer left as the person chose: a scene recalled, else every level and send off. */
  #close(mixer: Mixer, scene: number | undefined): void {
    try {
      if (scene !== undefined && mixer.spec.recall) devices.play(mixer.page, mixer.spec.recall(scene, mixer.channel), undefined, 'person', true);
      else this.#set(mixer, silentValues(mixer.spec));
    } catch {
      // unplugged mid-probe: nothing to leave
    }
  }

  /** A tap in words: its device's title and its track. */
  #tapWords(id: string): string {
    const t = this.taps.find((x) => x.id === id);
    return t ? `${setups.title(t.device)} ${t.label}` : id;
  }

  /** Each tap's peak, dBFS, over a listening's channels `[from, to)`. */
  #levels(
    spans: readonly { page: DevicePage; tracks: readonly { name: string; channels: readonly number[] }[]; span?: Float32Array[]; from: number; to: number }[],
  ): Record<string, number> {
    const out: Record<string, number> = {};
    for (const s of spans)
      for (const t of s.tracks)
        out[`${s.page.name}#${t.name}`] = Math.max(-Infinity, ...t.channels.map((c) => (s.span?.[c] ? peakDb(s.span[c]!.subarray(s.from, s.to)) : -Infinity)));
    return out;
  }

  /** A source played once and heard on every tap: before it, while it sounds, the guard watching after it is let go. */
  async #play(
    source: Playable,
    step: Extract<ProbeStep, { kind: 'play' }>,
    listenings: readonly { page: DevicePage; listening: Listening; tracks: readonly { name: string; channels: readonly number[] }[] }[],
    mixer: Mixer | undefined,
  ): Promise<Observation> {
    const send = source.target.output?.();
    if (!send) throw new Error(`${source.label} is not plugged in on MIDI.`);
    const from = listenings.map((l) => l.listening.now());
    await wait(BEFORE_MS);
    const on = listenings.map((l) => l.listening.now());
    const release = hold(source.key, source.velocity, send, source.channel);
    try {
      await wait(PROBE_BOUNDS.noteMs);
    } finally {
      release();
    }
    // the guard, while it rings: a send this play raised lowered at once if a tap runs away
    const guard = new FeedbackGuard();
    const recent = async () => {
      const spans = await Promise.all(
        listenings.map(async (l) => {
          const to = l.listening.now();
          const n = Math.round((GUARD_EVERY_MS / 1000) * l.listening.rate);
          return { page: l.page, tracks: l.tracks, span: await l.listening.read(to - n, to), from: 0, to: n };
        }),
      );
      return this.#levels(spans);
    };
    const t0 = performance.now();
    if (step.raised && mixer) guard.released(0, await recent());
    let lowered = false;
    for (let t = 0; t < RING_MS + LATENCY_MS; t += GUARD_EVERY_MS) {
      await wait(GUARD_EVERY_MS);
      if (!step.raised || !mixer || lowered) continue;
      const levels = await recent();
      const loud = Object.entries(levels)
        .filter(([, db]) => db >= CEILING_DB)
        .map(([tap]) => tap);
      const tripped = [...new Set([...guard.feed(performance.now() - t0, levels), ...loud])];
      if (!tripped.length) continue;
      const strip = mixer.spec.strips.find((s) => s.n === step.raised!.strip);
      const id = strip?.sends[step.raised.send];
      if (id) this.#set(mixer, { [id]: mixer.spec.off });
      lowered = true;
      const label = mixer.spec.sends.find((s) => s.id === step.raised!.send)?.label ?? step.raised.send;
      this.guarded = [
        ...this.guarded,
        `${label} on ${strip?.label ?? `CH ${step.raised.strip}`} ran away on ${tripped.map((t) => this.#tapWords(t)).join(', ')}: lowered at once.`,
      ];
    }
    const heard: TapHeard[] = [];
    for (let i = 0; i < listenings.length; i++) {
      const l = listenings[i]!;
      const span = await l.listening.read(from[i]!, l.listening.now());
      if (!span) throw new Error(`${l.page.title}'s input fell behind: the probe stopped.`);
      const cut = Math.min(on[i]! - from[i]!, span[0]!.length);
      const quiet = silenceOf(cut, l.listening.rate);
      for (const t of l.tracks) {
        const level = (a: number, b: number) => Math.max(-Infinity, ...t.channels.map((c) => (span[c] ? peakDb(span[c]!.subarray(a, b)) : -Infinity)));
        heard.push({ tap: `${l.page.name}#${t.name}`, before: level(quiet.from, quiet.to), peak: level(cut, span[0]!.length) });
      }
    }
    return { tag: step.tag, source: source.id, heard };
  }

  /** What a capture would change from the map kept beside the setup (decision 111), before it is kept; none with nothing to keep. */
  pending(setup: SetupPage | undefined, title?: string): Difference[] | undefined {
    void [this.keeps, session.library];
    const fresh = this.map && this.of === (setup?.name ?? 'plugged');
    const from = fresh ? { map: this.map!, taps: this.taps } : this.unpaged(setup);
    if (!from) return undefined;
    const was = setup ? keptMap(setup.name) : undefined;
    const rows = routingDifferences(was?.map, from.map, { tap: tapWords(from.taps, was?.taps ?? []), title: (n) => setups.title(n) });
    const routes = fresh ? this.proposals : [];
    const ways = routes.map((r) => `${setups.title(r.from)} → ${setups.title(r.to)}`).join(', ');
    return [
      ...(setup ? [] : [{ key: 'setup', label: 'A new setup', from: '—', to: title ?? 'Probed' }]),
      ...(routes.length ? [{ key: 'routes', label: routes.length === 1 ? 'A route' : `${routes.length} routes`, from: '—', to: ways }] : []),
      ...rows,
    ];
  }

  /**
   * The last probe (or, with none of this setup's, the map this browser kept) kept as the setup's routing map, a page
   * beside its own (decision 111), with the routes it found added to the setup: one change, one Undo. With no setup page,
   * a new setup is saved with them and its map beside it, the same change.
   */
  async capture(setup: SetupPage | undefined, title?: string): Promise<string | undefined> {
    const fresh = this.map && this.of === (setup?.name ?? 'plugged');
    const from = fresh ? { map: this.map!, taps: this.taps } : this.unpaged(setup);
    if (!from) return undefined;
    const captured = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const routes = fresh ? this.proposals : [];
    let name: string | undefined;
    const ok = await change('Capturing the routing…', async () => {
      if (setup) {
        const write = [mapFile({ setup: setup.name, title: setup.title, ...from, captured })];
        if (routes.length) {
          const r = setups.routesAdded(setup, routes).rule(await session.textOf(setup.name));
          if ('problem' in r) throw new Error(`${setup.title}: ${r.problem}`);
          write.push({ path: `${setup.name}.md`, data: r.text });
        }
        name = setup.name;
        return { say: `Kept ${setup.title}'s routing${routes.length ? `, and added ${routes.length} route${routes.length === 1 ? '' : 's'}` : ''}.`, write };
      }
      const now: SetupShape = setups.current();
      const t = title ?? 'Probed';
      const saved = setups.saved(t, { ...now, routes: [...now.routes, ...routes] });
      name = saved.name;
      return { say: `Saved ${t} with its routing.`, write: [saved.file, mapFile({ setup: saved.name, title: t, ...from, captured })] };
    });
    if (!ok || !name) return undefined;
    // kept on its page now: the browser's copy goes
    keepJson(keyOf(setup), undefined);
    this.keeps++;
    if (fresh) this.proposals = [];
    this.of = name;
    return name;
  }
}

export const probe = new Probe();
