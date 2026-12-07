// An audio context sent to an output of its choice (Chrome 110 and later's `setSinkId`): one place for the shape the
// DOM's types lack yet, for the app's chosen output and a setup's tone to an interface's own.

/** An audio context as Chrome has it: it can be sent to an output of its choice, and says which. */
export type Sinkable = AudioContext & { setSinkId?(id: string): Promise<void>; readonly sinkId?: string };

/** Whether this browser can send an audio context to an output of its choice. */
export const sinkable = (): boolean => typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype;

/** Sends a context to the output of this id ('' the system's default); false where the browser can't. */
export async function sendTo(context: AudioContext, id: string): Promise<boolean> {
  const c = context as Sinkable;
  if (!c.setSinkId || c.state === 'closed') return false;
  if ((c.sinkId ?? '') !== id) await c.setSinkId(id);
  return true;
}
