// What an agent may do with the clock (decision 080): read the clock the app runs on and each clock heard; choose who
// leads, who follows and the tempo, judged by its allowance as a clock sent is (a parameter: done at once by default,
// refused where the person lowered it, never asked of the person on the agent's behalf); and run the clock alone or
// stop it, as the app's one playback the person sees in the bar and stops there.
import { COMPUTER, TEMPO_RANGE, said, setupClockOf } from '../../core';
import { CLOCK_IMPACT, clocks } from '../clock.svelte';
import { devices } from '../devices.svelte';
import { verdictFor } from '../impacts.svelte';
import { playback } from '../playback.svelte';
import { open } from './agent-changes';
import type { AgentTool } from './types';

const devicePage = (name: string) => devices.pages().find((d) => d.name === name.replace(/\.md$/, ''));

const clockRead: AgentTool = {
  name: 'clock_read',
  title: 'The clock',
  description:
    'The clock the app runs on: who leads (this computer, a device, or nobody), who follows and the tempo; the run the app sends now, if any; and each MIDI clock heard on an input, with its tempo, whether it runs and where it is (bar.beat.sixteenth).',
  input: { type: 'object', properties: {}, additionalProperties: false },
  readOnly: true,
  run: () => {
    open();
    const c = clocks.chosen;
    const heard = clocks.heard.map((h) => ({
      port: h.port,
      ...(h.bpm !== undefined ? { bpm: h.bpm } : {}),
      running: h.running,
      ...(h.position !== undefined ? { position: h.position } : {}),
    }));
    const who = !c ? 'Nobody leads' : c.leader === COMPUTER ? 'This computer leads' : `${devicePage(c.leader)?.title ?? c.leader} leads`;
    return said(`${who}${clocks.run ? `, running at ${clocks.run.bpm} BPM` : ''}; ${heard.length} clock${heard.length === 1 ? '' : 's'} heard.`, {
      leader: c?.leader ?? null,
      followers: c?.followers ?? [],
      ...(c?.tempo !== undefined ? { tempo: c.tempo } : {}),
      run: clocks.run,
      heard,
      allowance: verdictFor('agent', CLOCK_IMPACT),
    });
  },
};

const clockSet: AgentTool = {
  name: 'clock_set',
  title: 'Choose the clock',
  description: `Chooses the clock the app runs on: \`leader\` "computer" (this computer sends its followers a clock and Start while a performance plays), a device's page (the app follows its tempo, and its Start and Stop where armed), or "nobody"; \`followers\`, devices' pages; \`tempo\` ${TEMPO_RANGE.lo}–${TEMPO_RANGE.hi} BPM, this computer's when it leads and nothing playing says one. Kept in this browser.`,
  input: {
    type: 'object',
    properties: {
      leader: { type: 'string', description: '"computer", a device’s page, or "nobody"' },
      followers: { type: 'array', items: { type: 'string' }, description: 'The devices that follow, by page' },
      tempo: { type: 'number', description: `Quarter notes a minute, ${TEMPO_RANGE.lo} to ${TEMPO_RANGE.hi}` },
    },
    required: ['leader'],
    additionalProperties: false,
  },
  run: async (args) => {
    open();
    if (args.leader === 'nobody') {
      await clocks.choose(undefined, 'agent');
      return said('Nobody leads now: the app follows no clock and sends none.', {});
    }
    const names = [String(args.leader), ...(Array.isArray(args.followers) ? args.followers.map(String) : [])];
    for (const n of names) if (n !== COMPUTER && !devicePage(n)) throw new Error(`No device ${n}: device_list names them.`);
    if (args.tempo !== undefined && (typeof args.tempo !== 'number' || args.tempo < TEMPO_RANGE.lo || args.tempo > TEMPO_RANGE.hi))
      throw new Error(`tempo is a number from ${TEMPO_RANGE.lo} to ${TEMPO_RANGE.hi}.`);
    const c = setupClockOf({ leader: names[0], followers: names.slice(1).map((n) => n.replace(/\.md$/, '')), ...(args.tempo !== undefined ? { tempo: args.tempo } : {}) }, (t) =>
      t ? t.replace(/\.md$/, '') : undefined,
    );
    if (!c) throw new Error('That clock can’t be read.');
    if (!(await clocks.choose(c, 'agent'))) throw new Error('Not sent: the person’s allowance for an agent doesn’t reach a clock sent to a device (Settings → Devices).');
    return said(`${c.leader === COMPUTER ? 'This computer' : (devicePage(c.leader)?.title ?? c.leader)} leads${c.followers.length ? `, ${c.followers.length} following` : ''}.`, {
      clock: c,
    });
  },
};

const clockRun: AgentTool = {
  name: 'clock_run',
  title: 'Run or stop the clock',
  description:
    'Runs this computer’s own clock, as the app’s one playback the person sees in the bar (`run: true`): from the top, sending its followers Start (`from: "top"`, the default), or from where it last stopped, sending Song Position and Continue (`from: "place"`); a follower plugged in while it runs picks up on the next sixteenth. `tempo` moves it, at once where it runs. `run: false` stops what plays, sending Stop, its place kept. This computer must lead, with a follower plugged in.',
  input: {
    type: 'object',
    properties: {
      run: { type: 'boolean', description: 'true runs the clock, false stops it' },
      from: { type: 'string', enum: ['top', 'place'], description: 'Where a run begins: the top (Start) or where it stopped (Song Position and Continue)' },
      tempo: { type: 'number', description: `Quarter notes a minute, ${TEMPO_RANGE.lo} to ${TEMPO_RANGE.hi}; else the clock's` },
    },
    required: ['run'],
    additionalProperties: false,
  },
  run: (args) => {
    open();
    if (!args.run) {
      clocks.halt();
      playback.stop();
      return said(`Stopped: Stop sent to the clock’s followers, its place kept at sixteenth ${clocks.own.place}.`, { place: clocks.own.place });
    }
    if (verdictFor('agent', CLOCK_IMPACT) !== 'do') throw new Error('Not sent: the person’s allowance for an agent doesn’t reach a clock sent to a device (Settings → Devices).');
    if (typeof args.tempo === 'number') {
      if (args.tempo < TEMPO_RANGE.lo || args.tempo > TEMPO_RANGE.hi) throw new Error(`tempo is a number from ${TEMPO_RANGE.lo} to ${TEMPO_RANGE.hi}.`);
      clocks.setTempo(args.tempo);
    }
    if (!clocks.runs() && !clocks.begin(args.from === 'place' ? 'place' : 'top', 'agent'))
      throw new Error('Nothing to send to: clock_set this computer as leader, with a follower that is plugged in.');
    return said(`The clock runs at ${clocks.run?.bpm ?? clocks.own.bpm} BPM, sent to ${clocks.run?.to.length ?? 0} device${clocks.run?.to.length === 1 ? '' : 's'}.`, {
      run: clocks.run,
    });
  },
};

export const agentClock: readonly AgentTool[] = [clockRead, clockSet, clockRun];
