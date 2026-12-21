// What asks for attention in the status and the options (decision 175): devices coming and going, a device the setup
// needs not here, a device starting or stopping its clock or its transport, the clock this computer runs, a recording
// in the background, a wire that failed its check, a chain of the computer's with a stage gone or away; in the library, a page that can't be read. Each a condition that
// holds now; the store makes its beginning and its end moments.
import { isHost, stateOf } from '../../core';
import { background } from '../background.svelte';
import { clocks } from '../clock.svelte';
import { devices } from '../devices.svelte';
import { session } from '../session.svelte';
import { setups } from '../setups.svelte';
import type { Attention, Provider } from './types';

function status(): Attention[] {
  const out: Attention[] = [];
  const expected = setups.expected();
  for (const d of devices.pages()) {
    const on = devices.online(d);
    if (on)
      out.push({
        key: `online:${d.name}`,
        subject: d.name,
        domain: 'status',
        tone: 'normal',
        says: `${d.title} is here.`,
        began: `${d.title} came online`,
        ended: `${d.title} went offline`,
        lamp: 'midi',
      });
    else if (expected.has(d.name))
      out.push({ key: `missing:${d.name}`, subject: d.name, domain: 'status', tone: 'look', says: `${d.title} is not here: the setup needs it.`, lamp: 'setup' });
    // its clock and its transport as heard on its port (decision 080)
    const id = on ? devices.foundFor(d)?.input?.id : undefined;
    const heard = id ? clocks.heard.find((h) => h.id === id) : undefined;
    if (heard?.bpm !== undefined)
      out.push({
        key: `clock-from:${d.name}`,
        subject: d.name,
        domain: 'status',
        tone: 'normal',
        says: `${d.title} sends its clock.`,
        began: `${d.title} started sending its clock`,
        ended: `${d.title} stopped sending its clock`,
        lamp: 'clock',
        role: 'sequencer',
      });
    if (heard?.running)
      out.push({
        key: `transport:${d.name}`,
        subject: d.name,
        domain: 'status',
        tone: 'live',
        says: `${d.title}'s transport runs.`,
        began: `${d.title} started (Start)`,
        ended: `${d.title} stopped (Stop)`,
        lamp: 'clock',
        role: 'sequencer',
      });
  }
  const run = clocks.run;
  if (run)
    out.push({
      key: 'clock:run',
      domain: 'status',
      tone: 'live',
      says: `The clock runs at ${run.bpm} BPM.`,
      began: `The clock started at ${run.bpm} BPM`,
      ended: 'The clock stopped',
      lamp: 'clock',
    });
  if (background.running)
    out.push({
      key: 'recording:background',
      domain: 'status',
      tone: 'live',
      says: 'A recording runs in the background.',
      began: 'A background recording started',
      ended: 'The background recording stopped',
      lamp: 'work',
    });
  // a wire of the current setup that failed its check, on the device it comes from
  const plugged = setups.plugged();
  for (const w of setups.graph(setups.current()).wires)
    if (stateOf(w, plugged, setups.checks[w.key]) === 'failed') {
      const who = isHost(w.from) ? w.to : w.from;
      out.push({
        key: `wire:${w.key}`,
        subject: who,
        domain: 'status',
        tone: 'warn',
        says: `A wire of ${setups.title(who)} failed its check.`,
        began: `A wire of ${setups.title(who)} failed`,
        ended: `A wire of ${setups.title(who)} works again`,
        lamp: 'wires',
      });
    }
  // what stands in the way of a chain the loaded setup's computer plays (decision 184, #350 step 7), on the computer
  const loaded = setups.loadedPage();
  if (loaded)
    for (const l of setups.stage(loaded).lines)
      out.push({
        key: `chain:${l.says}`,
        subject: 'computer',
        domain: 'status',
        tone: l.verdict === 'warn' ? 'warn' : 'look',
        says: `${l.says}.`,
        began: l.says,
        ended: `${l.says.split(':')[0]} plays again`,
        lamp: 'setup',
      });
  return out;
}

function options(): Attention[] {
  const pages = new Map((session.library?.problems ?? []).map((p) => [p.page, p]));
  return [...pages.values()].map((p) => ({
    key: `unread:${p.page}`,
    subject: p.page,
    domain: 'options' as const,
    tone: 'warn' as const,
    says: `${p.page} can't be read: ${p.message}`,
    began: `${p.page} can't be read`,
    ended: `${p.page} reads again`,
    lamp: 'problems',
  }));
}

export const attentionProvider: Provider = { id: 'attention', attention: () => [...status(), ...options()] };
