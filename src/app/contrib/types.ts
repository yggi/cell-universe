// What the app is made of (decision 034): subjects, and what providers offer for them. A subject is what the person is
// at (the library, a view, a page, a tag); a provider declares the actions it offers and the sections it shows for a
// kind of subject, and when; the shell asks for all of them where they go (the view's head, the context, the palette)
// and places each where its rank says. Nothing in the shell names a provider.
import type { AuditionTarget } from '../auditions.svelte';
import type { Component } from 'svelte';
import type {
  CheckMode,
  CheckResult,
  CheckTier,
  DevicePage,
  DeviceStageKnows,
  EditPage,
  NodeAt,
  LibraryPage,
  ReadyLine,
  Role,
  Schema,
  Setting,
  SetupPage,
  TierText,
} from '../../core';
import type { Place } from '../device/place.svelte';
import type { SetupShape } from '../setups.svelte';
import type { View } from '../route.svelte';
import type { PageKind } from '../kinds';
import type { IconName } from '../icons';
import type { Folder } from '../folders.svelte';
import type { Tone } from '@yggi/cell-ui/ui';

export type Subject =
  | { readonly type: 'library' }
  | { readonly type: 'view'; readonly view: View }
  | { readonly type: 'page'; readonly page: LibraryPage }
  | { readonly type: 'tag'; readonly tag: string }
  /** A folder of the library, the pages kept in it and below it (decision 108). */
  | { readonly type: 'folder'; readonly folder: Folder }
  /** Ticked pages, and the page they were ticked in when it holds them (a crate). */
  | { readonly type: 'pages'; readonly pages: readonly LibraryPage[]; readonly in?: LibraryPage };
export type SubjectType = Subject['type'];
export type SubjectOf<T extends SubjectType> = Extract<Subject, { type: T }>;

/** Where an action stands in a bar: `primary` filled and first, `shown` beside it, `more` behind the ⋯ menu. */
export type Rank = 'primary' | 'shown' | 'more';

export interface Action<T extends SubjectType = SubjectType> {
  readonly id: string;
  readonly label: string;
  /** Its icon, before the label (icons.ts). */
  readonly icon?: IconName;
  readonly hint?: string;
  readonly on: T;
  /** Whether it is offered for this subject; absent: always. */
  readonly when?: (s: SubjectOf<T>) => boolean;
  /** Offered in these views' heads too; a library action is in the palette everywhere. */
  readonly views?: readonly View[];
  readonly rank?: Rank;
  readonly danger?: boolean;
  /** Left enabled while the library is busy (it changes nothing in it). */
  readonly idle?: boolean;
  /** A key that runs it, where the subject is (`F2`). */
  readonly key?: string;
  /** Offered on a remote repository's page too, which is read-only (decision 040): it changes nothing in the page. */
  readonly remote?: boolean;
  /** Offered on a device's Do page too, in this group (decision 091). */
  readonly do?: DoGroup;
  /** The device's roles it serves (decision 130): a role's card on the device's page offers it. */
  readonly roles?: readonly Role[];
  readonly run: (s: SubjectOf<T>) => unknown;
}

/** A block of the context pane for a kind of subject: a component given the subject, or a few lines of text. */
export interface Section<T extends SubjectType = SubjectType> {
  readonly id: string;
  readonly title: string | ((s: SubjectOf<T>) => string);
  readonly on: T;
  readonly when?: (s: SubjectOf<T>) => boolean;
  readonly views?: readonly View[];
  /** Lower first. */
  readonly order?: number;
  readonly component?: Component<{ subject: SubjectOf<T> }>;
  /** Lines of text, `code` in backticks; or made from the subject (a view's kinds said, #229). */
  readonly text?: readonly string[] | ((s: SubjectOf<T>) => readonly string[]);
  /** Shown for a remote repository's page too (decision 040): it edits nothing. */
  readonly remote?: boolean;
  /** What it holds in a line, said while it is folded (decision 174). */
  readonly summary?: (s: SubjectOf<T>) => string | undefined;
  /** Folded until opened; then as the person left it, in this browser. */
  readonly folded?: boolean;
}

/** A page's sides (decision 087): on it, for it, done with it; each a page of its own under the page (decision 091). */
export type Side = 'on' | 'for' | 'do';

/**
 * What is done with a device, grouped (decision 091): played or set live, a sound edited, something made for it, what it
 * holds kept and given back, its firmware, and how it is reached and named.
 */
export type DoGroup = 'control' | 'edit' | 'manage';

/**
 * The Do side's groups (decision 091), by when they are safe: Use (its id `control`, #229) while performing, Edit while preparing, Manage
 * never in front of an audience.
 */
export const DO_GROUPS: readonly { readonly id: DoGroup; readonly label: string; readonly icon: IconName; readonly hint: string; readonly when: string }[] = [
  { id: 'control', label: 'Play', icon: 'play', hint: 'play it, mix it, its effects', when: 'performance tools, while it is connected' },
  { id: 'edit', label: 'Edit', icon: 'edit', hint: 'its samples and voices, packs and patches', when: 'preparation, offline too; careful while performing' },
  { id: 'manage', label: 'Manage', icon: 'settings', hint: 'backup and restore, firmware, its modes', when: 'not in front of an audience' },
];

/** The sub-pages of several sections (decision 215): Edit's, by what each changes, and this computer's MIDI. */
export type SubPageId = EditPage | 'midi';

/** What a block of a device's Do side is (decision 091): a page of its own under the device's Do, in its group, or a section of one. */
export interface Doing<T extends SubjectType = SubjectType> {
  readonly group: DoGroup;
  /** The sub-page it is a section of, among others there (decision 215); none for one with a sub-page of its own. */
  readonly page?: SubPageId;
  readonly label: string;
  readonly icon?: IconName;
  /** A line on the Do page: how it stands now. */
  readonly brief?: (s: SubjectOf<T>) => string | undefined;
  /** The device's roles it serves (decision 130): a role's card on the device's page offers it, its tab names them. */
  readonly roles?: readonly Role[];
}

/**
 * A block of a subject's body (decision 037), as SilverBullet's widgets: what a page shows in the centre, declared for
 * the pages it fits. All that fit are shown, in order; one that `replaces` another stands in for it (a driver's panel for
 * the generic slots). A component is given the subject, or what `props` makes of it; or a line of text.
 */
export interface Block<T extends SubjectType = SubjectType> {
  readonly id: string;
  readonly on: T;
  readonly when?: (s: SubjectOf<T>) => boolean;
  /** Lower first. */
  readonly order?: number;
  readonly replaces?: string;
  /**
   * Which side of a page it stands on, a device's (decision 087): what is on it, what is for it, or what is done with it.
   * A page whose blocks name sides shows one side at a time under those that name none.
   */
  readonly side?: Side;
  /** On the Do side, what it is: each such block a page of its own (decision 091). */
  readonly do?: Doing<T>;
  /**
   * The view of a tool its device's driver declares, by id (decision 146): shown only where the page's driver has the tool
   * (and the device is there, where the tool needs it), its words, group and roles the driver's where `do` gives none.
   */
  readonly tool?: string;
  /** On the Do side, its page as blocks (decision 221): what is drawn until the person keeps a text of their own. */
  readonly laid?: (s: SubjectOf<T>) => TierText;
  readonly component?: Component<any>;
  readonly props?: (s: SubjectOf<T>) => Record<string, unknown>;
  readonly text?: string | ((s: SubjectOf<T>) => string);
}

/** One thing a subject says at a glance (decision 158): a cell of its card, and on its line where `brief`. */
export interface GlanceCell {
  readonly label: string;
  readonly value: string;
  /** A line under the value: where it came from, how it stands. */
  readonly says?: string;
  readonly href?: string;
  /** It wants a look, or is wrong. */
  readonly tone?: 'look' | 'warn';
  /** Said on its line too, while folded. */
  readonly brief?: boolean;
}

/**
 * What a subject says at a glance (decision 158), declared as its blocks are (decision 037): a device's line and its card
 * on the devices view take these in place of its blocks drawn small. One that `replaces` another stands in for it (a
 * driver's synths for the generic slots).
 */
export interface Glance<T extends SubjectType = SubjectType> {
  readonly id: string;
  readonly on: T;
  readonly when?: (s: SubjectOf<T>) => boolean;
  /** Lower first. */
  readonly order?: number;
  readonly replaces?: string;
  readonly cells: (s: SubjectOf<T>) => readonly GlanceCell[];
}

/**
 * What a subject takes when pages are dropped on it (decision 038): a crate takes pages as members, a tag puts itself on
 * them. Wherever the subject is drawn as a target (the tree, a view's head), a drop asks these; the first that takes the
 * pages runs.
 */
export interface Take<T extends SubjectType = SubjectType> {
  readonly id: string;
  readonly on: T;
  /** Whether this subject takes drops at all: asked while dragging, before what is carried can be read. */
  readonly when?: (s: SubjectOf<T>) => boolean;
  /** Whether it takes these pages. */
  readonly takes?: (s: SubjectOf<T>, pages: readonly LibraryPage[]) => boolean;
  /** What a drop here does, said while dragging over it: "Put in Favourites". */
  readonly label: (s: SubjectOf<T>) => string;
  readonly run: (s: SubjectOf<T>, pages: readonly LibraryPage[]) => unknown;
}

/**
 * What a view shows (decision 042): the component the shell draws for it, and how it meets the address. A view whose
 * screen `owns` its address's page reads it itself (a tag's name, the composer's); otherwise an open page is drawn as
 * a page. A screen `early` is drawn before the library opens (Import, Record). One that `holds` pages lists them under
 * its head in the tree.
 */
export interface Screen {
  readonly view: View;
  readonly component: Component<any>;
  readonly props?: Record<string, unknown>;
  readonly owns?: boolean;
  readonly early?: boolean;
  readonly holds?: (p: LibraryPage) => boolean;
  /** Its sign in the tree, an icon's name. */
  readonly icon?: IconName;
  /** It fills the view, the whole of it on one screen, scrolling nowhere but inside its parts (decision 089). */
  readonly full?: boolean;
}

/**
 * A group of the Settings view (decision 050): its settings are those declared with its id; a component draws what is
 * kept by a store of its own (the audio output, light or dark).
 */
export interface SettingGroup {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  /** Lower first. */
  readonly order?: number;
  readonly component?: Component<any>;
}

/** An action or a section for one kind of subject or another. */
export type AnyAction = { [T in SubjectType]: Action<T> }[SubjectType];
export type AnySection = { [T in SubjectType]: Section<T> }[SubjectType];
export type AnyBlock = { [T in SubjectType]: Block<T> }[SubjectType];
export type AnyTake = { [T in SubjectType]: Take<T> }[SubjectType];
export type AnyGlance = { [T in SubjectType]: Glance<T> }[SubjectType];

/**
 * What a driver brings to the nodes of its devices' stage (decision 200) that its declaration can't say, because it is on
 * the unit: what is followed while the stage is shown, what a node says and shows on its card, and what it adds to the
 * face under the graph, below the parameters the stage names.
 */
export interface StageNodes {
  readonly when: (page: DevicePage) => boolean;
  /** Followed while the stage is shown, `parts` those there now; stopped by what it returns. */
  readonly watch?: (page: DevicePage, parts: () => readonly string[]) => () => void;
  readonly knows?: (page: DevicePage) => Pick<DeviceStageKnows, 'programs' | 'processors' | 'voices' | 'effects'> & {
    /** Parameters' values it was told otherwise than by the parameter itself, by id: a program chosen by its message. */
    readonly told?: Readonly<Record<string, number>>;
  };
  /** Whether anything of it runs by a clock now, whoever started it. */
  readonly running?: (page: DevicePage) => boolean;
  /** What it shows in a column of its own at a place (a sequence's steps). */
  readonly glance?: Component<{ page: DevicePage; at: NodeAt; column: string }>;
  /** What it adds under what is set at a place. */
  readonly face?: Component<{ page: DevicePage; at: NodeAt }>;
}

/** What one provider offers. */
export interface Provider {
  readonly id: string;
  readonly actions?: readonly AnyAction[];
  readonly sections?: readonly AnySection[];
  readonly columns?: readonly Column[];
  readonly blocks?: readonly AnyBlock[];
  readonly stageNodes?: StageNodes;
  /** What a subject says at a glance (decision 158). */
  readonly glances?: readonly AnyGlance[];
  readonly takes?: readonly AnyTake[];
  readonly screens?: readonly Screen[];
  /** Settings, each shown in its group of the Settings view (decision 050). */
  readonly settings?: readonly Setting[];
  readonly settingGroups?: readonly SettingGroup[];
  /** Where an audition may play, now (decision 052): cells' instruments always, a device's synths while it is online. */
  readonly auditionTargets?: () => readonly AuditionTarget[];
  /** How an instrument's page plays it (decision 123): its preconditions, their fixes, and its keys once they hold. */
  readonly playables?: (page: LibraryPage) => Playable | undefined;
  /** What an agent may do here, through the bridge (decision 057). */
  readonly agentTools?: readonly AgentTool[];
  /** The fenced blocks a page's notes draw (decision 089): ` ```query `, ` ```setup `, … */
  readonly fences?: readonly Fence[];
  /** How things stand, now (decision 089): each a lamp of the annunciator, a gauge, a line of the system tab. */
  readonly lamps?: () => readonly Lamp[];
  /** What asks for attention, as conditions that hold now (decision 175): each begun and ended a moment of its own. */
  readonly attention?: () => readonly Attention[];
  /** The layouts a page names in its frontmatter's `layout:` (decision 089). */
  readonly layouts?: readonly Layout[];
  readonly flows?: readonly FlowLayout[];
  /** What can be checked, each in a tier, evaluated, captured and verified (decision 109). */
  readonly checks?: readonly Check[];
}

/**
 * An instrument played from its page (decisions 123 and 125): its preconditions as lines, each fix run by its id, and
 * once every line is clear, its keys between two notes, where they play by hand (notes sent as MIDI bytes; none yet
 * where only their auto-play sounds) and the voice their auto-play performs on, this instrument alone.
 */
export interface Playable {
  readonly lines: readonly ReadyLine[];
  readonly fix: (id: string) => unknown;
  readonly keys?: {
    readonly low: number;
    readonly high: number;
    readonly label: string;
    readonly send?: (data: readonly number[]) => void;
    /** Drums' pads, each its note, drawn as pads in place of keys (a device's voice of drums). */
    readonly pads?: readonly { readonly key: number; readonly label: string; readonly name?: string }[];
  };
  readonly voice?: AuditionTarget;
  /** What it is played as, where it has a choice (a device's voices, decision 130): drawn above its keys. */
  readonly choices?: {
    readonly label: string;
    readonly options: readonly { readonly value: string; readonly label: string }[];
    readonly value: string;
    readonly choose: (value: string) => void;
    /** Drawn as a list, not side by side: many to choose from, or long names. */
    readonly list?: boolean;
  };
  /** A device's part played now, and one chosen by its part's id: what its graph and its keys agree on (decision 214). */
  readonly parts?: { readonly now: string; readonly choose: (part: string) => void };
}

/** What the Checks page checks (decision 109): a setup, its page where it has one, else what is plugged in now. */
export interface CheckScope {
  readonly setup: SetupShape;
  readonly page?: SetupPage | undefined;
}

/** One thing a check is run on in a scope: the setup itself, or each of its devices; a row of the Checks page. */
export interface CheckTarget {
  readonly key: string;
  readonly label: string;
  /** Where it is in the app: its page. */
  readonly href?: string;
  /** Run only when asked, row by row: left out of Evaluate all (a known device's probe, decision 158). */
  readonly onDemand?: boolean;
}

/** What a capture kept: when, in a line, and where (the setup's page, this browser, pages of their own). */
export interface Captured {
  readonly at?: string;
  readonly says: string;
  readonly where: string;
  readonly href?: string;
  /** Kept in this browser alone, before captures were pages (decision 111): forgettable, and keepable as a page. */
  readonly local?: boolean;
}

/** One thing a capture would change from what is kept, in words (decision 111). */
export interface Pending {
  readonly key: string;
  readonly label: string;
  readonly from: string;
  readonly to: string;
}

/** A mode a check offers: its word on the button, why it can't run now (a sentence), and what running it does. */
export interface CheckRun {
  readonly label?: string | ((s: CheckScope, t: CheckTarget) => string);
  readonly blocked?: (s: CheckScope, t: CheckTarget) => string | undefined;
  /** What running it does; none where its result is read as it stands and there is nothing to run. */
  readonly run?: (s: CheckScope, t: CheckTarget) => unknown;
}

/**
 * Something that can be checked (decision 109), declared by a provider as a block is: its tier, the targets it runs
 * on in a scope, the modes it offers, and how it stands (its last result for the mode shown, whether it runs, how far
 * along, its error, what it kept). The Checks page draws every check the same way and names none; `detail` draws what
 * one wants beside its result (its options, what it found), given the scope and the target.
 */
export interface Check {
  readonly id: string;
  readonly tier: CheckTier;
  readonly label: string;
  /** What it does, in a line. */
  readonly about?: string;
  /** Lower first, within its tier. */
  readonly order?: number;
  readonly targets: (s: CheckScope) => readonly CheckTarget[];
  readonly modes: Partial<Readonly<Record<CheckMode, CheckRun>>>;
  /** How it stands for the mode shown: the last run's result where one is kept, or one read now. */
  readonly result: (s: CheckScope, t: CheckTarget, mode: CheckMode) => CheckResult | null | undefined;
  readonly running?: (s: CheckScope, t: CheckTarget) => boolean;
  readonly progress?: (s: CheckScope, t: CheckTarget) => { readonly says: string; readonly n: number; readonly of: number } | null | undefined;
  readonly error?: (s: CheckScope, t: CheckTarget) => string | undefined;
  readonly stop?: () => void;
  readonly captured?: (s: CheckScope, t: CheckTarget) => Captured | undefined;
  /** What a capture would change from what is kept, shown before it is kept (decision 111); none where it would keep nothing. */
  readonly pending?: (s: CheckScope, t: CheckTarget) => readonly Pending[] | undefined;
  /** What it kept forgotten, where it is this browser's to forget. */
  readonly forget?: (s: CheckScope, t: CheckTarget) => unknown;
  /** About how long a mode takes, ms, where it is long enough to say. */
  readonly estimateMs?: (s: CheckScope, t: CheckTarget, mode: CheckMode) => number | undefined;
  readonly detail?: Component<{ scope: CheckScope; target: CheckTarget; mode: CheckMode }>;
}

/**
 * A fenced block of a page's notes (decision 089), drawn by its component, given the block's text, its arguments (the
 * words after the fence's name), which of its name's blocks it is, the page and whether the page is the person's. A
 * block drawn in a layout's area is told so (`fill`), and fills the box it is given rather than its own height.
 */
export interface Fence {
  readonly name: string;
  readonly component?: Component<FenceProps>;
  /**
   * Of a device (decision 221): given the device its lines name (`device: [[devices/attic]]`), else the one whose page it
   * stands on, with what the blocks of that device beside it share.
   */
  readonly device?: Component<DeviceFenceProps>;
}
export interface DeviceFenceProps {
  readonly page: DevicePage;
  /** Its lines, each `key: value`. */
  readonly says: Readonly<Record<string, string>>;
  /** What is pressed on that device here, one for every block of it on the page. */
  readonly place: Place;
  /** The blocks of that device on this page, each `fence:of` with what it draws. */
  readonly beside: ReadonlySet<string>;
  /** Whether it is all the page holds, so it fills it. */
  readonly alone: boolean;
}
export interface FenceProps {
  readonly text: string;
  readonly args: Readonly<Record<string, string>>;
  readonly k: number;
  readonly page?: LibraryPage | undefined;
  readonly mine?: boolean;
  readonly fill?: boolean;
}

/**
 * How one thing stands (decision 089), as a lamp says it: grey while all is as it should be, the hairline while it is
 * working or live, amber to look at, red to warn; off while there is nothing to say. Its label is a word or two in
 * capitals, its value a few characters, `says` the sentence a reader (and the agent) is given; a gauge draws the same
 * reading larger, with its unit, its detail and its level from 0 to 1.
 */
export type LampState = 'off' | 'normal' | 'working' | 'live' | 'look' | 'warn';
/** A lamp's state as cell-ui's faces take it: one `Tone`, and working as `busy` on it (cell-ui decision 014). */
export const lampFace = (state: LampState): { readonly tone: Tone; readonly busy: boolean } => ({
  tone: state === 'normal' || state === 'working' ? 'on' : state,
  busy: state === 'working',
});
export interface Lamp {
  readonly id: string;
  readonly label: string;
  readonly state: LampState;
  readonly says: string;
  readonly value?: string;
  readonly unit?: string;
  readonly detail?: string;
  readonly level?: number;
  /** Where to go about it: an address in the app. */
  readonly href?: string;
  /** Or what opens it: a tab of the side pane. */
  readonly open?: () => void;
  /** A beat's length in milliseconds, while it is live on one. */
  readonly beat?: number;
  /** Lower first. */
  readonly order?: number;
  /** Its icon, chosen by how it stands where that says more (playing, paused) (decision 174). */
  readonly icon?: IconName;
  /**
   * The status grid's section it stands in (decision 174): what things are doing (`use`, decision 139's state), how they
   * are set up (`edit`), what they are (`manage`), and what the library holds (`library`, the options).
   */
  readonly group?: LampGroup;
  /** What can be done from it, beside going to it: the first its quick action, the rest behind ⋯. */
  readonly actions?: readonly LampAction[];
}

/**
 * A condition that holds now and may ask for attention (decision 175): a device online, the clock running, a device
 * the setup needs not here, a page that can't be read. While it holds it is lasting (`look` and `warn` stay until it
 * ends; `live` is activity); as it begins and as it ends it is a moment, said in its own words for 8 s and kept in the
 * History. It names what it is about (a page's name) and the domain it stands in: `status`, where we are (the setup,
 * devices, the clock, what runs), or `options`, what we have (the library).
 */
export interface Attention {
  /** Stable while it holds: its kind and its subject (`online:devices/ct`). */
  readonly key: string;
  readonly subject?: string;
  readonly domain: 'status' | 'options';
  readonly tone: 'normal' | 'live' | 'look' | 'warn';
  /** What it is while it holds. */
  readonly says: string;
  /** The moment it begins, in words; none: no moment. */
  readonly began?: string;
  /** The moment it ends, in words; none: no moment. */
  readonly ended?: string;
  /** The status grid's tile it lights. */
  readonly lamp?: string;
  /** The role of its subject's device it is about, whose column it lights on the device's page (decision 177). */
  readonly role?: Role;
}

export type LampGroup = 'use' | 'edit' | 'manage' | 'library';

/** A thing done from a lamp's tile: a word, an icon, and what it runs or where it goes. */
export interface LampAction {
  readonly label: string;
  readonly icon?: IconName;
  readonly run?: () => unknown;
  readonly href?: string;
}

/**
 * A layout (decision 089): a page's blocks placed in named areas of a grid, as CSS names them; on a narrow screen the
 * areas stacked in `stack`'s order. A block names its area by its fence's `area=` argument.
 */
export interface Layout {
  readonly name: string;
  readonly areas: readonly string[];
  readonly columns: string;
  readonly rows: string;
  readonly stack: readonly string[];
  /** An area's old names, read as its own: a page written before a rename still places its blocks (decision 138). */
  readonly aliases?: Readonly<Record<string, string>>;
}

/** A layout with no areas (decision 221): its blocks beside each other as many as fit, one whose area is `wide` a row of its own, `bare` one with no card. */
export interface FlowLayout {
  readonly name: string;
  /** The least a block is wide. */
  readonly least: string;
  /** Each block in a card of its own. */
  readonly cards?: boolean;
  readonly label: string;
}

/**
 * A tool an agent calls through the bridge (decision 057): its name, what it does in words the agent reads, its input's
 * JSON Schema, whether it only reads, and what it runs, given arguments that fit the schema; it answers in text, a line
 * a person would read and the data as JSON (core's `said`), or throws what went wrong. A tool that changes the library
 * goes through the session with an Undo, and one that changes a device asks first, as the person's own actions do.
 */
export interface AgentTool {
  readonly name: string;
  readonly title?: string;
  readonly description: string;
  readonly input: Schema;
  readonly readOnly?: boolean;
  /** `working` tells the agent's client how far a long call got (a sequence's step), and keeps the bridge waiting. */
  readonly run: (args: Readonly<Record<string, unknown>>, working: (text: string) => void) => string | Promise<string>;
}

/** Typed declarations: an action or a section for one kind of subject, its subject typed by `on`. */
export const action = <T extends SubjectType>(a: Action<T>): AnyAction => a as unknown as AnyAction;
export const section = <T extends SubjectType>(s: Section<T>): AnySection => s as unknown as AnySection;
export const block = <T extends SubjectType>(b: Block<T>): AnyBlock => b as unknown as AnyBlock;
export const take = <T extends SubjectType>(t: Take<T>): AnyTake => t as unknown as AnyTake;
export const glance = <T extends SubjectType>(g: Glance<T>): AnyGlance => g as unknown as AnyGlance;

/** A column of a table of pages, and a field a query can name (decision 035): its value for a page, how it is shown. */
export interface Column {
  readonly id: string;
  readonly label: string;
  readonly value: (p: LibraryPage) => string | number | readonly string[] | undefined;
  readonly show?: (p: LibraryPage) => string;
  /** The value in a word or two where it stands alone, unlabelled: on a pill, a card or a page's head (`44.1 kHz`, `mono`). */
  readonly brief?: (p: LibraryPage) => string | undefined;
  readonly num?: boolean;
  /** Shown by default in the table of these kinds; `mixed` in a table of more than one. */
  readonly for?: readonly (PageKind | 'mixed')[];
  /** Left to right, lower first. */
  readonly order?: number;
  /** What gives way when the table is narrow: 2 goes first under 44rem, 3 under 60rem; absent, it stays. */
  readonly yields?: 2 | 3;
  /** Drawn as more than text: a page's tags as links, its kind as its badge. */
  readonly as?: 'tags' | 'kind';
}
