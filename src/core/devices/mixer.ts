/**
 * A mixer as a probe sees it (decision 099): its strips, each an input jack the computer hears on a track of its USB
 * audio, its level and its sends by the ids of the controls that set them; its sends, each leaving at a jack; the values
 * that mean nothing, a level to hear a strip by and a send to probe with; and the messages that set values and recall a
 * scene. A driver declares one where its maker documents the controls (the L6max's, decision 055); nothing else of a
 * mixer is assumed. Pure.
 */

export interface MixerStrip {
  /** Its number on the mixer, from 1. */
  readonly n: number;
  readonly label: string;
  /** The jack it takes its input from, by the driver's id: the track that names it (`TrackSpec.jack`) is where it is heard. */
  readonly jack: string;
  /** The control that sets its level, and the one that mutes it, by id. */
  readonly level: string;
  readonly mute?: string;
  /** The controls that set its sends, by the send's id. */
  readonly sends: Readonly<Record<string, string>>;
}

export interface MixerSend {
  readonly id: string;
  readonly label: string;
  /** The jack it leaves the mixer at, where one does: a route from it starts there. */
  readonly jack?: string;
}

export interface MixerSpec {
  /** The part its controls are on, whose channel the person sets (decision 055). */
  readonly part: string;
  readonly strips: readonly MixerStrip[];
  readonly sends: readonly MixerSend[];
  /** A level or send that is silent, one a strip is heard at, and a send probed with: values of its controls, their curve undocumented. */
  readonly off: number;
  readonly hear: number;
  readonly probe: number;
  /** What its other controls are set to for a probe: EQ flat, pans centred, nothing muted, its effect sends off. */
  readonly neutral: Readonly<Record<string, number>>;
  /** The messages that set values by control id, on the part's channel. */
  readonly messages: (values: Readonly<Record<string, number>>, channel: number) => number[][];
  /** The message that recalls a stored scene, and the scenes' labels, where it has them. */
  readonly recall?: (scene: number, channel: number) => number[];
  readonly scenes?: readonly string[];
  /** Where this was read. */
  readonly seen: string;
}

/** The values a probe starts from: every level and send off, the rest neutral. */
export function silentValues(m: MixerSpec): Record<string, number> {
  const out: Record<string, number> = { ...m.neutral };
  for (const s of m.strips) {
    out[s.level] = m.off;
    for (const id of Object.values(s.sends)) out[id] = m.off;
  }
  return out;
}

/** Every strip's level at `hear`, its sends off: each strip heard, nothing sent anywhere. */
export function hearingValues(m: MixerSpec): Record<string, number> {
  const out = silentValues(m);
  for (const s of m.strips) out[s.level] = m.hear;
  return out;
}
