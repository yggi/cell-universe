// What an agent may do with the devices through the bridge (decisions 063 and 064, decision 057's third step): read a
// device's parts and controls as its driver declares them or the person learned them, set one of any kind, play a pad, a
// note on a part or a slot, record a take, and a sequence of these on the
// app's clock, its takes put in a crate; its parameters read with where each value came from, and set as one with an
// Undo or said as the person told them (decision 153). Nothing is sent that a driver doesn't declare or the person didn't learn; each
// action's impact is judged by the agent's allowance (decision 073), what is past its free ones asked of the person once,
// first, for the whole sequence, what is past its asked ones refused; a take is a change in the library's history.
import {
  GRID_BAR,
  MAX_SEQUENCE_MS,
  MAX_STEPS,
  NOTE_MS,
  TAKE_MS,
  controlMessages,
  driverFor,
  newCrate,
  messageImpact,
  mostOf,
  noteOn,
  onGrid,
  ownImpact,
  modelOf,
  planSequence,
  rehearse,
  type RehearsalDevice,
  verdictOf,
  type DeviceControl,
  type DeviceParameter,
  partOfParameter,
  valueWords,
  said,
  type DevicePage,
  type Schema,
  type SequenceStep,
} from '../../core';
import { clocks } from '../clock.svelte';
import { devices } from '../devices.svelte';
import { channelsSet } from '../drivers/channels';
import { allowanceOf } from '../impacts.svelte';
import { parametersOf, states } from '../states.svelte';
import { assignValues, sayValues } from '../assign.svelte';
import { deviceNamed, infoOf, LEAD_MS, playPlan, planHere, type Played } from '../sequence.svelte';
import { now, session } from '../session.svelte';
import { agentChange, open } from './agent-changes';
import type { AgentTool } from './types';

const devicePage = (name: string): DevicePage => {
  const p = deviceNamed(String(name));
  if (!p) throw new Error(`No device ${name}: the devices tool lists them.`);
  return p;
};

const time = (ms: number) => `${(ms / 1000).toFixed(2)} s`;

/** A plan played as the agent's, its report in words and as data; a problem before anything is sent, thrown. */
async function play(steps: readonly SequenceStep[], working: (text: string) => void, gridded = false): Promise<Played & { readonly length: number }> {
  open();
  // on the clock's grid (decision 106): in quarters at the leader's tempo, from its next bar once the person has answered
  let startAt: (() => number) | undefined;
  if (gridded) {
    const grid = clocks.grid();
    if (!grid) throw new Error('No clock runs to put the steps on: a device that leads isn’t running, or this computer’s own run isn’t (clock_read says).');
    steps = onGrid(steps, grid, performance.now(), LEAD_MS).steps;
    startAt = () => onGrid([], clocks.grid() ?? grid, performance.now(), LEAD_MS).startMs;
  }
  const plan = planHere(steps, 'agent');
  if ('problem' in plan) throw new Error(`${plan.problem}.`);
  return { ...(await playPlan(plan, 'agent', working, startAt)), length: plan.length };
}

const report = (p: Played & { readonly length: number }, extra: Record<string, unknown> = {}) =>
  said(
    `Played ${time(p.length)}: ${p.done.length} done${p.takes.length ? `, ${p.takes.length} take${p.takes.length === 1 ? '' : 's'} kept` : ''}${p.problems.length ? `; ${p.problems.length} not: ${p.problems.join('; ')}` : ''}.`,
    { done: p.done, takes: p.takes, problems: p.problems, ...extra },
  );

/** How a kind is used, as the agent reads it. */
const USE: Record<string, string> = {
  cc: 'set 0–127',
  cc14: 'set 0–127, or value14 0–16383',
  nrpn: 'set 0–127, or value14 0–16383',
  rpn: 'set 0–127, or value14 0–16383',
  program: 'set 0–127 (a program change)',
  note: 'play it',
  bend: 'not sent by the app',
  pressure: 'not sent by the app',
};

const deviceControls: AgentTool = {
  name: 'device_controls',
  title: 'A device’s controls',
  description:
    'A device’s parts and controls on the MIDI channels set in the app: its driver’s, from the vendor’s documents, and those the person learned on its page. Each control’s name (what device_send and run_sequence take), part, kind and how it is used (cc, cc14, nrpn, rpn and program are set; note is played), number, channel, and the meanings of its values where they are named; each part’s channel, on which a note is played by number; each control’s impact (read, trigger, toggle, parameter, persistent, destructive, transformative, experimental: a driver’s from its vendor, a learned one’s as the person said, else experimental) and whether the agent may send it at once ("do"), once the person is asked ("ask") or not at all ("never"), as the person set in Settings → Acting on devices, with what it does in a line where a driver says; whether it plays a slot on its own speaker, its slots; its audio input; whether it is plugged in.',
  input: {
    type: 'object',
    properties: { device: { type: 'string', description: 'The device’s page, as the devices tool names it' } },
    required: ['device'],
    additionalProperties: false,
  },
  readOnly: true,
  run: (args) => {
    open();
    const page = devicePage(String(args.device));
    const info = infoOf(page.name);
    if (typeof info === 'string') throw new Error(`${info}.`);
    const driver = driverFor(page);
    const allowance = allowanceOf('agent');
    /** A control's impact: the greatest of its messages', as a sequence judges it. */
    const impactOf = (c: DeviceControl) => {
      const m = c.kind === 'note' ? { messages: [noteOn(c.channel, c.number!)] } : controlMessages(c, 64);
      if (typeof m === 'string') return undefined;
      const each = m.messages.map((d) => messageImpact(d, info.classes, ownImpact(c)));
      const impact = mostOf(each.map((e) => e.impact));
      const says = [...new Set(each.flatMap((e) => e.classes.filter((k) => k.impact === impact).map((k) => k.says)))].join(' ');
      return { impact, may: verdictOf(impact, allowance), ...(says ? { says } : {}) };
    };
    const controls = info.controls.map((c) => {
      const impact = impactOf(c);
      return {
        name: c.name,
        ...(c.part ? { part: c.part } : {}),
        kind: c.kind,
        use: USE[c.kind] ?? c.kind,
        ...(c.number !== undefined ? { number: c.number } : {}),
        channel: c.channel,
        ...(c.values?.length ? { values: c.values } : {}),
        ...(c.source === 'learned' ? { learned: true } : {}),
        ...(impact ?? {}),
      };
    });
    const store = driver?.samples;
    const input = devices.audioFor(page)?.input;
    return said(`${page.title}: ${info.parts?.length ?? 0} parts, ${controls.length} controls; ${devices.online(page) ? 'plugged in' : 'not plugged in'}.`, {
      allowance: { free: allowance.free, asked: allowance.asked, slot: verdictOf('trigger', allowance) },
      parts: info.parts ?? [],
      controls,
      ...(store?.audition ? { slots: { first: store.slots.first, last: store.slots.last } } : {}),
      ...(input ? { input: input.label } : {}),
      sources: driver?.remoteControl?.sources ?? [],
    });
  },
};

/** What set or play a step takes, beyond its time: as device_send and run_sequence's steps both say it. */
const CONTROL_ARGS: { readonly [name: string]: Schema } = {
  control: { type: 'string', description: 'The control’s name, as device_controls gives it, e.g. "Filter cutoff" or "Pad A 1"' },
  value: { description: 'set: 0–127, or what the value means (a string) where device_controls names its values' },
  value14: { type: 'integer', minimum: 0, maximum: 16383, description: 'set: a cc14’s, NRPN’s or RPN’s full value, in place of value' },
  note: { type: 'integer', minimum: 0, maximum: 127, description: 'note: a note by number (60 is middle C), played on part’s channel' },
  part: { type: 'string', description: 'note: the part a note by number is played on; the device’s first if not said' },
  velocity: { type: 'integer', minimum: 1, maximum: 127, description: 'note: its velocity, 100 if not said' },
};

/** A set or a note from arguments: a set where a value is given, else a note. */
function controlStep(s: Record<string, unknown>, at: number, device: string): SequenceStep {
  const num = (k: string) => (s[k] !== undefined ? { [k]: Number(s[k]) } : {});
  if (s.do === 'set' || (s.do === undefined && (s.value !== undefined || s.value14 !== undefined))) {
    if (s.control === undefined) throw new Error('A set needs a control.');
    const value = s.value === undefined ? {} : { value: typeof s.value === 'string' && !/^\d+$/.test(s.value) ? s.value : Number(s.value) };
    return { at, do: 'set', device, control: String(s.control), ...value, ...num('value14') };
  }
  return {
    at,
    do: 'note',
    device,
    ...(s.control !== undefined ? { control: String(s.control) } : {}),
    ...(s.part !== undefined ? { part: String(s.part) } : {}),
    ...num('note'),
    ...num('velocity'),
    ...num('length'),
  };
}

const deviceSend: AgentTool = {
  name: 'device_send',
  title: 'Set a control or play a note',
  description: `Sets one of a device’s controls as device_controls names it (a cc, cc14, NRPN, RPN or program change) to a value, by number or by what it means; or plays a note for a length (${NOTE_MS} ms if not said): a note control by name (a pad), or a note by number on a part. A control the app asks about first is asked of the person in the app before it is sent.`,
  input: {
    type: 'object',
    properties: {
      device: { type: 'string', description: 'The device’s page' },
      ...CONTROL_ARGS,
      length: { type: 'integer', minimum: 1, maximum: MAX_SEQUENCE_MS, description: 'note: how long it sounds, in ms' },
    },
    required: ['device'],
    additionalProperties: false,
  },
  run: async (args, working) => report(await play([controlStep(args, 0, String(args.device))], working)),
};

const playSlot: AgentTool = {
  name: 'device_play_slot',
  title: 'Play a slot on a sampler',
  description:
    'Plays one of a sampler’s slots on its own speaker (the EP-133’s), as device_controls gives its slots; what was sounding there stops first. It writes nothing to the device.',
  input: {
    type: 'object',
    properties: { device: { type: 'string', description: 'The device’s page' }, slot: { type: 'string', description: 'The slot, e.g. "1" or "001"' } },
    required: ['device', 'slot'],
    additionalProperties: false,
  },
  run: async (args, working) => report(await play([{ at: 0, do: 'slot', device: String(args.device), slot: String(args.slot) }], working)),
};

const recordTake: AgentTool = {
  name: 'record_take',
  title: 'Record a take',
  description: `Records a take from an audio input for a length (${TAKE_MS / 1000} s if not said): a device’s input, as device_controls says it has one, or the default input. It is kept as a recording page under recordings/takes, a change the person can undo.`,
  input: {
    type: 'object',
    properties: {
      length: { type: 'integer', minimum: 100, maximum: MAX_SEQUENCE_MS, description: 'How long, in ms' },
      input: { type: 'string', description: 'A device’s page whose audio input to record from; the default input if not said' },
    },
    additionalProperties: false,
  },
  run: async (args, working) =>
    report(
      await play(
        [{ at: 0, do: 'record', ...(args.length !== undefined ? { length: Number(args.length) } : {}), ...(args.input !== undefined ? { input: String(args.input) } : {}) }],
        working,
      ),
    ),
};

const step: Schema = {
  type: 'object',
  properties: {
    at: { type: 'number', minimum: 0, maximum: MAX_SEQUENCE_MS, description: 'When, in ms from the sequence’s start; in quarter notes with `grid`' },
    do: { type: 'string', enum: ['set', 'note', 'slot', 'record'], description: 'set a control, play a note, play a slot, record a take' },
    device: { type: 'string', description: 'The device’s page (set, note, slot)' },
    ...CONTROL_ARGS,
    length: {
      type: 'number',
      minimum: 0,
      maximum: MAX_SEQUENCE_MS,
      description: `note: how long it sounds (${NOTE_MS} ms); record: how long the take is (${TAKE_MS} ms); in quarter notes with \`grid\``,
    },
    slot: { type: 'string', description: 'slot: which' },
    input: { type: 'string', description: 'record: a device’s page whose input to record from; the default input if not said' },
  },
  required: ['at', 'do'],
  additionalProperties: false,
};

/** A step as the schema took it, in core's shape; what it lacks for what it does said by the planner. */
function stepOf(s: Record<string, unknown>, i: number): SequenceStep {
  const need = (k: string) => {
    if (s[k] === undefined) throw new Error(`step ${i + 1}: "${s.do}" needs ${k}.`);
    return s[k];
  };
  const at = Number(s.at);
  switch (s.do) {
    case 'set':
    case 'note':
      return controlStep(s, at, String(need('device')));
    case 'slot':
      return { at, do: 'slot', device: String(need('device')), slot: String(need('slot')) };
    default:
      return { at, do: 'record', ...(s.length !== undefined ? { length: Number(s.length) } : {}), ...(s.input !== undefined ? { input: String(s.input) } : {}) };
  }
}

const runSequence: AgentTool = {
  name: 'run_sequence',
  title: 'Run a sequence on the app’s clock',
  description: [
    `Runs timed steps on the app’s own clock, each at its ms from the start: set a control, play a note, play a slot, record a take. At most ${MAX_STEPS} steps and ${MAX_SEQUENCE_MS / 60_000} minutes; one take at a time, from one input.`,
    'The whole sequence is checked before anything is sent; whatever the app asks about first (device_controls says which) is asked of the person once, for all of it. The answer says what was done when, and the takes kept; `crate` puts the takes in a new crate of that title.',
    'A sweep of a control in 10 steps, a note played and recorded at each: steps at 0, 2000, … each `set` the control, then at +50 `note` (a pad by name, or note 48 on a part) for 1500 ms, and at +0 `record` 1900 ms.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      steps: { type: 'array', items: step, description: 'The steps, in any order' },
      crate: { type: 'string', description: 'A title: the takes put in a new crate of it' },
      grid: {
        type: 'boolean',
        description: `On the clock’s grid: each step’s at and length in quarter notes at the tempo of the clock’s leader (a device heard leading and running, or this computer’s own run while it runs), the sequence started on its next bar of ${GRID_BAR}`,
      },
    },
    required: ['steps'],
    additionalProperties: false,
  },
  run: async (args, working) => {
    const steps = (Array.isArray(args.steps) ? args.steps : []).map((s, i) => stepOf(s as Record<string, unknown>, i));
    const p = await play(steps, working, args.grid === true);
    const title = typeof args.crate === 'string' ? args.crate.trim() : '';
    if (!title || !p.takes.length) return report(p);
    const f = newCrate(title, p.takes, session.taken, now());
    const c = await agentChange('The agent is making a crate…', () => ({
      say: `Made the crate ${title} of ${p.takes.length} take${p.takes.length === 1 ? '' : 's'}.`,
      write: [f],
    }));
    return report(p, { crate: f.path.slice(0, -3), ...(c ? { change: c.id } : {}) });
  },
};

/**
 * A device as a rehearsal takes it (decision 112): its driver's model made fresh, on the channels set for it here, its
 * parameters and what the app knows of them now; why not, where its driver brings no model.
 */
function rehearsalDevice(name: string): RehearsalDevice | string {
  const page = deviceNamed(name);
  const driver = page && driverFor(page);
  const model = driver && modelOf(driver);
  if (!page || !driver || !model) return 'its driver brings no model yet, so nothing of it is rehearsed';
  for (const [part, channel] of Object.entries(channelsSet(page))) model.operate({ kind: 'channel', part, channel }, now());
  return { title: page.title, model, parameters: driver.parameters ?? [], known: states.of(page) };
}

const rehearseSequence: AgentTool = {
  name: 'rehearse_sequence',
  title: 'Rehearse a sequence on the devices’ models',
  description: [
    'A dry run of run_sequence’s steps (the same steps, in ms), sending nothing and asking nothing: checked as run_sequence checks them, then played into each device’s model, what its driver says it would do from its vendor’s documents.',
    'The answer says, for each device, the messages it would be sent and answer, each parameter it would hold set (and what the app knows of it now), when it would sound and on which jacks, and what its model leaves out; for each take, which devices would sound during it; what could not be rehearsed (a device with no model, a slot on a speaker); and what run_sequence would ask the person first.',
    'A model is no proof: where the device then does otherwise, its documents or its model are wrong.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: { steps: { type: 'array', items: step, description: 'The steps, in any order, as run_sequence takes them' } },
    required: ['steps'],
    additionalProperties: false,
  },
  readOnly: true,
  run: (args) => {
    open();
    const steps = (Array.isArray(args.steps) ? args.steps : []).map((s, i) => stepOf(s as Record<string, unknown>, i));
    const plan = planSequence(steps, infoOf, allowanceOf('agent'));
    if ('problem' in plan) throw new Error(`${plan.problem}.`);
    const r = rehearse(plan, rehearsalDevice);
    const sounds = r.devices.filter((d) => d.sounded.length).length;
    return said(
      `Rehearsed ${time(plan.length)} on ${r.devices.length} model${r.devices.length === 1 ? '' : 's'}, nothing sent: ${sounds} would sound${r.takes.length ? `, ${r.takes.filter((t) => t.hears.length).length} of ${r.takes.length} take${r.takes.length === 1 ? '' : 's'} would hear something` : ''}${r.unrehearsed.length ? `; not rehearsed: ${r.unrehearsed.join('; ')}` : ''}.`,
      { ...r, asks: plan.asks.map((a) => ({ device: a.device, impact: a.impact, says: a.says })) },
    );
  },
};

/** A value as the agent gives it: a number, or its words (a choice's label, on or off). */
function valueOf(p: DeviceParameter, v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const w = String(v).trim().toLowerCase();
  if (/^-?\d+$/.test(w)) return Number(w);
  const d = p.domain;
  if (d.kind === 'choice') {
    const c = d.choices.find((x) => x.label.toLowerCase() === w);
    if (c) return c.from;
    throw new Error(`${p.name} takes ${d.choices.map((x) => x.label).join(', ')}, not ${String(v)}.`);
  }
  if (d.kind === 'switch' && (w === 'on' || w === 'off')) return w === 'on' ? 127 : 0;
  throw new Error(`${p.name} takes a number${d.kind === 'switch' ? ', on or off' : ''}, not ${String(v)}.`);
}

/** Values by parameter id or name, each read as its parameter takes it. */
function valuesOf(page: DevicePage, given: unknown): Record<string, number> {
  if (!given || typeof given !== 'object' || Array.isArray(given)) throw new Error('values: an object of parameter (id or name) to value.');
  const ps = parametersOf(page);
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(given as Record<string, unknown>)) {
    const p = ps.find((x) => x.id === k) ?? ps.find((x) => x.name.toLowerCase() === k.trim().toLowerCase());
    if (!p) throw new Error(`${page.title} has no parameter ${k}: device_state lists them.`);
    out[p.id] = valueOf(p, v);
  }
  return out;
}

const ADDRESS = (p: DeviceParameter): Record<string, unknown> => {
  const a = p.address;
  if (a.kind === 'menu') return { set: 'by hand on the device', where: a.where };
  if (a.kind === 'program') return { set: 'program change', part: a.part, ...(a.bank === undefined ? {} : { bank: a.bank }) };
  if (a.kind === 'cc') return { set: `CC ${a.number}`, part: a.part };
  return { set: `NRPN ${a.msb}:${a.lsb}${a.band ? ` values ${a.band[0]}–${a.band[1]}` : ''}`, part: a.part };
};

/** The program a parameter stands for, in words: `synth1 program is epiano`. */
const whenWords = (page: DevicePage, p: DeviceParameter): string => {
  const chosen = parametersOf(page).find((x) => x.id === p.when!.parameter);
  return `${chosen?.name ?? p.when!.parameter} is ${chosen ? valueWords(chosen, p.when!.value) : p.when!.value}`;
};

const deviceState: AgentTool = {
  name: 'device_state',
  title: 'A device’s parameters and where each value came from',
  description:
    'A device’s parameters as its driver declares them (decision 074): each one’s id, name, aspect (sound, flow, reach), how it is set (a CC, an NRPN, a program change on a part, or by hand on the device’s menu, with where), its values (a range or named choices), and its value now with where that came from: read from the device, heard as it sent it, sent from here, said by the person, or assumed as it leaves the factory, with when; none where nothing is known. A program change says what loading one loses. One with `onlyWhile` is that only while that program plays. `part` or `aspect` narrow it; `known` true lists only the parameters with a value known. Sends nothing.',
  input: {
    type: 'object',
    properties: {
      device: { type: 'string', description: 'The device’s page, as the devices tool names it' },
      part: { type: 'string', description: 'Only this part’s (e.g. synth1, drums, project)' },
      aspect: { type: 'string', enum: ['sound', 'flow', 'reach'] },
      known: { type: 'boolean', description: 'Only those with a value known (not assumed)' },
    },
    required: ['device'],
    additionalProperties: false,
  },
  readOnly: true,
  run: (args) => {
    open();
    const page = devicePage(String(args.device));
    const state = states.of(page);
    const rows = parametersOf(page)
      .filter((p) => (args.part === undefined || partOfParameter(p) === String(args.part)) && (args.aspect === undefined || p.aspect === args.aspect))
      .flatMap((p) => {
        const k = state.values[p.id];
        if (args.known === true && !k) return [];
        const now = k
          ? { value: k.value, words: valueWords(p, k.value), how: k.how, at: k.at }
          : p.initial !== undefined
            ? { value: p.initial, words: valueWords(p, p.initial), how: 'assumed' }
            : undefined;
        const d = p.domain;
        return [
          {
            id: p.id,
            name: p.name,
            aspect: p.aspect,
            ...ADDRESS(p),
            ...(p.when ? { onlyWhile: whenWords(page, p) } : {}),
            values: d.kind === 'choice' ? d.choices.map((c) => c.label) : d.kind === 'range' ? `${d.lo}–${d.hi}` : 'off or on',
            ...(now ? { now } : {}),
            ...(p.recalls ? { recalls: true } : {}),
            ...(p.loses ? { loses: p.loses.says } : {}),
          },
        ];
      });
    const known = rows.filter((r) => r.now && r.now.how !== 'assumed').length;
    return said(`${page.title}: ${rows.length} parameters, ${known} known; ${devices.online(page) ? 'plugged in' : 'not plugged in'}.`, { parameters: rows });
  },
};

const deviceAssign: AgentTool = {
  name: 'device_assign',
  title: 'Set a device’s parameters, or say what they are',
  description:
    'Sets a device’s parameters as device_state names them (by id or name), each to a number or its words, as one: planned against what is known, the person asked once in the app with each change from and to, judged by Settings → Acting on devices (what is past the agent’s allowance is refused), sent (a program change first), and undone as one with undo_change: what was known before is sent back. A setting only the device’s menu sets is not sent but said back, to set by hand. With `said` true nothing is sent: the values are what the person told you the device is set to, kept in its state as said (a clock switch, a menu setting), which a setup’s checks then trust.',
  input: {
    type: 'object',
    properties: {
      device: { type: 'string', description: 'The device’s page' },
      values: { type: 'object', description: 'Parameter id or name → a number, or its words ("on", "small hall")' },
      said: { type: 'boolean', description: 'What the person said they are set to: nothing is sent' },
    },
    required: ['device', 'values'],
    additionalProperties: false,
  },
  run: async (args) => {
    open();
    const page = devicePage(String(args.device));
    const values = valuesOf(page, args.values);
    if (args.said === true) return said(sayValues(page, values), { said: Object.keys(values) });
    const done = await assignValues(page, values, 'agent');
    if (typeof done === 'string') throw new Error(done);
    return said(done.said, { sent: done.sent, same: done.same, byHand: done.byHand, unknown: done.unknown, ...(done.undo !== undefined ? { undo: done.undo } : {}) });
  },
};

export const agentDevices: readonly AgentTool[] = [deviceControls, deviceState, deviceAssign, deviceSend, playSlot, recordTake, runSequence, rehearseSequence];
