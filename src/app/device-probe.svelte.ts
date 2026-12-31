// The device probe in the app (decisions 101 and 139): one device asked who it is, played (or a tone or another device's
// note played through it), its programs switched and its CCs swept one at a time, every track of every input listened
// to, what it sends back heard; each a part run alone or with the others, its findings in its tier. Asked every time, as experimental: an unknown device's program changes and CCs overwrite
// what it is playing, and some devices keep what is changed. The steps and what they mean are core's
// (`src/core/checks/device.ts`); its profile is kept on a page beside the device's (decision 111).
import {
  BEFORE_MS,
  closingCcs,
  DEVICE_PROBE_BOUNDS,
  deviceEvaluated,
  devicePlanProblem,
  deviceProfileOf,
  deviceVerified,
  driverFor,
  aRole,
  isRole,
  ROLES,
  withKey,
  rolesOf,
  findSteps,
  probePartsOf,
  planPlays,
  profileOfParts,
  profileDifferences,
  heardFrom,
  heardSays,
  INQUIRY,
  isIdentityReply,
  LATENCY_MS,
  namedIdentity,
  peakDb,
  readIdentity,
  silenceOf,
  soundingChannel,
  soundOf,
  programSteps,
  ccSteps,
  sweepProgram,
  verifyPlan,
  type CheckResult,
  type CheckTier,
  type ProbePart,
  type Difference,
  type DeviceHeard,
  type HeldRole,
  type Role,
  type DeviceObservation,
  type DevicePage,
  type DevicePlan,
  type DeviceProfile,
  type DeviceStep,
  type ProbeTap,
} from '../core';
import { tone } from '../web/local/listen';
import { deviceTargets } from './device-targets';
import { devices } from './devices.svelte';
import { dialogs } from './dialogs.svelte';
import { keptProfile, profileFile, tapWords } from './captures';
import { change } from './changes.svelte';
import { keepJson, keptJson } from './kept';
import { verdictFor } from './impacts.svelte';
import { notify } from './notify.svelte';
import { editPage } from './pages.svelte';
import { hold } from './player';
import { probe, type Opened } from './probe.svelte';
import { session } from './session.svelte';
import { setups } from './setups.svelte';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** ms an excitation rings after it stops, before it is cut; ms a program or CC is given to land. */
const RING_MS = 150;
const LAND_MS = 30;

/** What excites a device: its own note, a tone from one of this computer's outputs (`''` the system's), or another device's voice. */
export type Exciter =
  { readonly kind: 'self' } | { readonly kind: 'tone'; readonly output: string; readonly label: string } | { readonly kind: 'voice'; readonly id: string; readonly label: string };

/** What plays through a device, of the exciters: a tone or another device's voice. */
export type Through = Exclude<Exciter, { readonly kind: 'self' }>;

/** A device's profile kept: on a page beside the device's (decision 111), or in this browser before there were pages. */
export interface KeptProfile {
  readonly profile: DeviceProfile;
  readonly taps: readonly ProbeTap[];
  readonly at: string;
  readonly where?: 'page' | 'browser';
}

const profileKey = (page: DevicePage) => `device-profile.${page.name}`;

class DeviceProbe {
  running = $state(false);
  at = $state<{ readonly says: string; readonly n: number; readonly of: number } | null>(null);
  profile = $state.raw<DeviceProfile | null>(null);
  /** The last run's findings, a result for each tier its parts reach (decision 139). */
  results = $state.raw<readonly CheckResult[]>([]);
  /** The parts the last run ran. */
  parts = $state.raw<readonly ProbePart[]>([]);
  taps = $state.raw<readonly ProbeTap[]>([]);
  error = $state('');
  /** The page the last run was of. */
  of = $state<string | null>(null);
  #stop = false;

  /** The roles the person said a device has, on its page (decision 102). */
  said(page: DevicePage): readonly Role[] {
    return page.roles ?? [];
  }
  /** The person's word on its roles written to its page, in the roles' order, with an Undo; none takes the key out. */
  setSaid(page: DevicePage, roles: readonly Role[]): Promise<boolean> {
    const list = ROLES.filter((r) => roles.includes(r));
    return editPage(
      'Saving…',
      page,
      (t) => withKey(t, 'roles', list.length ? [...list] : undefined),
      list.length ? `${page.title} is ${list.map(aRole).join(', ')}.` : `${page.title}’s roles are its driver’s.`,
    );
  }

  /** A device's roles: its driver's facts, the person's word, and what its kept profile found (decision 102). */
  roles(page: DevicePage): HeldRole[] {
    return rolesOf(driverFor(page), this.said(page), (this.kept(page)?.profile.roles ?? []).filter(isRole));
  }

  /** Bumped when what is kept changes, so what reads it follows. */
  keeps = $state(0);
  /** What this browser kept of a device's profile forgotten (decision 109); a page is the library's, taken away as any page is. */
  forget(page: DevicePage): void {
    keepJson(profileKey(page), undefined);
    this.keeps++;
  }

  /** A device's kept profile: its page beside the device's (decision 111), else what this browser kept before there were pages. */
  kept(page: DevicePage): KeptProfile | undefined {
    void [this.keeps, session.library];
    const p = keptProfile(page.name);
    if (p) return { profile: p.profile, taps: p.taps, at: p.captured, where: 'page' };
    return this.#browser(page);
  }
  #browser(page: DevicePage): KeptProfile | undefined {
    const v = keptJson(profileKey(page));
    return v && typeof v === 'object' && 'profile' in v ? { ...(v as KeptProfile), where: 'browser' } : undefined;
  }
  /** A profile kept in this browser alone, which a capture can keep as a page. */
  unpaged(page: DevicePage): KeptProfile | undefined {
    void [this.keeps, session.library];
    return keptProfile(page.name) ? undefined : this.#browser(page);
  }

  /** What can excite a device played through: this computer's outputs, and the voices of the other devices online. */
  exciters(page: DevicePage): Through[] {
    const outputs = devices.pages().flatMap((p) => {
      const out = devices.audioFor(p)?.output;
      return out ? [{ kind: 'tone' as const, output: out.id, label: `A tone from ${p.title}'s output` }] : [];
    });
    const voices = deviceTargets()
      .filter((t) => t.device !== page.name && t.role !== 'passed' && !t.shares)
      .map((t) => ({ kind: 'voice' as const, id: t.id, label: `A note on ${t.group}: ${t.label}` }));
    return [...outputs, { kind: 'tone', output: '', label: "A tone from this computer's output" }, ...voices];
  }

  stop() {
    this.#stop = true;
  }

  #tapWords = (id: string) => {
    const t = this.taps.find((x) => x.id === id);
    return t ? `${setups.title(t.device)} ${t.label}` : id;
  };

  /**
   * A probe of a device: `evaluate` the plan, `verify` a short one against its kept profile. The person's word first,
   * every time: their sound turned down, what the device plays now theirs to lose.
   */
  async run(page: DevicePage, o: { readonly mode: 'evaluate' | 'verify'; readonly plan: DevicePlan; readonly exciter: Exciter }): Promise<void> {
    if (this.running) return;
    this.error = '';
    const was = o.mode === 'verify' ? this.kept(page) : undefined;
    if (o.mode === 'verify' && !was) {
      this.error = 'Nothing kept to verify against: probe and capture first.';
      return;
    }
    // a verify is the short probe its profile makes (decision 101 §4): only how it is excited is the run's
    const plan = was ? verifyPlan(was.profile, { excite: o.plan.excite, key: o.plan.key, ...(o.plan.parts ? { parts: o.plan.parts } : {}) }) : o.plan;
    const parts = probePartsOf(plan);
    const problem = devicePlanProblem(plan);
    const found = devices.foundFor(page);
    // a part that plays nothing (who it is, alone) listens on no input
    const inputs = planPlays(plan) ? probe.inputs() : [];
    this.error =
      problem ??
      (!found?.output
        ? `${page.title} is not plugged in on MIDI.`
        : planPlays(plan) && !inputs.length
          ? 'No input the computer hears is plugged in, or allowed yet: allow one in Record.'
          : '');
    if (this.error) return;
    if (!(await this.#safe(page, plan))) return;

    this.running = true;
    this.#stop = false;
    this.profile = null;
    this.results = [];
    this.parts = parts;
    this.of = page.name;
    const answers: { data: Uint8Array; at: number }[] = [];
    const unlisten = devices.listen(page, (data) => answers.push({ data, at: performance.now() }));
    let open: Opened[] = [];
    let channel: number | undefined;
    const observations: DeviceObservation[] = [];
    try {
      if (inputs.length) {
        open = (await probe.open(inputs)).open;
        if (!open.length) throw new Error('No input could be opened.');
      }
      this.taps = open.flatMap(({ page: p, tracks }) => tracks.map((t) => ({ id: `${p.name}#${t.name}`, device: p.name, label: t.name, ...(t.jack ? { jack: t.jack } : {}) })));
      let identity: DeviceProfile['identity'];
      const exec = async (steps: readonly DeviceStep[]) => {
        for (let i = 0; i < steps.length && !this.#stop; i++) {
          const step = steps[i]!;
          this.at = { says: step.says, n: i + 1, of: steps.length };
          if (step.kind === 'inquiry') identity = await this.#ask(page);
          else observations.push(await this.#excite(page, step, open, o.exciter, plan));
        }
      };
      // each part only what it sends: the CCs alone ask nothing and switch no program
      await exec(findSteps(plan));
      channel = soundingChannel(plan, observations);
      if (parts.includes('programs')) await exec(programSteps(plan, channel));
      if (parts.includes('ccs')) await exec(ccSteps(plan, channel, sweepProgram(observations)));
      const heard = answers.filter((a) => !isIdentityReply(a.data));
      const profile = deviceProfileOf({
        device: page.name,
        plan,
        observations,
        ...(identity ? { identity } : {}),
        answers: heardSays(page.title, heardFrom(heard.map((a) => ({ data: a.data, at: a.at })))),
        sent: heard.length > 0,
        ...(o.exciter.kind === 'tone' ? { inDb: DEVICE_PROBE_BOUNDS.toneDb } : {}),
      });
      this.profile = profile;
      const words = { title: page.title, tapWords: this.#tapWords };
      const checked = was ? deviceVerified(was.profile, profile, words, parts) : deviceEvaluated(profile, words, parts);
      this.results = this.#stop
        ? checked.map((r) => ({
            ...r,
            verdict: r.verdict === 'clear' ? 'look' : r.verdict,
            lines: [{ verdict: 'look', says: 'Stopped before the end: what it found so far.' }, ...r.lines],
          }))
        : checked;
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    } finally {
      // each CC swept left at its middle, its value before not known
      const swept = new Set(observations.filter((x) => x.tag.startsWith('cc:')).map((x) => Number(x.tag.split(':')[1])));
      if (channel !== undefined) for (const m of closingCcs({ ...plan, ccs: plan.ccs.filter((c) => swept.has(c)) }, channel)) devices.play(page, m, undefined, 'person', true);
      unlisten();
      for (const l of open) l.listening.close();
      this.running = false;
      this.at = null;
    }
  }

  /** The last run's result in a tier, if its parts reached it. */
  resultIn(tier: CheckTier): CheckResult | null {
    return this.results.find((r) => r.tier === tier) ?? null;
  }

  /** The person's word, every time (decision 101 §3): the sound down, and what the device plays now lost. */
  async #safe(page: DevicePage, plan: DevicePlan): Promise<boolean> {
    const parts = probePartsOf(plan);
    const programs = parts.includes('programs') ? plan.programs : 0;
    const ccs = parts.includes('ccs') ? plan.ccs.length : 0;
    const sweeps = programs > 0 || ccs > 0;
    const plays = planPlays(plan);
    const ok = await dialogs.ask({
      title: `Probe ${page.title}?`,
      body: `${parts.includes('identity') ? `The probe asks ${page.title} who it is${plays ? ', ' : ''}` : 'The probe '}${plays ? `plays ${parts.includes('identity') ? 'it' : page.title}${plan.excite === 'through' ? ' through' : ''} at most ${plays} time${plays === 1 ? '' : 's'}` : ''}${sweeps ? `, switching ${programs} program${programs === 1 ? '' : 's'} and sweeping ${ccs} CC${ccs === 1 ? '' : 's'} from one end to the other` : ''}${plays ? ', and listens on every input' : ''}.`,
      list: [
        ...(plays ? ['Master, monitor and phones down: what it plays and passes is heard.'] : []),
        ...(sweeps
          ? [
              'Anything not saved on it is lost: a program change or a CC overwrites what it plays now, and some devices keep what is changed.',
              'Each CC swept is left at its middle: its value before is not known.',
              'Bank select, data entry, NRPN, RPN and the channel modes are never sent.',
            ]
          : []),
      ],
      confirm: 'Probe',
      danger: sweeps,
    });
    if (!ok) return false;
    // an unknown device's program changes and CCs: experimental, whatever the driver says of them (decision 101 §3); the
    // dialog above is the asking, every run, unless Settings says never
    if (sweeps && verdictFor('person', 'experimental') === 'never') {
      notify(`Not probed: experimental is past what Settings → Acting on devices allows you here.`, 'warn');
      return false;
    }
    return true;
  }

  /** The Universal Device Inquiry, its reply named; nothing when it says nothing in a second. */
  async #ask(page: DevicePage): Promise<DeviceProfile['identity']> {
    const got = await devices.withLink(page, (link) => link.request(INQUIRY, isIdentityReply, 1000));
    const id = got && typeof got !== 'string' ? readIdentity(got) : null;
    return id ? namedIdentity(id) : undefined;
  }

  /** What a step sends first, then the device excited and heard on every tap: before, its sound, when it began. */
  async #excite(page: DevicePage, step: Extract<DeviceStep, { kind: 'excite' }>, open: readonly Opened[], exciter: Exciter, plan: DevicePlan): Promise<DeviceObservation> {
    for (const m of step.first) if (!devices.play(page, m, undefined, 'person', true)) throw new Error(`${page.title} is not plugged in, or may not be sent this.`);
    await wait(LAND_MS);
    const from = open.map((l) => l.listening.now());
    await wait(BEFORE_MS);
    const on = open.map((l) => l.listening.now());
    const ms = DEVICE_PROBE_BOUNDS.exciteMs;
    if (step.channel !== undefined && plan.excite === 'note') {
      const release = hold(plan.key, DEVICE_PROBE_BOUNDS.velocity, { send: (d) => void devices.play(page, d, undefined, 'person', true) }, step.channel);
      await wait(ms);
      release();
    } else if (exciter.kind === 'tone') await tone(exciter.output, ms, DEVICE_PROBE_BOUNDS.toneDb);
    else if (exciter.kind === 'voice') {
      const t = deviceTargets().find((x) => x.id === exciter.id);
      const send = t?.output?.();
      if (!t || !send) throw new Error(`${exciter.label.replace(/^A note on /, '')} is not plugged in.`);
      const release = hold(plan.key, DEVICE_PROBE_BOUNDS.velocity, send, t.channel ?? 1);
      await wait(ms);
      release();
    }
    await wait(RING_MS + LATENCY_MS);
    const heard: DeviceHeard[] = [];
    for (let i = 0; i < open.length; i++) {
      const l = open[i]!;
      const rate = l.listening.rate;
      const span = await l.listening.read(from[i]!, l.listening.now());
      if (!span) throw new Error(`${l.page.title}'s input fell behind: the probe stopped.`);
      const cut = Math.min(on[i]! - from[i]!, span[0]!.length);
      const quiet = silenceOf(cut, rate);
      for (const t of l.tracks) {
        const mono = mixOf(t.channels.map((c) => span[c]).filter((c): c is Float32Array => !!c));
        const before = peakDb(mono.subarray(quiet.from, quiet.to));
        const after = mono.subarray(cut);
        const onset = onsetOf(after, before);
        heard.push({ tap: `${l.page.name}#${t.name}`, before, sound: soundOf(after, rate), ...(onset !== undefined ? { onsetMs: (onset / rate) * 1000 } : {}) });
      }
    }
    return { tag: step.tag, heard };
  }

  /** What a capture keeps: the last run's parts over the profile kept (decision 139), or what this browser kept. */
  #toKeep(page: DevicePage): { readonly profile: DeviceProfile; readonly taps: readonly ProbeTap[] } | undefined {
    if (!(this.profile && this.of === page.name)) return this.unpaged(page);
    const was = this.kept(page);
    const taps = was ? [...was.taps.filter((t) => !this.taps.some((x) => x.id === t.id)), ...this.taps] : this.taps;
    return { profile: profileOfParts(was?.profile, this.profile, this.parts), taps };
  }

  /** What a capture would change from the profile kept beside the device (decision 111), before it is kept; none with nothing to keep. */
  pending(page: DevicePage): Difference[] | undefined {
    void [this.keeps, session.library];
    const from = this.#toKeep(page);
    if (!from) return undefined;
    const was = keptProfile(page.name);
    return profileDifferences(was?.profile, from.profile, { tap: tapWords(from.taps, was?.taps ?? []) });
  }

  /** The last run's profile (or, with none, what this browser kept) kept on a page beside the device's, for a later verify: one change, one Undo. */
  async capture(page: DevicePage): Promise<boolean> {
    const from = this.#toKeep(page);
    if (!from) return false;
    const captured = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const ok = await change('Capturing the profile…', () => ({
      say: `Kept ${page.title}'s profile.`,
      write: [profileFile({ title: page.title, profile: from.profile, taps: from.taps, captured })],
    }));
    if (!ok) return false;
    keepJson(profileKey(page), undefined);
    this.keeps++;
    return true;
  }
}

/** Channels summed into one. */
function mixOf(channels: readonly Float32Array[]): Float32Array {
  const out = new Float32Array(channels[0]?.length ?? 0);
  for (const c of channels) for (let i = 0; i < out.length; i++) out[i]! += c[i]! / channels.length;
  return out;
}

/** The first sample 12 dB over what was there before (and over −60 dBFS), where there is one. */
function onsetOf(x: Float32Array, beforeDb: number): number | undefined {
  const threshold = 10 ** (Math.max(beforeDb + 12, -60) / 20);
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i]!) >= threshold) return i;
  return undefined;
}

export const deviceProbe = new DeviceProbe();
