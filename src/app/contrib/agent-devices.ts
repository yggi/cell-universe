// What an agent may do with the devices through the bridge (decision 063, decision 057's third step): read a device's
// controls as its driver declares them, set one, play a pad or a slot, record a take, and a sequence of these on the
// app's clock, its takes put in a crate. Nothing is sent that a driver doesn't declare; what a driver's cautions match
// is asked of the person once, first, for the whole sequence (decision 022); a take is a change in the library's history.
import { MAX_SEQUENCE_MS, MAX_STEPS, NOTE_MS, TAKE_MS, controlsOn, driverOf, newCrate, said, channelsFor, type DevicePage, type Schema, type SequenceStep } from '../../core';
import { devices } from '../devices.svelte';
import { channelsSet } from '../drivers/channels';
import { playPlan, planHere, type Played } from '../sequence.svelte';
import { now, session } from '../session.svelte';
import { agentChange, open } from './agent-changes';
import type { AgentTool } from './types';

const devicePage = (name: string): DevicePage => {
  const p = session.library?.pages.get(String(name).replace(/\.md$/, ''));
  if (p?.kind !== 'device') throw new Error(`No device ${name}: the devices tool lists them.`);
  return p;
};

const time = (ms: number) => `${(ms / 1000).toFixed(2)} s`;

/** A plan played as the agent's, its report in words and as data; a problem before anything is sent, thrown. */
async function play(steps: readonly SequenceStep[], working: (text: string) => void): Promise<Played & { readonly length: number }> {
  open();
  const plan = planHere(steps);
  if ('problem' in plan) throw new Error(`${plan.problem}.`);
  return { ...(await playPlan(plan, 'agent', working)), length: plan.length };
}

const report = (p: Played & { readonly length: number }, extra: Record<string, unknown> = {}) =>
  said(
    `Played ${time(p.length)}: ${p.done.length} done${p.takes.length ? `, ${p.takes.length} take${p.takes.length === 1 ? '' : 's'} kept` : ''}${p.problems.length ? `; ${p.problems.length} not: ${p.problems.join('; ')}` : ''}.`,
    { done: p.done, takes: p.takes, problems: p.problems, ...extra },
  );

const deviceControls: AgentTool = {
  name: 'device_controls',
  title: 'A device’s controls',
  description:
    'A device’s controls as its driver declares them from the vendor’s documents, on the MIDI channels set in the app: each control’s name (what device_send and run_sequence take), part, kind (cc: set it 0–127; note: play it), number and channel; which of them the app asks the person about first, and why; whether it plays a slot on its own speaker, its slots; whether it has an audio input to record from; and whether it is plugged in.',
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
    const driver = driverOf(page.driver);
    if (!driver) throw new Error(`${page.title}'s driver ${page.driver} isn't in this app.`);
    const channels = driver.remoteControl ? channelsSet(page) : channelsFor(driver);
    const cautions = driver.remoteControl?.cautions?.(channels) ?? [];
    const controls = controlsOn(driver, channels)
      .filter((c) => c.kind === 'cc' || c.kind === 'note')
      .map((c) => {
        const status = (c.kind === 'cc' ? 0xb0 : 0x90) | (c.channel - 1);
        const asked = cautions.find((x) => x.matches([status, c.number!, 64]));
        return { name: c.name, part: c.part, kind: c.kind, number: c.number, channel: c.channel, ...(asked ? { asked: asked.says } : {}) };
      });
    const store = driver.samples;
    const input = devices.audioFor(page)?.input;
    return said(`${page.title}: ${controls.length} controls; ${devices.online(page) ? 'plugged in' : 'not plugged in'}.`, {
      controls,
      ...(store?.audition ? { slots: { first: store.slots.first, last: store.slots.last } } : {}),
      ...(input ? { input: input.label } : {}),
      sources: driver.remoteControl?.sources ?? [],
    });
  },
};

const deviceSend: AgentTool = {
  name: 'device_send',
  title: 'Set a control or play a pad',
  description: `Sets one of a device’s controls (kind cc) to a value 0–127, or plays one (kind note) at a velocity for a length (${NOTE_MS} ms if not said), as device_controls names them. A control the app asks about first is asked of the person in the app before it is sent.`,
  input: {
    type: 'object',
    properties: {
      device: { type: 'string', description: 'The device’s page' },
      control: { type: 'string', description: 'The control’s name, e.g. "FX knob X" or "Pad A 1"' },
      value: { type: 'integer', minimum: 0, maximum: 127, description: 'A cc control’s value' },
      velocity: { type: 'integer', minimum: 1, maximum: 127, description: 'A note’s velocity, 100 if not said' },
      length: { type: 'integer', minimum: 1, maximum: MAX_SEQUENCE_MS, description: 'How long a note sounds, in ms' },
    },
    required: ['device', 'control'],
    additionalProperties: false,
  },
  run: async (args, working) => {
    const device = String(args.device);
    const control = String(args.control);
    const step: SequenceStep =
      args.value !== undefined
        ? { at: 0, do: 'set', device, control, value: Number(args.value) }
        : {
            at: 0,
            do: 'note',
            device,
            control,
            ...(args.velocity !== undefined ? { velocity: Number(args.velocity) } : {}),
            ...(args.length !== undefined ? { length: Number(args.length) } : {}),
          };
    return report(await play([step], working));
  },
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
    at: { type: 'integer', minimum: 0, maximum: MAX_SEQUENCE_MS, description: 'When, in ms from the sequence’s start' },
    do: { type: 'string', enum: ['set', 'note', 'slot', 'record'], description: 'set a cc control, play a note control, play a slot, record a take' },
    device: { type: 'string', description: 'The device’s page (set, note, slot)' },
    control: { type: 'string', description: 'The control’s name (set, note)' },
    value: { type: 'integer', minimum: 0, maximum: 127, description: 'set: the value' },
    velocity: { type: 'integer', minimum: 1, maximum: 127, description: 'note: its velocity, 100 if not said' },
    length: { type: 'integer', minimum: 1, maximum: MAX_SEQUENCE_MS, description: `note: how long it sounds (${NOTE_MS} ms); record: how long the take is (${TAKE_MS} ms)` },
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
  const opt = (k: string) => (s[k] !== undefined ? { [k]: Number(s[k]) } : {});
  switch (s.do) {
    case 'set':
      return { at, do: 'set', device: String(need('device')), control: String(need('control')), value: Number(need('value')) };
    case 'note':
      return { at, do: 'note', device: String(need('device')), control: String(need('control')), ...opt('velocity'), ...opt('length') };
    case 'slot':
      return { at, do: 'slot', device: String(need('device')), slot: String(need('slot')) };
    default:
      return { at, do: 'record', ...opt('length'), ...(s.input !== undefined ? { input: String(s.input) } : {}) };
  }
}

const runSequence: AgentTool = {
  name: 'run_sequence',
  title: 'Run a sequence on the app’s clock',
  description: [
    `Runs timed steps on the app’s own clock, each at its ms from the start: set a control, play a note, play a slot, record a take. At most ${MAX_STEPS} steps and ${MAX_SEQUENCE_MS / 60_000} minutes; one take at a time, from one input.`,
    'The whole sequence is checked before anything is sent; whatever the app asks about first (the EP-133’s FX knobs X and Y) is asked of the person once, for all of it. The answer says what was done when, and the takes kept; `crate` puts the takes in a new crate of that title.',
    'A sweep of knob X in 10 steps, a pad played and recorded at each: steps at 0, 2000, … each `set` FX knob X, then at +50 `note` Pad A 1 for 1500 ms, and at +0 `record` 1900 ms.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      steps: { type: 'array', items: step, description: 'The steps, in any order' },
      crate: { type: 'string', description: 'A title: the takes put in a new crate of it' },
    },
    required: ['steps'],
    additionalProperties: false,
  },
  run: async (args, working) => {
    const steps = (Array.isArray(args.steps) ? args.steps : []).map((s, i) => stepOf(s as Record<string, unknown>, i));
    const p = await play(steps, working);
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

export const agentDevices: readonly AgentTool[] = [deviceControls, deviceSend, playSlot, recordTake, runSequence];
