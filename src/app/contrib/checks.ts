// What can be checked in a setup, declared (decision 109), in its three tiers (decision 139): Device, its devices online
// and each one who it says it is; Wire, its wires, what this computer hears, its routing probed, its chains, its
// clock's path and where each device is heard; Interplay, each device's programs and CCs, its voices, its chains and
// its clock run heard back. Each evaluated, captured and verified as the stores that run them already do (decisions
// 098, 099, 101 and 106). The Checks page draws them and names none.
import {
  chainWords,
  driverOf,
  probedByDefault,
  isHost,
  endTitle,
  devicesCheck,
  PROBE_PARTS,
  wiresCheck,
  profilePageName,
  routingPageName,
  resultOf,
  type CheckLine,
  type CheckMode,
  type CheckResult,
  type CheckTier,
  type DevicePage,
  type SetupClock,
} from '../../core';
import { chains, chainsIn, endKind, titleOf } from '../chains.svelte';
import { checks, scopeKey } from '../checks.svelte';
import ClockDetail from '../checks/ClockDetail.svelte';
import DeviceDetail from '../checks/DeviceDetail.svelte';
import DevicesDetail from '../checks/DevicesDetail.svelte';
import RoutingDetail from '../checks/RoutingDetail.svelte';
import WiresDetail from '../checks/WiresDetail.svelte';
import { clocks } from '../clock.svelte';
import { deviceProbe } from '../device-probe.svelte';
import { devices } from '../devices.svelte';
import { probe } from '../probe.svelte';
import { hrefOf, pageHref, route } from '../route.svelte';
import { session } from '../session.svelte';
import { setups } from '../setups.svelte';
import type { Check, CheckScope, CheckTarget, Provider } from './types';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const setupTarget = (s: CheckScope): CheckTarget => ({
  key: 'setup',
  label: s.page?.title ?? 'What is plugged in',
  ...(s.page ? { href: hrefOf('setups', s.page.name) } : {}),
});
/** A result shown in the tab of its own mode; capture shows what was last run, whatever its mode. */
const inMode = (r: CheckResult | null | undefined, mode: CheckMode) => (r && (mode === 'capture' || r.mode === mode) ? r : null);
const pageOf = (name: string): DevicePage | undefined => devices.pages().find((p) => p.name === name);
/** Where a capture is kept (decision 111): its page beside its owner's, linked; else this browser, which may forget it. */
const whereKept = (k: { readonly where?: 'page' | 'browser' }, name: string) => {
  const p = k.where === 'page' ? session.library?.pages.get(name) : undefined;
  return p ? { where: p.title, href: pageHref(p) } : { where: 'this browser', local: true };
};

// ── the setup's devices online, and its wires (decisions 048, 099 and 139)
const wiresOf = (s: CheckScope) => {
  const graph = setups.graph(s.setup);
  return { graph, checkable: graph.wires.filter((w) => setups.checkable(w, graph)) };
};
async function checkWires(s: CheckScope, again: boolean) {
  const { graph, checkable } = wiresOf(s);
  for (const w of checkable) {
    if (setups.checks[w.key] && !again) continue;
    if (again) setups.forget(w);
    await setups.check(w, graph);
  }
}
const asVerified = (s: CheckScope, mode: CheckMode) => (mode === 'verify' || (mode === 'capture' && s.page) ? 'verify' : 'evaluate');
const wireFacts = (s: CheckScope) => ({
  devices: s.setup.devices,
  wires: setups.graph(s.setup).wires,
  plugged: setups.plugged(),
  checks: setups.checks,
  title: (n: string) => setups.title(n),
});
const devicesOnline: Check = {
  id: 'devices',
  tier: 'device',
  label: 'Devices',
  about: 'Every device of the setup online, on MIDI or as an audio interface.',
  targets: (s) => [setupTarget(s)],
  modes: {
    // read as it stands: nothing to run
    evaluate: {},
    capture: {
      label: 'Save as a setup',
      blocked: (s) => (s.page ? `It is ${s.page.title}'s page: its devices and routes.` : !s.setup.devices.length ? 'Nothing is plugged in.' : undefined),
      run: async (s) => {
        const name = await setups.save(checks.title.trim() || 'Probed', s.setup);
        if (name) route.go('checks', name);
      },
    },
    verify: { blocked: (s) => (!s.page ? 'Save it as a setup first: verify checks a setup against its page.' : undefined) },
  },
  result: (s, _t, mode) => devicesCheck(asVerified(s, mode), wireFacts(s)),
  captured: (s) => (s.page ? { says: plural(s.page.devices.length, 'device'), where: 'its page', href: hrefOf('setups', s.page.name) } : undefined),
  detail: DevicesDetail,
};
const wires: Check = {
  id: 'wires',
  tier: 'wire',
  label: 'Wires',
  about: 'Every wire of the setup checked: a MIDI round trip, a sound played and listened for.',
  targets: (s) => [setupTarget(s)],
  modes: {
    evaluate: {
      label: 'Check wires',
      blocked: (s) => (setups.checking ? 'A wire is being checked.' : !wiresOf(s).checkable.length ? 'No wire here can be checked from the computer.' : undefined),
      run: (s) => checkWires(s, false),
    },
    verify: {
      blocked: (s) => (!s.page ? 'Save it as a setup first: verify checks a setup against its page.' : setups.checking ? 'A wire is being checked.' : undefined),
      run: (s) => checkWires(s, true),
    },
  },
  result: (s, _t, mode) => wiresCheck(asVerified(s, mode), wireFacts(s)),
  running: () => !!setups.checking,
  captured: (s) => (s.page ? { says: plural(s.page.routes.length, 'route'), where: 'its page', href: hrefOf('setups', s.page.name) } : undefined),
  detail: WiresDetail,
};

// ── what this computer hears (decision 101 §1)
const hearing: Check = {
  id: 'hearing',
  tier: 'wire',
  order: 60,
  label: 'What this computer hears',
  about: "Whether each input is the interface it is taken for, and not a microphone or the system's default: its channels, its silence, and a device heard on one channel alone.",
  targets: () => [{ key: 'inputs', label: 'Its inputs' }],
  modes: {
    evaluate: {
      label: 'Listen',
      blocked: () =>
        probe.running || probe.listening ? 'The probe is listening.' : !probe.inputs().length ? 'No input is plugged in or allowed: allow one in Record.' : undefined,
      run: () => probe.listen(),
    },
  },
  result: () => probe.hearing,
  running: () => probe.listening,
};

// ── routing: the probe through the mixer (decision 099)
const routingBlocked = (s: CheckScope, mode: 'evaluate' | 'verify') =>
  probe.running
    ? 'The probe is running.'
    : !probe.sources().length
      ? 'No device with voices is plugged in on MIDI: nothing to play.'
      : !probe.inputs().length
        ? 'No input is plugged in or allowed: allow one in Record.'
        : mode === 'verify' && !probe.kept(s.page)
          ? 'Nothing captured to verify against: evaluate and capture first.'
          : undefined;
const runProbe = async (s: CheckScope, mode: 'evaluate' | 'verify') => {
  const mixer = checks.useMixer && !!probe.mixer();
  await probe.run({ mode, useMixer: mixer, ...(s.page ? { setup: s.page } : {}), ...(checks.scene !== '' ? { scene: Number(checks.scene) } : {}) });
  // the routes it found, added as it ends where the person asked for that (decision 109)
  if (mode === 'evaluate' && checks.addFound && s.page && probe.of === scopeKey(s) && probe.proposals.length) await checks.add(s, probe.proposals);
};
const routing: Check = {
  id: 'routing',
  tier: 'wire',
  label: 'Audio routes',
  about: 'Each device played and heard on the channels it reaches; with a mixer a driver declares, each send raised to find where it returns, loops and pre or post.',
  targets: (s) => [setupTarget(s)],
  modes: {
    evaluate: { label: 'Probe', blocked: (s) => routingBlocked(s, 'evaluate'), run: (s) => runProbe(s, 'evaluate') },
    capture: {
      label: (s) => (probe.of !== scopeKey(s) && probe.unpaged(s.page) ? 'Keep as a page' : 'Capture'),
      blocked: (s) =>
        probe.running
          ? 'The probe is running.'
          : !probe.pending(s.page)
            ? 'Probe it first: capture keeps what the last probe found.'
            : !probe.pending(s.page)!.length
              ? 'What is kept says the same.'
              : undefined,
      run: async (s) => {
        const name = await probe.capture(s.page, checks.title.trim() || undefined);
        if (name && !s.page) route.go('checks', name);
      },
    },
    verify: { blocked: (s) => routingBlocked(s, 'verify'), run: (s) => runProbe(s, 'verify') },
  },
  result: (s, _t, mode) => (probe.of === scopeKey(s) ? inMode(probe.result, mode) : null),
  running: () => probe.running,
  progress: () => probe.at,
  error: (s) => (probe.of === scopeKey(s) || !probe.of ? probe.error || undefined : undefined),
  stop: () => probe.stop(),
  estimateMs: () => probe.estimateMs(checks.useMixer && !!probe.mixer()),
  captured: (s) => {
    const k = probe.kept(s.page);
    if (!k) return undefined;
    const heard = Object.values(k.map.heard).filter((t) => t.length).length;
    return { at: k.at, says: `${plural(heard, 'device')} heard, ${plural(k.map.sends.length, 'send')} mapped`, ...whereKept(k, routingPageName(s.page?.name ?? '')) };
  },
  pending: (s) => (probe.running ? undefined : probe.pending(s.page, checks.title.trim() || undefined)),
  forget: (s) => probe.forget(s.page),
  detail: RoutingDetail,
};

// ── chains: the patch's crossings into pages of cells (decision 133)
const chainsCheck: Check = {
  id: 'chains',
  tier: 'wire',
  label: 'Chains into cells',
  about: 'Each crossing of the patch into a page of cells followed to its instrument: its pages in the library, its head plugged in.',
  targets: (s) => [setupTarget(s)],
  modes: { evaluate: {} },
  result: (s) => {
    const { chains: found, problems } = chainsIn(s.setup.patch ?? []);
    if (!found.length && !problems.length) return null;
    const lines: CheckLine[] = [
      ...found.map((c): CheckLine => {
        const head = isHost(c.from) ? undefined : pageOf(c.from);
        const words = chainWords(c, titleOf);
        return !isHost(c.from) && !(head && devices.online(head))
          ? { verdict: 'look', says: `${words}: ${titleOf(c.from)} isn’t plugged in.` }
          : { verdict: 'clear', says: `${words}.` };
      }),
      ...problems.map((p): CheckLine => ({ verdict: 'warn', says: p })),
    ];
    return resultOf('wire', 'evaluate', lines);
  },
};

// ── the clock (decisions 080, 095 and 106)
const clockWords = (c: SetupClock) =>
  `${endTitle(c.leader, (n) => setups.title(n))} leads${c.followers.length ? `, ${c.followers.map((f) => setups.title(f)).join(', ')} following` : ''}${c.tempo !== undefined ? ` at ${c.tempo} BPM` : ''}`;
/** The followers whose clock can be heard back: plugged in both ways, their driver passing on the clock they follow. */
const hearable = (s: CheckScope) =>
  (s.setup.clock?.followers ?? []).flatMap((n) => {
    const p = pageOf(n);
    const f = p && devices.foundFor(p);
    return p && f?.input && f.output && clocks.passesBack(p) ? [p] : [];
  });
const same = (a: SetupClock | undefined, b: SetupClock | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const clockPath: Check = {
  id: 'clock',
  tier: 'wire',
  label: 'The clock’s path',
  about: "Who leads and who follows, where the clock goes from its leader over the setup's wires, and what stands in its way.",
  targets: (s) => [setupTarget(s)],
  modes: {
    // read as it stands: nothing to run
    evaluate: {},
    capture: {
      label: "Keep the app's clock",
      blocked: (s) =>
        !s.page
          ? 'Save it as a setup first.'
          : !clocks.chosen
            ? 'Nobody leads the app: choose who does on the graph or in the MIDI tab.'
            : same(s.page.clock, clocks.chosen)
              ? `${s.page.title} keeps it already.`
              : undefined,
      run: (s) => s.page && setups.setClock(s.page, clocks.chosen),
    },
    // read against its page: nothing to run
    verify: { blocked: (s) => (!s.page ? 'Save it as a setup first: verify checks a setup against its page.' : undefined) },
  },
  result: (s, _t, mode) => {
    const c = s.setup.clock;
    const as = mode === 'verify' ? 'verify' : 'evaluate';
    if (!c) return resultOf('wire', as, [{ verdict: 'look', says: 'Nobody leads: the devices run on their own clocks, and the app sends none.' }]);
    const paths = setups.clock(s.setup, setups.graph(s.setup));
    const lines: CheckLine[] = [
      { verdict: 'clear', says: `${clockWords(c)}.` },
      ...c.followers
        .filter((f) => !paths.follows.some((x) => x.node === f))
        .map((f): CheckLine => ({ verdict: 'warn', says: `${setups.title(f)} follows, and no wire carries the clock to it.` })),
      ...paths.problems.map((p): CheckLine => ({ verdict: 'look', says: `${p}.` })),
    ];
    if (s.page && !same(s.page.clock, clocks.chosen)) lines.push({ verdict: 'look', says: `The app runs on another clock than ${s.page.title}'s.` });
    return resultOf('wire', as, lines);
  },
  captured: (s) => (s.page?.clock ? { says: clockWords(s.page.clock), where: 'its page', href: hrefOf('setups', s.page.name) } : undefined),
  pending: (s) =>
    s.page && clocks.chosen && !same(s.page.clock, clocks.chosen)
      ? [{ key: 'clock', label: 'The clock', from: s.page.clock ? clockWords(s.page.clock) : '—', to: clockWords(clocks.chosen) }]
      : undefined,
  detail: ClockDetail,
};
const clockRun: Check = {
  id: 'clock-run',
  tier: 'interplay',
  label: 'The clock run',
  about: 'Each follower that passes the clock on sent Start, 96 clocks and Stop, and heard back.',
  targets: (s) => [setupTarget(s)],
  modes: {
    verify: {
      label: 'Hear it back',
      blocked: (s) =>
        !s.setup.clock
          ? 'Nobody leads this setup.'
          : clocks.hearing || clocks.runs()
            ? 'A clock is being sent: stop it first.'
            : !hearable(s).length
              ? 'No follower plugged in both ways passes the clock back.'
              : undefined,
      run: async (s) => {
        for (const p of hearable(s)) await clocks.hearBack(p);
      },
    },
  },
  result: (s, _t, mode) => {
    if (mode !== 'verify') return null;
    const heard = hearable(s).flatMap((p) => {
      const b = clocks.backs[p.name];
      return b ? [{ verdict: b.ok ? 'clear' : 'warn', says: `${p.title}: ${b.words}` } satisfies CheckLine] : [];
    });
    return heard.length ? resultOf('interplay', 'verify', heard) : null;
  },
  running: () => !!clocks.hearing,
};

// ── each device's profile (decision 101)
// a device its own driver knows is probed on demand (decision 158): a row here once a profile of it is kept, never in
// Evaluate all; one nothing documents is probed by default
const deviceTargets = (s: CheckScope): CheckTarget[] =>
  s.setup.devices.flatMap((n) => {
    const p = pageOf(n);
    if (!p) return [];
    const byDefault = probedByDefault(driverOf(p.driver));
    const kept = !!deviceProbe.kept(p);
    if (!(byDefault ? devices.foundFor(p)?.output || kept : kept)) return [];
    return [{ key: n, label: p.title, href: hrefOf('probe', n), ...(byDefault ? {} : { onDemand: true }) }];
  });
/** Each device's profile, a check in each tier its probe's parts reach (decision 139), verified by those parts alone. */
const PROFILE_CHECKS: readonly { readonly tier: CheckTier; readonly label: string; readonly about: string }[] = [
  { tier: 'device', label: 'Who each device is', about: 'Each device asked who it is, its roles found; kept on its profile and verified by asking again.' },
  { tier: 'wire', label: 'Where each device is heard', about: 'Each device played on its channels, or played through, and heard on the inputs it reaches.' },
  { tier: 'interplay', label: 'What each device reacts to', about: 'Each device’s programs switched and CCs swept, how late it sounds and what passes through it.' },
];
const profileCheck = (c: (typeof PROFILE_CHECKS)[number]): Check => {
  const parts = PROBE_PARTS.filter((x) => x.tier === c.tier).map((x) => x.id);
  return {
    id: `device-${c.tier}`,
    tier: c.tier,
    label: c.label,
    about: c.about,
    targets: deviceTargets,
    modes: {
      evaluate: {
        label: 'Probe…',
        blocked: (_s, t) => (deviceProbe.running ? 'A device is being probed.' : !devices.foundFor(pageOf(t.key)!)?.output ? 'It is not plugged in on MIDI.' : undefined),
        run: (_s, t) => route.go('probe', t.key),
      },
      capture: {
        label: (_s, t) => (deviceProbe.of !== t.key && deviceProbe.unpaged(pageOf(t.key)!) ? 'Keep as a page' : 'Capture'),
        blocked: (_s, t) =>
          deviceProbe.running
            ? 'A device is being probed.'
            : !deviceProbe.pending(pageOf(t.key)!)
              ? 'Probe it first: capture keeps its last probe.'
              : !deviceProbe.pending(pageOf(t.key)!)!.length
                ? 'What is kept says the same.'
                : undefined,
        run: (_s, t) => deviceProbe.capture(pageOf(t.key)!),
      },
      verify: {
        blocked: (_s, t) => {
          const p = pageOf(t.key)!;
          return deviceProbe.running
            ? 'A device is being probed.'
            : !deviceProbe.kept(p)
              ? 'Nothing captured to verify against.'
              : !devices.foundFor(p)?.output
                ? 'It is not plugged in on MIDI.'
                : undefined;
        },
        run: (_s, t) => {
          const p = pageOf(t.key)!;
          const was = deviceProbe.kept(p)!.profile;
          const through = was.as === 'effect' || was.as === 'mixer';
          const exciter = through ? (deviceProbe.exciters(p)[0] ?? { kind: 'tone' as const, output: '', label: '' }) : { kind: 'self' as const };
          return deviceProbe.run(p, { mode: 'verify', plan: { parts, as: was.as, channels: [], programs: 0, ccs: [], excite: through ? 'through' : 'note', key: 60 }, exciter });
        },
      },
    },
    result: (_s, t, mode) => (deviceProbe.of === t.key ? inMode(deviceProbe.resultIn(c.tier), mode) : null),
    running: (_s, t) => deviceProbe.running && deviceProbe.of === t.key,
    progress: (_s, t) => (deviceProbe.of === t.key ? deviceProbe.at : null),
    error: (_s, t) => (deviceProbe.of === t.key ? deviceProbe.error || undefined : undefined),
    stop: () => deviceProbe.stop(),
    captured: (_s, t) => {
      const k = deviceProbe.kept(pageOf(t.key)!);
      if (!k) return undefined;
      const p = k.profile;
      const said = p.identity?.filter((f) => f.label === 'Maker' || f.label === 'Product').map((f) => f.value);
      const bits =
        c.tier === 'device'
          ? [said?.length ? said.join(', ') : 'said nothing', ...p.roles]
          : c.tier === 'wire'
            ? [p.channels.length ? `channel ${p.channels.join(', ')}` : undefined, p.heardOn.length ? `heard on ${plural(p.heardOn.length, 'input track')}` : 'heard nowhere']
            : [p.programs?.changed.length ? plural(p.programs.changed.length, 'program') : undefined, p.ccs?.effective.length ? plural(p.ccs.effective.length, 'CC') : undefined];
      const says = bits.filter(Boolean).join(', ');
      return { at: k.at, says: says || 'nothing yet', ...whereKept(k, profilePageName(t.key)) };
    },
    pending: (_s, t) => (deviceProbe.running ? undefined : deviceProbe.pending(pageOf(t.key)!)),
    forget: (_s, t) => deviceProbe.forget(pageOf(t.key)!),
    detail: DeviceDetail,
  };
};

// ── sound through a chain: a note played into its head (decision 133)
// (into an instrument of cells; a chain into a device plays as a crossing does, decision 183)
const chainTargets = (s: CheckScope): CheckTarget[] =>
  chainsIn(s.setup.patch ?? [])
    .chains.filter((c) => endKind(c.to) === 'instrument')
    .map((c) => ({ key: chainWords(c, titleOf), label: chainWords(c, titleOf) }));
const chainOf = (s: CheckScope, t: CheckTarget) => chainsIn(s.setup.patch ?? []).chains.find((c) => chainWords(c, titleOf) === t.key);
const chainSound: Check = {
  id: 'chain-sound',
  tier: 'interplay',
  label: 'Through a chain',
  about: 'Middle C played into a chain’s head as its device would play it, through its processor into its instrument on cells’ live player, and how long it took to be heard.',
  targets: chainTargets,
  modes: {
    evaluate: {
      label: 'Play a note',
      blocked: () => (chains.testing ? 'A note is being played into a chain.' : undefined),
      run: async (s, t) => {
        const c = chainOf(s, t);
        if (c) await chains.test(c);
      },
    },
  },
  result: (_s, t) => {
    const r = chains.tested[t.key];
    return r ? resultOf('interplay', 'evaluate', [{ verdict: r.ok ? 'clear' : 'warn', says: r.says }]) : null;
  },
  running: (_s, t) => chains.testing === t.key,
};

// ── sound: the soundcheck (decision 097); its capture and verify, a voice's fingerprints, still to come (#145)
const sound: Check = {
  id: 'sound',
  tier: 'interplay',
  label: 'Voices',
  about: 'Each voice played note by note where the setup hears it: its level, tuning, silence and hum. Kept as recordings; fingerprints to verify against come with #145.',
  targets: () => [{ key: 'voices', label: 'Each voice' }],
  modes: {
    evaluate: { label: 'Soundcheck…', run: (s) => route.go('soundcheck', s.page?.name ?? null) },
  },
  result: () => null,
};

export const checksProvider: Provider = {
  id: 'checks',
  checks: [devicesOnline, wires, hearing, routing, chainsCheck, clockPath, ...PROFILE_CHECKS.map(profileCheck), clockRun, sound, chainSound],
};
