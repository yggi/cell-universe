// This computer's audio inputs and outputs, as a driver needs them (decision 046, cell-universe#80): listed by their
// labels, followed as they come and go, an input opened with the browser's processing off, and the microphone's
// permission. Every device-facing audio call of the app is here.
import type { AudioPort } from '../../core';

/** Whether this browser lists its audio inputs and outputs at all. */
export const listsAudio = (): boolean => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.enumerateDevices;

/** Every audio input and output the browser lists, by its id, label and kind; none where it lists none. */
export async function audioPorts(): Promise<AudioPort[]> {
  if (!listsAudio()) return [];
  return (await navigator.mediaDevices.enumerateDevices())
    .filter((d) => d.kind === 'audioinput' || d.kind === 'audiooutput')
    .map((d) => ({ id: d.deviceId, label: d.label, kind: d.kind === 'audioinput' ? 'input' : 'output' }));
}

/** Calls `then` whenever an interface comes or goes. */
export function onAudioChange(then: () => void): void {
  if (listsAudio()) navigator.mediaDevices.addEventListener?.('devicechange', then);
}

/** An audio input opened as it arrives, the browser's echo cancellation, noise suppression and gain off: an interface's, else the default. */
export function openInput(o: { readonly deviceId?: string; readonly channels?: number } = {}): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      ...(o.channels ? { channelCount: o.channels } : {}),
      ...(o.deviceId ? { deviceId: { exact: o.deviceId } } : {}),
    },
  });
}

/** The microphone's permission state, where the browser can say it. */
export async function micState(): Promise<PermissionState | undefined> {
  try {
    return (await navigator.permissions.query({ name: 'microphone' as PermissionName })).state;
  } catch {
    return undefined;
  }
}
