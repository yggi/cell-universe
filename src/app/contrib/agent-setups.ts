// What an agent may do with setups through the bridge (decision 064): read one, as its graph of devices, jacks and wires
// with each wire's state; find the ways a signal can go from one device to another, what blocks them, and cables to add
// where none works; check its wires as the Setups view does; listen to what a device sends while the person plays it;
// and add a cable it proposes to a saved setup, a change the person can undo. Nothing is sent to a device but what a
// check already sends (decision 048): a driver's probe, its documented note.
import {
  COMPUTER,
  cablesOf,
  isHost,
  hostWords,
  LISTEN_MS,
  MAX_LISTEN_MS,
  SIGNALS,
  driverFor,
  heardFrom,
  heardSays,
  learnedControls,
  namerOf,
  midiPartsOf,
  said,
  signalPaths,
  stateOf,
  loadWords,
  crossingOf,
  routeChannelsOf,
  type YamlValue,
  type PatchRoute,
  type Route,
  type SetupPage,
  type Signal,
  type Wire,
} from '../../core';
import { devices } from '../devices.svelte';
import { channelsSet } from '../drivers/channels';
import { channelOf, partOn } from '../names.svelte';
import { notify } from '../notify.svelte';
import { deviceNamed, infoOf } from '../sequence.svelte';
import { session } from '../session.svelte';
import { patchbay, patchEnds } from '../patch.svelte';
import { parametersOf, states } from '../states.svelte';
import { setups, type Edit, type Graph, type SetupShape } from '../setups.svelte';
import { agentChange, open } from './agent-changes';
import type { AgentTool } from './types';

/** The most wires one setup_check checks, so a call stays within a minute or so. */
export const MAX_CHECKS = 12;

const savedSetups = (): SetupPage[] => (session.library ? [...session.library.pages.values()].filter((p): p is SetupPage => p.kind === 'setup') : []);

/** A setup by its page's name or title, or the current one of what is plugged in now. */
function setupOf(name: unknown): { readonly title: string; readonly shape: SetupShape; readonly page?: SetupPage } {
  if (name === undefined || name === '' || name === 'current') return { title: 'the current setup', shape: setups.current() };
  const n = String(name).replace(/\.md$/, '').toLowerCase();
  const page = savedSetups().find((p) => p.name.toLowerCase() === n || p.title.toLowerCase() === n);
  if (!page)
    throw new Error(
      `No setup ${String(name)}; saved: ${
        savedSetups()
          .map((p) => p.name)
          .join(', ') || 'none'
      } (or leave it out for the current one).`,
    );
  return { title: page.title, shape: page, page };
}

/** A node of a graph by its id (a device's page), its title, or "computer". */
function nodeOf(graph: Graph, name: unknown): string {
  const n = String(name ?? '')
    .replace(/\.md$/, '')
    .trim()
    .toLowerCase();
  if (isHost(n) || n === 'the computer' || n === hostWords(true)) return COMPUTER;
  const hit = graph.nodes.find((x) => x.id.toLowerCase() === n || x.title.toLowerCase() === n || x.id.split('/').pop()!.toLowerCase() === n);
  if (hit) return hit.id;
  const page = deviceNamed(n);
  if (page) return page.name;
  throw new Error(`No device ${String(name)} in the setup; its devices: ${graph.nodes.map((x) => x.title).join(', ')}.`);
}

const signalOf = (v: unknown): Signal => {
  const s = String(v ?? '').toLowerCase();
  if (s === 'sync') return 'clock';
  if (!(SIGNALS as readonly string[]).includes(s)) throw new Error(`A signal is one of ${SIGNALS.join(', ')}, not ${String(v)}.`);
  return s as Signal;
};

const stateHere = (w: Wire) => stateOf(w, setups.plugged(), setups.checks[w.key]);

const setupArg = { type: 'string', description: 'A saved setup’s page or title; the current one, of what is plugged in now, if not said' } as const;

const setupRead: AgentTool = {
  name: 'setup_read',
  title: 'Read a setup',
  description:
    'A setup as a graph: each device (and the computer) with its driver, whether it is plugged in, its MIDI parts and their channels, its jacks as its driver declares them (connector, the streams each carries in its mode, its modes) and what it passes from a jack in to a jack out, where the driver says; each wire (a USB cable’s, or a cable the person declared) with its state: absent (an end not plugged in), unverified, verified or failed, and the last check’s words. Also the saved setups.',
  input: { type: 'object', properties: { setup: setupArg }, additionalProperties: false },
  readOnly: true,
  run: (args) => {
    open();
    const s = setupOf(args.setup);
    const graph = setups.graph(s.shape);
    const plugged = setups.plugged();
    const nodes = graph.nodes.map((n) => {
      const driver = n.device ? driverFor(n.device) : undefined;
      const channels = n.device && driver ? channelsSet(n.device) : {};
      const through = [...(driver?.through ?? []), ...n.jacks.flatMap((j) => j.modes.find((m) => m.id === (n.modes[j.id] ?? j.modes[0]!.id))?.through ?? [])];
      return {
        id: n.id,
        title: n.title,
        ...(n.device ? { driver: n.device.driver, online: devices.online(n.device) } : {}),
        ...(driver ? { parts: midiPartsOf(driver).map((p) => ({ id: p.id, label: p.label, channel: channels[p.id] ?? p.channel })) } : {}),
        ...(n.device && learnedControls(n.device.meta).length ? { learned: learnedControls(n.device.meta).length } : {}),
        jacks: n.jacks.map((j) => ({
          id: j.id,
          label: j.label,
          connector: j.connector,
          ...(j.usb ? { usb: true } : {}),
          streams: n.anchors.filter((a) => a.jack.id === j.id).map((a) => a.key),
          ...(j.modes.length > 1 ? { modes: j.modes.map((m) => m.id), mode: n.modes[j.id] ?? j.modes[0]!.id } : {}),
        })),
        through: driver?.through === undefined && !through.length ? 'not declared' : through.map((t) => ({ from: t.from, to: t.to, seen: t.seen })),
      };
    });
    const cables = cablesOf(
      graph.wires.flatMap((w) => (w.route ? [w.route] : [])),
      setups.jacksOf,
    );
    const splitter = (w: Wire) => cables.find((c) => c.routes.length > 1 && c.routes.includes(w.route!));
    const wires = graph.wires.map((w) => {
      const check = setups.checks[w.key];
      return {
        key: w.key,
        from: w.from,
        to: w.to,
        signal: w.signal,
        via: w.via,
        ...(w.out ? { out: w.out } : {}),
        ...(w.in ? { in: w.in } : {}),
        state: stateOf(w, plugged, check),
        ...(check ? { checked: check.detail } : {}),
        ...(setups.findings[w.key] ? { finding: setups.findings[w.key] } : {}),
        ...(w.channels?.words ? { channels: w.channels.words } : {}),
        ...(w.channels?.problem ? { channelsProblem: w.channels.problem } : {}),
        ...(splitter(w) ? { splitter: `one cable with ${splitter(w)!.plugs} plugs` } : {}),
        ...(w.route?.note ? { note: w.route.note } : {}),
      };
    });
    const count = (st: string) => wires.filter((w) => w.state === st).length;
    return said(
      `${s.title}: ${nodes.length - 1} devices, ${wires.length} wires (${count('verified')} verified, ${count('failed')} failed, ${count('unverified')} unverified, ${count('absent')} absent).`,
      {
        setup: s.page?.name ?? 'current',
        nodes,
        wires,
        ...(s.page?.loads?.length ? { loads: setups.plans(s.page).map((p) => ({ ...p.load, plan: loadWords(p, setups.title(p.device)) })) } : {}),
        saved: savedSetups().map((p) => ({ name: p.name, title: p.title })),
      },
    );
  },
};

const setupPaths: AgentTool = {
  name: 'setup_paths',
  title: 'Find how a signal gets from one device to another',
  description: [
    'The ways a signal (audio, midi, clock) can go from one device to another in a setup, `via` a device it must pass where asked (an impact on the way): each path of the routes declared, each wire’s state and the first that blocks it; where none is clear, up to three proposals of cables to add between free jacks the drivers declare (connectors named, so an adapter can be said), fewest first; what stands in the way, in words (a device with no such jack); and a way through the computer that isn’t live.',
    'A device on a path passes the signal by what its driver declares, quoting where it was read (`passes[].seen`); one whose driver declares nothing is taken to, and has no `seen`: say so. Whether a device’s impact acts on what passes is not declared: read its guide.',
    'For "why doesn’t X sound when I play Y": the MIDI paths Y → X, then X’s audio to where it is heard; midi_listen shows what Y sends, device_controls the channels X’s parts take.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      from: { type: 'string', description: 'A device (page or title), or "computer"' },
      to: { type: 'string', description: 'A device (page or title), or "computer"' },
      signal: { type: 'string', enum: ['audio', 'midi', 'clock'] },
      via: { type: 'string', description: 'A device the signal must pass on its way' },
      setup: setupArg,
    },
    required: ['from', 'to', 'signal'],
    additionalProperties: false,
  },
  readOnly: true,
  run: (args) => {
    open();
    const s = setupOf(args.setup);
    let shape = s.shape;
    // a device named that isn't in the setup yet is taken in, so a cable to it can be proposed
    const extra = [args.from, args.to, args.via].filter((x) => x !== undefined).map((x) => deviceNamed(String(x))?.name);
    const missing = extra.filter((n): n is string => !!n && !shape.devices.includes(n));
    if (missing.length) shape = { ...shape, devices: [...shape.devices, ...missing] };
    const graph = setups.graph(shape);
    const from = nodeOf(graph, args.from);
    const to = nodeOf(graph, args.to);
    const via = args.via !== undefined ? nodeOf(graph, args.via) : undefined;
    const signal = signalOf(args.signal);
    const p = signalPaths(graph, stateHere, { from, to, signal, ...(via ? { via } : {}) });
    const title = (id: string) => graph.nodes.find((n) => n.id === id)?.title ?? id;
    const clear = p.paths.filter((x) => x.blocked === undefined);
    const head = p.problems.length
      ? p.problems.join('; ')
      : clear.length
        ? `${clear.length} clear path${clear.length === 1 ? '' : 's'} declared, ${clear[0]!.steps.every((x) => x.state === 'verified') ? 'verified' : 'not all verified'}`
        : p.paths.length
          ? `${p.paths.length} path${p.paths.length === 1 ? '' : 's'} declared, each blocked: ${p.paths.map((x) => x.steps[x.blocked!]!.says + ' is ' + x.steps[x.blocked!]!.state).join('; ')}`
          : 'no path declared';
    return said(
      `${title(from)} to ${title(to)}, ${signal}${via ? ` through ${title(via)}` : ''}: ${head}${p.proposals.length ? `; ${p.proposals.length} proposal${p.proposals.length === 1 ? '' : 's'}` : ''}.`,
      {
        setup: s.page?.name ?? 'current',
        ...(missing.length ? { added: missing } : {}),
        ...p,
      },
    );
  },
};

const setupCheck: AgentTool = {
  name: 'setup_check',
  title: 'Check a setup’s wires',
  description: `Checks wires as the Setups view does: a MIDI wire over USB by its driver’s probe (a question the device answers), an audio wire by a documented note or a tone played and listened for where it enters the computer, a failure narrowed to the wire where it stops, in words. It sends only what those checks send. The wires by key (setup_read gives them), or every one that can be checked; at most ${MAX_CHECKS} a call.`,
  input: {
    type: 'object',
    properties: { setup: setupArg, wires: { type: 'array', items: { type: 'string' }, description: 'Wire keys; every checkable wire if not said' } },
    additionalProperties: false,
  },
  run: async (args, working) => {
    open();
    const s = setupOf(args.setup);
    const graph = setups.graph(s.shape);
    const keys = Array.isArray(args.wires) ? args.wires.map(String) : undefined;
    const unknown = keys?.filter((k) => !graph.wires.some((w) => w.key === k)) ?? [];
    if (unknown.length) throw new Error(`No wire ${unknown.join(', ')} in ${s.title}: setup_read gives their keys.`);
    const chosen = (keys ? graph.wires.filter((w) => keys.includes(w.key)) : graph.wires.filter((w) => stateHere(w) !== 'absent' && setups.checkable(w, graph))).slice(
      0,
      MAX_CHECKS,
    );
    const results: { key: string; state: string; detail?: string; finding?: string; problem?: string }[] = [];
    for (const w of chosen) {
      working(`Checking ${setups.title(w.from)} to ${setups.title(w.to)} (${w.signal})…`);
      let problem: string | undefined;
      if (stateHere(w) === 'absent') problem = 'an end isn’t plugged in';
      else if (!setups.checkable(w, graph)) problem = 'nothing here can check it: the person can, by ear, and mark it in the Setups view';
      else
        try {
          await setups.run(w, graph, 'agent');
        } catch (e) {
          problem = e instanceof Error ? e.message : String(e);
        }
      const check = setups.checks[w.key];
      results.push({
        key: w.key,
        state: stateHere(w),
        ...(check ? { detail: check.detail } : {}),
        ...(setups.findings[w.key] ? { finding: setups.findings[w.key] } : {}),
        ...(problem ? { problem } : {}),
      });
    }
    const n = (st: string) => results.filter((r) => r.state === st).length;
    return said(
      `Checked ${results.length} wire${results.length === 1 ? '' : 's'} of ${s.title}: ${n('verified')} verified, ${n('failed')} failed${results.some((r) => r.problem) ? `, ${results.filter((r) => r.problem).length} not checked` : ''}.`,
      {
        results,
      },
    );
  },
};

const midiListen: AgentTool = {
  name: 'midi_listen',
  title: 'Listen to what a device sends',
  description: `Listens to a device’s MIDI for a while (${LISTEN_MS / 1000} s if not said, at most ${MAX_LISTEN_MS / 1000} s) while the person plays it, asked in the app with your words: what it sent, by channel (notes and their range, controllers named where its driver or the person names them, programs, the bend), its clock and transport. Sends nothing. What answers "it doesn’t sound": notes on a channel no part of the other device takes, or nothing at all.`,
  input: {
    type: 'object',
    properties: {
      device: { type: 'string', description: 'The device’s page or title' },
      length: { type: 'integer', minimum: 500, maximum: MAX_LISTEN_MS, description: 'How long, in ms' },
      ask: { type: 'string', description: 'What to ask the person to play, e.g. "Play a few keys on the Keystep"' },
    },
    required: ['device'],
    additionalProperties: false,
  },
  readOnly: true,
  run: async (args, working) => {
    open();
    const page = deviceNamed(String(args.device));
    if (!page) throw new Error(`No device ${String(args.device)}: the devices tool lists them.`);
    if (!devices.foundFor(page)?.input) throw new Error(`${page.title} isn’t plugged in over MIDI, or MIDI isn’t allowed in this tab yet.`);
    const length = Math.min(MAX_LISTEN_MS, Math.max(500, Number(args.length ?? LISTEN_MS)));
    const heard: { data: number[]; at: number }[] = [];
    // named in the state the device is in as it begins, each message after those before it
    const says = namerOf(states.of(page), parametersOf(page), channelsSet(page));
    const t0 = performance.now();
    const stop = devices.listen(page, (data) => {
      if (heard.length < 20_000) heard.push({ data: [...data], at: performance.now() - t0 });
    });
    notify(`${typeof args.ask === 'string' && args.ask.trim() ? args.ask.trim() : `Play ${page.title}`}: the agent listens for ${Math.round(length / 1000)} s.`, 'info');
    working(`Listening to ${page.title} for ${Math.round(length / 1000)} s…`);
    try {
      await new Promise((r) => setTimeout(r, length));
    } finally {
      stop();
    }
    const info = infoOf(page.name);
    const h = heardFrom(heard, typeof info === 'string' ? learnedControls(page.meta) : info.controls, { part: (n) => partOn(page.name, n), says });
    return said(heardSays(page.title, h), { ...h, ...(typeof info !== 'string' && info.parts?.length ? { parts: info.parts } : {}) });
  },
};

const setupAddCable: AgentTool = {
  name: 'setup_add_cable',
  title: 'Add a cable to a saved setup',
  description:
    'Adds a cable to a saved setup’s page, as setup_paths proposes it: from a device’s jack out to another’s jack in, a signal, a note in words; a change the person can undo. It declares a cable the person plugs in, it doesn’t plug one: say what to plug, then setup_check it. A second cable from one output, or into one input, is written as one cable with a splitter.',
  input: {
    type: 'object',
    properties: {
      setup: { type: 'string', description: 'A saved setup’s page or title' },
      from: { type: 'string', description: 'A device (page or title), or "computer"' },
      to: { type: 'string', description: 'A device (page or title), or "computer"' },
      signal: { type: 'string', enum: ['audio', 'midi', 'clock'] },
      out: { type: 'string', description: 'The jack it leaves on `from`, by its id or label; the first that carries the signal if not said' },
      in: { type: 'string', description: 'The jack it enters on `to`' },
      channels: {
        type: 'object',
        description:
          'Audio only: which channels it takes, each from 1, where not all (a stereo input split into two mono inputs: in [1] or [2]). Several out into one in are summed; one out into several in is the same signal on each.',
        properties: { out: { type: 'array', items: { type: 'integer', minimum: 1 } }, in: { type: 'array', items: { type: 'integer', minimum: 1 } } },
        additionalProperties: false,
      },
      note: { type: 'string', description: 'What it is for, in words' },
    },
    required: ['setup', 'from', 'to', 'signal'],
    additionalProperties: false,
  },
  run: async (args) => {
    open();
    if (args.setup === undefined || args.setup === 'current')
      throw new Error('Cables are kept on a saved setup: save the current one in the Setups view, or name one setup_read lists.');
    const s = setupOf(args.setup);
    const page = s.page!;
    const graph = setups.graph({
      ...page,
      devices: [
        ...page.devices,
        ...devices
          .pages()
          .map((p) => p.name)
          .filter((n) => !page.devices.includes(n)),
      ],
    });
    const signal = signalOf(args.signal);
    const from = nodeOf(graph, args.from);
    const to = nodeOf(graph, args.to);
    if (from === to) throw new Error('A cable goes from one device to another.');
    // an end by its jack's words: a device's, or one of the computer's own interfaces' (by its page, or the computer's port), written as that interface (cell-universe#80)
    const computer = graph.nodes.find((n) => isHost(n.id))!;
    const endFor = (id: string, words: unknown, direction: 'in' | 'out'): { node: string; jack?: string } => {
      const own = !graph.nodes.some((n) => n.id === id) && Object.values(computer.ports ?? {}).some((p) => p.device === id);
      if (words === undefined) return { node: id };
      const at = own ? computer : graph.nodes.find((n) => n.id === id);
      const w = String(words).toLowerCase();
      const a = at?.anchors.find(
        (x) =>
          x.stream.signal === signal &&
          x.stream.direction === direction &&
          (!own || computer.ports?.[x.jack.id]?.device === id) &&
          (x.jack.id.toLowerCase() === w ||
            x.jack.label.toLowerCase() === w ||
            x.key.toLowerCase() === w ||
            x.label.toLowerCase() === w ||
            computer.ports?.[x.jack.id]?.label.toLowerCase() === w ||
            computer.ports?.[x.jack.id]?.jack.toLowerCase() === w),
      );
      if (!a) throw new Error(`${setups.title(id)} has no ${signal} ${direction === 'out' ? 'output' : 'input'} ${String(words)}.`);
      const port = at === computer ? computer.ports?.[a.jack.id] : undefined;
      return port ? { node: port.device, jack: port.jack } : { node: id, jack: a.jack.id };
    };
    const channels = signal === 'audio' ? routeChannelsOf(args.channels as YamlValue | undefined) : undefined;
    if (args.channels !== undefined && !channels) throw new Error('`channels` is `out` and `in`, each a list of channels from 1.');
    const a = endFor(from, args.out, 'out');
    const b = endFor(to, args.in, 'in');
    if (a.node === b.node) throw new Error('A cable goes from one device to another.');
    const route: Route = {
      from: a.node,
      to: b.node,
      signal,
      ...(a.jack ? { out: a.jack } : {}),
      ...(b.jack ? { in: b.jack } : {}),
      ...(channels ? { channels } : {}),
      ...(typeof args.note === 'string' && args.note.trim() ? { note: args.note.trim() } : {}),
    };
    if (
      page.routes.some(
        (r) =>
          r.from === route.from &&
          r.to === route.to &&
          r.signal === route.signal &&
          (r.out ?? '') === (route.out ?? '') &&
          (r.in ?? '') === (route.in ?? '') &&
          JSON.stringify(r.channels ?? null) === JSON.stringify(route.channels ?? null),
      )
    )
      return said(`${page.title} has that cable already.`, {});
    return edited(page, setups.routeAdded(page, route), 'The agent is adding a cable…', { route });
  },
};

/** A setup's page changed by a rule the person's own buttons use, as the agent's change. */
async function edited(page: SetupPage, { rule, say }: Edit, doing: string, data: Record<string, unknown> = {}) {
  const c = await agentChange(doing, async () => {
    const r = rule(await session.textOf(page.name));
    if ('problem' in r) throw new Error(`${page.title}: ${r.problem}`);
    return { say, write: [{ path: `${page.name}.md`, data: r.text }] };
  });
  return said(c ? `${c.what} (change ${c.id}; undo it with undo_change).` : 'Nothing changed.', { ...(c ? { change: c.id } : {}), ...data });
}

/** A saved setup, which only a saved one can be changed. */
function savedOf(name: unknown): SetupPage {
  if (name === undefined || name === 'current') throw new Error('Only a saved setup is changed: setup_save saves the current one.');
  return setupOf(name).page!;
}

const setupSave: AgentTool = {
  name: 'setup_save',
  title: 'Save the current setup',
  description:
    'Saves the current setup (the devices plugged in now) as a setup page of that title, so cables can be added to it; a change the person can undo. Its name is given back for the other setup tools.',
  input: { type: 'object', properties: { title: { type: 'string', description: 'Its title, e.g. "Studio"' } }, required: ['title'], additionalProperties: false },
  run: async (args) => {
    open();
    const title = String(args.title ?? '').trim();
    if (!title) throw new Error('A setup needs a title.');
    const { name, file } = setups.saved(title, setups.current());
    const c = await agentChange('The agent is saving a setup…', () => ({ say: `Saved the setup ${title} as ${name}.`, write: [file] }));
    return said(c ? `${c.what} (change ${c.id}; undo it with undo_change).` : 'Nothing changed.', { setup: name, ...(c ? { change: c.id } : {}) });
  },
};

const setupRemoveCable: AgentTool = {
  name: 'setup_remove_cable',
  title: 'Take a cable off a saved setup',
  description: 'Takes a cable off a saved setup’s page, or one way of a splitter, by its wire’s key as setup_read gives it; a change the person can undo.',
  input: {
    type: 'object',
    properties: { setup: { type: 'string', description: 'A saved setup’s page or title' }, wire: { type: 'string', description: 'The cable’s wire key' } },
    required: ['setup', 'wire'],
    additionalProperties: false,
  },
  run: async (args) => {
    open();
    const page = savedOf(args.setup);
    const wire = setups.graph(page).wires.find((w) => w.key === String(args.wire));
    if (!wire?.route) throw new Error(`${page.title} has no cable ${String(args.wire)}: setup_read gives its wires, a USB cable’s are derived, not on its page.`);
    return edited(page, setups.routeRemoved(page, wire.route), 'The agent is taking a cable off…');
  },
};

const setupSetMode: AgentTool = {
  name: 'setup_set_mode',
  title: 'Use a jack in another mode',
  description:
    'Uses a device’s jack in another of the modes its driver declares, in a saved setup (a MIDI Thru as Thru or as a duplicate of the Out, a USB port’s audio channels), as setup_read lists them; what passes through follows. It changes the setup’s page, not the device: the person sets the device itself. A change the person can undo.',
  input: {
    type: 'object',
    properties: {
      setup: { type: 'string', description: 'A saved setup’s page or title' },
      device: { type: 'string', description: 'The device (page or title)' },
      jack: { type: 'string', description: 'The jack, by id or label' },
      mode: { type: 'string', description: 'The mode, by id or label' },
    },
    required: ['setup', 'device', 'jack', 'mode'],
    additionalProperties: false,
  },
  run: async (args) => {
    open();
    const page = savedOf(args.setup);
    const graph = setups.graph(page);
    const node = graph.nodes.find((n) => n.id === nodeOf(graph, args.device))!;
    const w = (v: unknown) => String(v).toLowerCase();
    const jack = node.jacks.find((j) => j.id.toLowerCase() === w(args.jack) || j.label.toLowerCase() === w(args.jack));
    if (!jack) throw new Error(`${node.title} has no jack ${String(args.jack)}; its jacks: ${node.jacks.map((j) => j.label).join(', ')}.`);
    const mode = jack.modes.find((m) => m.id.toLowerCase() === w(args.mode) || m.label.toLowerCase() === w(args.mode));
    if (!mode) throw new Error(`${node.title}'s ${jack.label} has no mode ${String(args.mode)}; its modes: ${jack.modes.map((m) => m.label).join(', ')}.`);
    return edited(page, setups.modeChanged(page, node, jack, mode.id), 'The agent is changing a jack’s mode…');
  },
};

const setupLoad: AgentTool = {
  name: 'setup_load',
  title: 'Load a setup on its devices',
  description:
    'Sets each device of a saved setup as its `loads` say (decision 074): a device’s own stored set recalled first (the L6max’s scene), then a preset page’s values, as setup_read lists them with what each would change. The person is always asked once for the whole, and what is past the agent’s allowance is refused; the device is changed, and one Undo sends back what was known before.',
  input: { type: 'object', properties: { setup: { type: 'string', description: 'A saved setup’s page or title' } }, required: ['setup'], additionalProperties: false },
  run: async (args) => {
    open();
    const page = savedOf(args.setup);
    const words = await setups.load(page, 'agent');
    if (/^(Not loaded|Stopped)/.test(words) || / loads nothing/.test(words)) throw new Error(words);
    return said(words, { setup: page.name });
  },
};

const patchRead: AgentTool = {
  name: 'patch_read',
  title: 'A setup’s patch',
  description:
    'Where this computer passes what is played (decisions 095 and 106): each crossing from a device whose MIDI comes in, or "computer" (the keys in the MIDI tab), to a device, on a channel (1–16), as played (0), or several; the devices on each side, plugged in or not, each output’s profile (drum map, bend, MPE, latency), and whether the app runs on it. `setup`: a saved setup, or the current one when left out.',
  input: { type: 'object', properties: { setup: { type: 'string', description: 'A saved setup’s page or title; the current one when left out' } }, additionalProperties: false },
  readOnly: true,
  run: (args) => {
    open();
    const s = setupOf(args.setup);
    const patch = s.shape.patch ?? [];
    const { inputs, outputs } = patchEnds(s.shape);
    const runs = JSON.stringify(patch) === JSON.stringify(patchbay.chosen);
    return said(
      `${s.title} crosses ${patch.length} time${patch.length === 1 ? '' : 's'}${patch.length ? `: ${patch.map((r) => `${isHost(r.from) ? 'the keys' : setups.title(r.from)} to ${setups.title(r.to)} on ${channelOf(r.to, r.channel)}`).join('; ')}` : ''}${runs && patch.length ? '; the app runs on it' : ''}.`,
      {
        patch,
        inputs: inputs.map((i) => ({ device: i.page, plugged: !!i.port })),
        outputs: outputs.map((o) => ({ device: o.page, plugged: !!o.port, ...(o.midi ? { midi: o.midi } : {}) })),
        runs,
      },
    );
  },
};

const patchSet: AgentTool = {
  name: 'patch_set',
  title: 'Cross or uncross a setup’s patch',
  description:
    'Sets crossings of a setup’s patch, each `from` a device whose MIDI comes in (or "computer", the keys in the MIDI tab) `to` a device, on `channel` 1–16, 0 as played, a list of channels, or null to uncross it; the others kept. On a saved setup it is a change of its page, undone with undo_change; on the current one, the app’s own patch, in force at once. What is passed on is notes and controls only, each judged by the person’s allowance as they play.',
  input: {
    type: 'object',
    properties: {
      setup: { type: 'string', description: 'A saved setup’s page or title; the current one when left out' },
      crossings: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            from: { type: 'string' },
            to: { type: 'string' },
            channel: { description: '1–16, 0 as played, a list of channels, or null to uncross' },
          },
          required: ['from', 'to', 'channel'],
          additionalProperties: false,
        },
      },
    },
    required: ['crossings'],
    additionalProperties: false,
  },
  run: async (args) => {
    open();
    const s = setupOf(args.setup);
    const page = (n: unknown) => {
      const name = String(n).replace(/\.md$/, '');
      if (isHost(name)) return COMPUTER;
      if (!devices.pages().some((p) => p.name === name)) throw new Error(`No device ${name}: device_list names them.`);
      return name;
    };
    let patch: PatchRoute[] = [...(s.shape.patch ?? [])];
    for (const c of Array.isArray(args.crossings) ? (args.crossings as Record<string, unknown>[]) : []) {
      const from = page(c.from);
      const to = page(c.to);
      if (isHost(to)) throw new Error('A crossing goes to a device, not to the computer.');
      patch = patch.filter((r) => !(r.from === from && r.to === to));
      if (c.channel === null) continue;
      const channel = crossingOf(c.channel);
      if (channel === undefined) throw new Error(`channel is 1–16, 0 as played, or a list of channels (from ${from} to ${to}).`);
      patch.push({ from, to, channel });
    }
    if (!s.page) {
      patchbay.choose(patch);
      return said(`The app’s patch crosses ${patch.length} time${patch.length === 1 ? '' : 's'}, in force at once.`, { patch });
    }
    const named = [...new Set(patch.flatMap((r) => [r.from, r.to]).filter((n) => !isHost(n) && !s.page!.devices.includes(n)))];
    return edited(s.page, setups.patchEdit(s.page, { patch, ...(named.length ? { devices: [...s.page.devices, ...named] } : {}) }), 'The agent is changing the patch…', { patch });
  },
};

export const agentSetups: readonly AgentTool[] = [
  setupRead,
  setupPaths,
  setupCheck,
  midiListen,
  setupSave,
  setupAddCable,
  setupRemoveCable,
  setupSetMode,
  setupLoad,
  patchRead,
  patchSet,
];
