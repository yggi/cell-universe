// A failure never passes silently (decision 081, after cell-universe#60, where two ports of one name crashed the Devices
// view and the MIDI tab with nothing said): a view that fails, an error nothing caught and a promise nobody awaited each
// raise an error notice and a line among the problems the system tab lists, the same failure once in a few seconds.
import { notify } from './notify.svelte';
import { session } from './session.svelte';

const QUIET_MS = 5000;
const raised = new Map<string, number>();

/** What an error says, in a line. */
export const errorText = (e: unknown): string => (e instanceof Error ? e.message : typeof e === 'string' ? e : String(e)).split('\n')[0]!.trim() || 'an error with no message';

/** A failure raised: an error notice and a problem, once while the same one repeats; the error itself to the console. */
export function alarm(what: string, e: unknown): void {
  console.error(e);
  const text = `${what} failed: ${errorText(e)}`;
  const now = Date.now();
  if (now - (raised.get(text) ?? -Infinity) < QUIET_MS) return;
  raised.set(text, now);
  notify(text, 'error');
  session.problems = [...session.problems, text];
}

/** Every error nothing caught and every promise rejected with nobody waiting, raised; a function that stops. */
export function watchErrors(): () => void {
  const onError = (e: ErrorEvent) => {
    // a resource that failed to load has no error, and a browser extension's noise names no file of ours
    if (!e.error && !e.message) return;
    alarm('Something', e.error ?? e.message);
  };
  const onRejection = (e: PromiseRejectionEvent) => alarm('Something', e.reason);
  addEventListener('error', onError);
  addEventListener('unhandledrejection', onRejection);
  return () => {
    removeEventListener('error', onError);
    removeEventListener('unhandledrejection', onRejection);
  };
}
