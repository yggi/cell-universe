// Where each device voice's knobs were left this visit (decisions 117 and 181), by its target's id and the knob's name:
// a slider's share, or a choice's label (a patch). Read back as its page comes back, and kept with an audition (#350 step 8).
import { choiceOf, type Choice } from '../../core/perform/performance';

export const turned = $state<Record<string, Record<string, number | string>>>({});

/** A voice's knobs as turned and its choices as picked, as a voicing holds them; none where nothing was. */
export function turnedOf(target: string): { readonly knobs?: Record<string, number>; readonly chosen?: Record<string, Choice> } {
  const all = Object.entries(turned[target] ?? {});
  const knobs = Object.fromEntries(all.filter((e): e is [string, number] => typeof e[1] === 'number'));
  const chosen = Object.fromEntries(all.filter((e): e is [string, string] => typeof e[1] === 'string').map(([k, v]) => [k, choiceOf(v)]));
  return { ...(Object.keys(knobs).length ? { knobs } : {}), ...(Object.keys(chosen).length ? { chosen } : {}) };
}
