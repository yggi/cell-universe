// Why the browser refused the microphone, and where to allow it: Chromium answers a refusal it never asked about with
// one of three messages, and "the microphone is blocked" alone sent no one to the right setting.

/** The three refusals: the system's, the site's (by hand, or after the question was closed three times), and a closed question. */
export type Refusal = 'system' | 'site' | 'dismissed';

/**
 * The refusal, from the error's message (Chromium's "Permission denied by system", "Permission denied", "Permission
 * dismissed") and the permission's state when the browser can say it.
 */
export function refusalOf(message: string, state: PermissionState | undefined): Refusal {
  if (/by system/i.test(message)) return 'system';
  if (state === 'denied') return 'site';
  if (/dismiss/i.test(message)) return 'dismissed';
  return 'site';
}

/** What to tell someone: what refused, and where to allow it, for the host the app is served from. */
export function refusalText(r: Refusal, host: string): string {
  if (r === 'system')
    return "The system hasn't given the browser the microphone. Allow it in the system's settings for the browser (on Android: Settings, Apps, Chrome, Permissions, Microphone), then open the input again.";
  if (r === 'dismissed')
    return "The browser's question about the microphone was closed unanswered. Open the input again and allow it; after three closings Chrome stops asking for a while, and then it is allowed in the site's settings.";
  return `The microphone is blocked for ${host}, and the browser didn't ask. Every app served from ${host} shares that one setting, so a block made in another counts here too, as it does in the installed app. Allow it in the site's settings (in Chrome: the icon left of the address, or Settings, Site settings, Microphone, ${host}), then open the input again.`;
}

/** A refusal of the microphone, its text saying where to allow it. */
export class MicRefused extends Error {
  constructor(
    readonly refusal: Refusal,
    host: string,
  ) {
    super(refusalText(refusal, host));
    this.name = 'MicRefused';
  }
}

/** The microphone's permission state, where the browser can say it. */
export async function micState(): Promise<PermissionState | undefined> {
  try {
    return (await navigator.permissions.query({ name: 'microphone' as PermissionName })).state;
  } catch {
    return undefined;
  }
}
