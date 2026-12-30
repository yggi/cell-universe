/**
 * What a play's graph is made of, as the stage has it (decisions 189 and 193): its score, its parts each with where its
 * notes come from, its processors, voices and effects, its groups, its mix, its main chain and what its parts share by
 * sends. `playGraphOf` says it as the one graph (decision 207), `treeOf` as a tree of groups. Pure.
 */
/** What readiness says of a feature, a voice or a source, where it is not clear (decision 089's wheel): its verdict and why. */
export interface Ready {
  readonly verdict?: 'look' | 'warn';
  readonly says?: string;
}

/** What a row sets on its own part: a knob about a centre, in the feature's own numbers. */
export interface GraphKnob {
  readonly value: number;
  readonly lo: number;
  readonly hi: number;
  /** Where a double click puts it back. */
  readonly rest: number;
  /** What it reads as (`+5`). */
  readonly words: string;
}

/** A feature on the graph: a processor's page (or an engine's feature) and its title. */
export interface GraphFeature extends Ready {
  readonly name: string;
  readonly title: string;
  /** A line on how it is set here (Transpose's interval). */
  readonly sub?: string;
  /** Whether it is the page the stage stands on: lit and locked, as on the table. */
  readonly subject?: boolean;
  /** One of the play's own: what it sets on each part, by part, a knob a row. */
  readonly knobs?: Readonly<Record<string, GraphKnob>>;
}

/** An instrument a part plays on: its title and a line on it; a device's voices gather on one node, by `device`. */
export interface GraphVoice extends Ready {
  readonly title: string;
  readonly sub?: string;
  /** The page this voice is of, where it is one: its link. */
  readonly page?: string;
  /** The device page it is a voice of: every part that plays that device meets on one node, a row a voice. */
  readonly device?: string;
  readonly deviceTitle?: string;
  /** Whether it is heard through this computer (cells or this browser), so into its audio and the mix; a device's own mix is its own. */
  readonly heard: boolean;
  /** Whether it is the instrument the page it stands on chooses: lit and locked. */
  readonly subject?: boolean;
  /** Its key for the one who drew the graph (a voicing's place): a ✕ names it. */
  readonly key?: string;
  /** A device's: where its sound comes back, in words (`back on the Scarlett 2i2`), from the setup's routes. */
  readonly back?: string;
}

/** What plays a part beside where its notes come from (decision 202): a controller, by its page, or this computer's keys. One that plays several parts is one node. */
export interface GraphInput extends Ready {
  readonly id: string;
  readonly title: string;
  readonly sub?: string;
  readonly page?: string;
}

/** A part as the graph takes it: a score's, a live one or an audio one. */
export interface GraphPart {
  readonly id: string;
  readonly label: string;
  readonly colour: string;
  /** Where its notes or its sound come from: a part of the score (a row on the score's node, through the play's own events), a live source, a recording or an input. */
  readonly from:
    { readonly kind: 'score'; readonly note?: string } | ({ readonly kind: 'live' | 'audio'; readonly title: string; readonly sub?: string; readonly page?: string } & Ready);
  /** The controllers played into it beside that, each into its own events, past the score's split and the play's events. */
  readonly inputs?: readonly GraphInput[];
  readonly events: readonly GraphFeature[];
  readonly voices: readonly GraphVoice[];
  /** Whether its notes are split over its voices, each a part of them (decision 193 step 5), not copied to each. */
  readonly split?: boolean;
  /** Its processors of audio, after its voices (the part's, as the table keeps them). */
  readonly audio: readonly GraphFeature[];
  /** Its strip, where it is mixed here. */
  readonly strip?: {
    /** None where it isn't known: `note` says so in its place. */
    readonly level?: number;
    readonly mute?: boolean;
    readonly solo?: boolean;
    readonly note?: string;
  };
}

/** Parts mixed among themselves before the mixer (decision 193 step 5): a drum bus, its processors of audio, its strip. */
export interface GraphGroup {
  readonly id: string;
  readonly label: string;
  readonly colour: string;
  /** Its parts, and the groups in it, by id. */
  readonly parts: readonly string[];
  readonly audio: readonly GraphFeature[];
  readonly strip: { readonly level: number; readonly mute?: boolean; readonly solo?: boolean };
}

export interface StageGraphIn {
  /** The score, where the play has one: its title and a line on it. */
  readonly score?: { readonly title: string; readonly sub?: string; readonly page?: string; readonly subject?: boolean };
  /** The play's own processors of events, on every part of the score before its own (decision 186). */
  readonly every: readonly GraphFeature[];
  readonly parts: readonly GraphPart[];
  /** Its parts mixed in groups of their own. */
  readonly groups?: readonly GraphGroup[];
  /** Whether it has a mix of its own (a setup's live parts haven't: their main chain is a block of its own). */
  readonly mixed: boolean;
  readonly main: readonly GraphFeature[];
  /** Effects its strips share by sends (decision 197), each with how much every part sends it, by part; what they give comes back into the mixer. */
  readonly sends?: readonly (GraphFeature & { readonly rows?: readonly { readonly part: string; readonly level: number }[] })[];
  /** Where it is heard, in words to follow `out ·`: an interface's title, or the app's output. */
  readonly output?: string;
  /** The interface it is heard on, by its page, where it is one: the output's node its link. */
  readonly outputPage?: string;
}

/** A place in one of the play's chains: what a "+" on a wire inserts at, what a node's ✕ takes off (decision 189 step 3). */
export interface ChainPlace {
  /** The play's own events, a part's events, a part's audio, a group's audio, a shared effect's, the main chain. */
  readonly chain: 'every' | 'events' | 'audio' | 'group' | 'effect' | 'main';
  /** The part it is of, for a part's chain; the group, for a group's. */
  readonly part?: string;
  /** Its place among the chain's features: where an insert goes, which feature a ✕ takes off. */
  readonly index: number;
}

export type NodeKind = 'score' | 'arrange' | 'source' | 'every' | 'events' | 'instrument' | 'device' | 'audio' | 'bus' | 'mix' | 'main' | 'output';
