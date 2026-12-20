// A play's outputs (decision 186, played from decision 185's step 7): what it plays on this computer heard on the audio
// interface it names while it plays, in place of the output chosen for the app, and back to it when it stops. `computer`
// is the app's own choice. Everything this computer plays goes through one context, so a play is heard on one output: the
// first of its outputs that is here; a submix for each is the owner's follow-up.
import type { DevicePage } from '../core';
import { devices } from './devices.svelte';
import { output } from './output.svelte';
import { pageNamed } from './remotes.svelte';

/** This computer's own, among a play's outputs. */
export const OWN_OUTPUT = 'computer';

/** The interfaces a play may be heard on: each device page plugged in as an audio interface with an output, by title. */
export function playOutputs(): { readonly name: string; readonly title: string; readonly label: string }[] {
  return devices
    .pages()
    .flatMap((page) => {
      const out = devices.audioFor(page)?.output;
      return out ? [{ name: page.name, title: page.title, label: out.label }] : [];
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

/** A play's outputs taken as it starts: its sound sent to the first that is here; a stop that sends it back. */
export async function heardOn(outputs: readonly string[], warn: (words: string) => void): Promise<(() => void) | null> {
  if (!outputs.length) return null;
  const titleOf = (n: string) => (n === OWN_OUTPUT ? 'this computer’s output' : (pageNamed(n)?.title ?? n));
  if (!output.choosable) {
    if (outputs.some((o) => o !== OWN_OUTPUT)) warn('This browser can’t choose where it plays: heard on the system’s output.');
    return null;
  }
  const here = outputs.find((o) => {
    if (o === OWN_OUTPUT) return true;
    const page = pageNamed(o);
    return page?.kind === 'device' && !!devices.audioFor(page as DevicePage)?.output;
  });
  if (!here) {
    warn(`${outputs.map(titleOf).join(', ')} not plugged in: heard on this computer’s output.`);
    return null;
  }
  const at = outputs.indexOf(here);
  if (at > 0) warn(`${outputs.slice(0, at).map(titleOf).join(', ')} not plugged in: heard on ${titleOf(here)}.`);
  if (at < outputs.length - 1) warn(`Heard on ${titleOf(here)} alone: a play is heard on one output for now.`);
  if (here === OWN_OUTPUT) return null;
  const label = devices.audioFor(pageNamed(here) as DevicePage)!.output!.label;
  await output.hold(label);
  return () => void (output.held === label && output.hold(null));
}
