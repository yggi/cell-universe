// The app run on a setup by the person (decision 096): its clock, its patch and its live parts chosen, and the play kept
// in it started (decision 184, #350 step 8), as an audition kept in it was heard. Not on a reload: only as asked.
import type { SetupPage } from '../core';
import { notify } from './notify.svelte';
import { startSetupPlay } from './perform.svelte';
import { setups } from './setups.svelte';

export function runSetup(page: SetupPage): void {
  setups.runOn(page);
  playWith(page);
}

/** The play kept in a setup started, as the app is run on it; said, or why not. */
export function playWith(page: SetupPage): void {
  startSetupPlay(page.name).then(
    (title) => title && notify(`${page.title} runs, playing ${title}.`),
    (e: unknown) => notify(`${page.title} runs; its play didn’t start: ${e instanceof Error ? e.message : String(e)}`, 'warn'),
  );
}
