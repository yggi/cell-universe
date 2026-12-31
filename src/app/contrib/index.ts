// Every provider, and the questions the shell asks of them (decision 034): the actions for a subject, in a view's head
// and in the palette; the sections of the context. A new provider is one line here.
import { route } from '../route.svelte';
import { listed, remotes } from '../remotes.svelte';
import { DRIVER_PROVIDERS } from '../drivers';
import { bodies } from './bodies';
import { cellsProvider } from './cells';
import { repositories } from './repositories';
import { columns } from './columns';
import { screens } from './screens';
import { settingsProvider } from './settings';
import { agentProvider } from './agent';
import { impactsProvider } from './impacts';
import { deviceProvider } from './devices';
import { features } from './features';
import { fences } from './fences';
import { status } from './status';
import { attentionProvider } from './attention';
import { playProvider } from './play';
import { library } from './library';
import { page } from './page';
import { sections } from './sections';
import { seed } from './seed';
import { ticked } from './selection';
import { takes } from './takes';
import { tags } from './tags';
import { folders } from './folders';
import { checksProvider } from './checks';
import { tiersProvider } from './tiers';
import { setupsProvider } from './setups';
import { BROWSER, declareTargets, type AuditionTarget } from '../targets.svelte';
import type {
  AgentTool,
  Attention,
  AnyAction,
  AnyBlock,
  AnyGlance,
  AnySection,
  AnyTake,
  Captured,
  Check,
  CheckRun,
  CheckScope,
  CheckTarget,
  Column,
  DoGroup,
  Doing,
  Fence,
  GlanceCell,
  Lamp,
  Layout,
  Playable,
  Rank,
  Screen,
  SettingGroup,
  Side,
  Subject,
} from './types';
import { DO_GROUPS } from './types';
import type { IconName } from '../icons';
import type { DeviceTool, LibraryPage, Role, Setting } from '../../core';
import { driverFor, REMOTE_TOOL, toolsOf } from '../../core';
import { devices } from '../devices.svelte';
import { isIcon } from '../icons';
import { TIERS } from '../../core';
import { fieldOf, type Fields } from '../../core';
import type { PageKind } from '../kinds';

export const PROVIDERS = [
  library,
  page,
  deviceProvider,
  tiersProvider,
  tags,
  folders,
  checksProvider,
  features,
  sections,
  columns,
  setupsProvider,
  ticked,
  bodies,
  cellsProvider,
  repositories,
  takes,
  screens,
  seed,
  settingsProvider,
  agentProvider,
  impactsProvider,
  fences,
  status,
  attentionProvider,
  playProvider,
  ...DRIVER_PROVIDERS,
];

const ACTIONS: readonly AnyAction[] = PROVIDERS.flatMap((p) => p.actions ?? []);
const SECTIONS: readonly AnySection[] = PROVIDERS.flatMap((p) => p.sections ?? []);
const BLOCKS: readonly AnyBlock[] = PROVIDERS.flatMap((p) => p.blocks ?? []);
const TAKES: readonly AnyTake[] = PROVIDERS.flatMap((p) => p.takes ?? []);
const GLANCES: readonly AnyGlance[] = PROVIDERS.flatMap((p) => p.glances ?? []);
const COLUMNS: readonly Column[] = PROVIDERS.flatMap((p) => p.columns ?? []);
const RANK: Record<Rank, number> = { primary: 0, shown: 1, more: 2 };

/** Whether a declaration answers a subject: the same type, in its views if it names any, and its own `when`. */
/** The tool a block is the view of, as the page's driver declares it (decision 146); none where it declares none. */
export function toolOfBlock(b: AnyBlock, s: Subject): DeviceTool | undefined {
  if (!b.tool || s.type !== 'page' || s.page.kind !== 'device') return undefined;
  return toolsOf(driverFor(s.page)).find((t) => t.id === b.tool);
}

/** A block of a tool fits only where the driver declares it, and the device is there where the tool needs it. */
function toolHolds(d: AnyAction | AnySection | AnyBlock, s: Subject): boolean {
  if (!('tool' in d) || !d.tool) return true;
  const t = toolOfBlock(d, s);
  if (!t || !t.online) return !!t;
  if (s.type !== 'page' || s.page.kind !== 'device') return false;
  // (its remote control plays through a cable too, decision 213; what reads or writes it needs a port of its own)
  return !!devices.foundFor(s.page) || (t.id === REMOTE_TOOL.id && devices.takes(s.page));
}

/** What a block of the Do side is: its own words, else its tool's as the driver declares it. */
function doingOf(b: AnyBlock, s: Subject): Doing | undefined {
  if (b.do) return b.do as Doing;
  const t = toolOfBlock(b, s);
  return t ? { group: t.group, label: t.label, roles: t.roles, ...(t.icon && isIcon(t.icon) ? { icon: t.icon } : {}), ...(t.hint ? { brief: () => t.hint } : {}) } : undefined;
}

function fits(d: AnyAction | AnySection | AnyBlock | AnyGlance, s: Subject): boolean {
  if (!('cells' in d) && !toolHolds(d, s)) return false;
  const view = s.type === 'view' ? s.view : route.view;
  // a library action stands in the heads of the views it names; one that names none is the palette's only
  if (d.on === 'library') return 'views' in d && !!d.views?.includes(view) && (!d.when || (d.when as (s: Subject) => boolean)(s));
  if (d.on !== s.type) return false;
  if ('views' in d && d.views && !d.views.includes(view)) return false;
  return !d.when || (d.when as (s: Subject) => boolean)(s);
}

/** A remote repository's page offers only what changes nothing in it (decision 040); it takes no drops, which write. */
const readable = (d: { readonly remote?: boolean }, s: Subject) => !(s.type === 'page' && remotes.has(s.page.name)) || !!d.remote;

/** The actions for where the person is: the subject's own, or for a view the library's offered in it; by rank. */
export function actionsHere(s: Subject): AnyAction[] {
  const own = ACTIONS.filter((a) => (s.type === 'view' ? a.on === 'view' || a.on === 'library' : a.on === s.type) && fits(a, s) && readable(a, s));
  return own.sort((a, b) => RANK[a.rank ?? 'shown'] - RANK[b.rank ?? 'shown']);
}

/** Everything the palette offers: what is here, then every library action wherever offered. */
export function actionsAnywhere(s: Subject): AnyAction[] {
  const near = actionsHere(s);
  const lib = ACTIONS.filter((a) => a.on === 'library' && !near.includes(a) && (!a.when || (a.when as (s: Subject) => boolean)({ type: 'library' })));
  return [...near, ...lib];
}

/** The context's sections for where the person is, in order. */
export function sectionsHere(s: Subject): AnySection[] {
  return SECTIONS.filter((d) => fits(d, s) && readable(d, s)).sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
}

/** A subject's body: every block that fits it, less those another stands in for, in order. */
export function blocksHere(s: Subject): AnyBlock[] {
  const fit = BLOCKS.filter((b) => fits(b, s));
  const replaced = new Set(fit.map((b) => b.replaces).filter(Boolean));
  return fit.filter((b) => !replaced.has(b.id)).sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
}

/** What a subject says at a glance (decision 158): every glance that fits it, less those another stands in for, in order, cell by cell. */
export function glanceOf(s: Subject): GlanceCell[] {
  const fit = GLANCES.filter((g) => fits(g, s));
  const replaced = new Set(fit.map((g) => g.replaces).filter(Boolean));
  return fit
    .filter((g) => !replaced.has(g.id))
    .sort((a, b) => (a.order ?? 50) - (b.order ?? 50))
    .flatMap((g) => (g.cells as (s: Subject) => readonly GlanceCell[])(s));
}

/**
 * One thing done with a page, on its Do side (decision 091): a block with a page of its own (`do/<id>`), or an action run
 * from there; each in its group.
 */
export interface Activity {
  readonly id: string;
  readonly group: DoGroup;
  readonly label: string;
  readonly icon?: IconName;
  readonly brief?: string;
  /** The device's roles it serves (decision 130). */
  readonly roles: readonly Role[];
  readonly block?: AnyBlock;
  readonly action?: AnyAction;
  /** The driver's tool it is the view of (decision 146). */
  readonly tool?: string;
}

/** What is done with a page, by group and in their order: its Do blocks, then the actions offered there. */
export function activitiesHere(s: Subject): Activity[] {
  const blocks = blocksHere(s).flatMap((b): Activity[] => {
    const d = b.side === 'do' ? doingOf(b, s) : undefined;
    return d
      ? [
          {
            id: b.id,
            group: d.group,
            label: d.label,
            ...(d.icon ? { icon: d.icon } : {}),
            ...briefOf(d.brief, s),
            roles: d.roles ?? [],
            block: b,
            ...(b.tool ? { tool: b.tool } : {}),
          },
        ]
      : [];
  });
  const actions = actionsHere(s).flatMap((a): Activity[] =>
    a.do ? [{ id: a.id, group: a.do, label: a.label, ...(a.icon ? { icon: a.icon } : {}), ...(a.hint ? { brief: a.hint } : {}), roles: a.roles ?? [], action: a }] : [],
  );
  const rank = (g: DoGroup) => DO_GROUPS.findIndex((x) => x.id === g);
  return [...blocks, ...actions].sort((a, b) => rank(a.group) - rank(b.group));
}

const briefOf = (brief: ((s: never) => string | undefined) | undefined, s: Subject): { brief?: string } => {
  const b = brief?.(s as never);
  return b ? { brief: b } : {};
};

/** The sides a page has (decision 087): those its blocks name, Do too where something is done with it. */
export function sidesHere(s: Subject): Side[] {
  const named = new Set(blocksHere(s).flatMap((b) => (b.side ? [b.side] : [])));
  if (activitiesHere(s).length) named.add('do');
  return (['on', 'for', 'do'] as const).filter((x) => named.has(x));
}

/**
 * A device's tiers past its overview (decisions 130, 139 and 147): Play (`control`, while performing), Edit (while
 * preparing; what is on it and for it folded into its General) and Manage (never in front of an audience), each a row of
 * sub-pages its driver's facts give it.
 */
export type DeviceTier = DoGroup;
export const TIER_LABELS: Readonly<Record<DeviceTier, string>> = { control: 'Play', edit: 'Edit', manage: 'Manage' };

/** The tier a thing done with a device is under: its group's. */
export const tierOfActivity = (a: Pick<Activity, 'group'>): DoGroup => a.group;

/** The tiers a page has, in their order: those where something is done with it. */
export function tiersHere(s: Subject): DeviceTier[] {
  const done = new Set<DeviceTier>(activitiesHere(s).map(tierOfActivity));
  return (['control', 'edit', 'manage'] as const).filter((t) => done.has(t));
}

/**
 * Where an address an earlier decision wrote went (each kept as a redirect, decision 147): 091's `do` to `control`, a
 * `do/<id>` or 130's `control/<id>` to its tier's; 087's sides `on` and `for` to Edit's General, Controls to Edit's
 * MIDI, Firmware to Manage's Device; else as it is.
 */
export function movedTier(s: Subject, tier: string): string {
  return asTier(s, movedTo(s, tier));
}

/**
 * A tier is its first sub-page (one view, one address): `control/play` is `control`, the
 * sub-page's own sections (`edit/general/x`) kept.
 */
function asTier(s: Subject, tier: string): string {
  const [top, id, ...rest] = tier.split('/');
  if (!id || rest.length || !['control', 'edit', 'manage'].includes(top!)) return tier;
  return firstOf(s, top as DoGroup)?.id === id ? top! : tier;
}

/** A tier's first sub-page, which is the tier itself. */
export const firstOf = (s: Subject, tier: DoGroup): Activity | undefined => activitiesHere(s).find((a) => a.block && tierOfActivity(a) === tier);

/** A sub-page's address: its tier's where it is the tier's first (`control`), else `control/<id>`. */
export function addressOf(s: Subject, a: Pick<Activity, 'id' | 'group'>): string {
  const t = tierOfActivity(a);
  return firstOf(s, t)?.id === a.id ? t : `${t}/${a.id}`;
}

function movedTo(s: Subject, tier: string): string {
  const FOLDED: Readonly<Record<string, string>> = {
    on: 'edit/general',
    for: 'edit/general',
    'edit/controls': 'edit/midi',
    'control/controls': 'edit/midi',
    'do/controls': 'edit/midi',
    'manage/firmware': 'manage/driver',
    'do/firmware': 'manage/driver',
    // its voices, a view of its Remote, and this computer's keys are its Play page (decision 214)
    'control/remote/voices': 'control/play',
    'control/remote/setup': 'control/play',
    'control/keys': 'control/play',
  };
  const has = (id: string) => activitiesHere(s).some((a) => a.id === id);
  if (FOLDED[tier] === 'control/play' && !has('play')) return 'control';
  if (FOLDED[tier]) return FOLDED[tier]!;
  // its programs, set on its Play page where its graph shows them all (decision 214)
  if (tier === 'control/programs' && !has('programs')) return 'control';
  // a sequencer's Start · stop is its Sequence (decision 163)
  if (tier === 'control/run' && has('sequence')) return 'control/sequence';
  if (tier === 'do') return 'control';
  const [top, ...rest] = tier.split('/');
  const id = rest.join('/');
  if (!id || !['do', 'control', 'edit', 'manage', 'on', 'for'].includes(top!)) return tier;
  const a = activitiesHere(s).find((x) => x.id === id);
  return a ? `${tierOfActivity(a)}/${id}` : top === 'do' ? `control/${id}` : top === 'on' || top === 'for' ? 'edit/general' : tier;
}

/** What a subject takes when pages are dropped on it, asked while dragging (decision 038). */
export function takesHere(s: Subject): AnyTake[] {
  return TAKES.filter((t) => t.on === s.type && readable({}, s) && (!t.when || (t.when as (s: Subject) => boolean)(s)));
}

/** The first take of a subject that takes these pages. */
export function takeFor(s: Subject, pages: readonly LibraryPage[]): AnyTake | undefined {
  return pages.length ? takesHere(s).find((t) => !t.takes || (t.takes as (s: Subject, p: readonly LibraryPage[]) => boolean)(s, pages)) : undefined;
}

/** Drop pages, by name, on a subject: the first take that takes them runs; whether one did. */
export function dropOn(s: Subject, names: readonly string[], get: (name: string) => LibraryPage | undefined): boolean {
  const pages = names.map(get).filter((p): p is LibraryPage => !!p);
  const t = takeFor(s, pages);
  if (t) void (t.run as (s: Subject, p: readonly LibraryPage[]) => unknown)(s, pages);
  return !!t;
}

const SCREENS: readonly Screen[] = PROVIDERS.flatMap((p) => p.screens ?? []);

/** Every declared setting (decision 050); asked when read, so a store that imports this module may be imported by a provider. */
/** Every target the providers declare now, in their order: each device's voices, cells' instruments, then this browser (decisions 052 and 068). */
export const auditionTargets = (): readonly AuditionTarget[] => [
  ...[...DRIVER_PROVIDERS, ...PROVIDERS.filter((p) => !DRIVER_PROVIDERS.includes(p))].flatMap((p) => p.auditionTargets?.() ?? []),
  BROWSER,
];
declareTargets(auditionTargets);

/** How a page is played from it, by the first provider that plays it (decision 123); none where nothing does. */
export const playableOf = (page: LibraryPage): Playable | undefined => {
  for (const p of PROVIDERS) {
    const got = p.playables?.(page);
    if (got) return got;
  }
  return undefined;
};

export const declaredSettings = (): readonly Setting[] => PROVIDERS.flatMap((p) => p.settings ?? []);

/** Every tool an agent may call (decision 057), asked when the tab links, so the bridge lists them. */
export const agentTools = (): readonly AgentTool[] => PROVIDERS.flatMap((p) => p.agentTools ?? []);

const FENCES: readonly Fence[] = PROVIDERS.flatMap((p) => p.fences ?? []);
/** The fences the providers declare (decision 089), by name. */
export const fenceOf = (name: string): Fence | undefined => FENCES.find((f) => f.name === name);
export const FENCE_NAMES: readonly string[] = FENCES.map((f) => f.name);
const LAYOUTS: readonly Layout[] = PROVIDERS.flatMap((p) => p.layouts ?? []);
export const layoutOf = (name: unknown): Layout | undefined => LAYOUTS.find((l) => l.name === name);
/** The area a block's `area=` names in a layout, an old name read as its own (decision 138: `mimic` is `setup`). */
export const areaIn = (layout: Layout, area: string | undefined): string => (area === undefined ? '' : (layout.aliases?.[area] ?? area));
/** Every condition that asks for attention now (decision 175), as providers declare them. */
export const attentions = (): readonly Attention[] => PROVIDERS.flatMap((p) => p.attention?.() ?? []);

/** How everything stands now (decision 089): every provider's lamps, in order, those with nothing to say left off. */
export const lamps = (all = false): readonly Lamp[] =>
  PROVIDERS.flatMap((p) => p.lamps?.() ?? [])
    .filter((l) => all || l.state !== 'off')
    .sort((a, b) => (a.order ?? 50) - (b.order ?? 50));

const CHECKS: readonly Check[] = PROVIDERS.flatMap((p) => p.checks ?? []);
const tierAt = (c: Check) => TIERS.findIndex((t) => t.id === c.tier);
/** Every check in a scope and each target it runs on there (decision 109): by tier, then in their order. */
export const checksHere = (s: CheckScope): readonly { readonly check: Check; readonly target: CheckTarget }[] =>
  [...CHECKS].sort((a, b) => tierAt(a) - tierAt(b) || (a.order ?? 50) - (b.order ?? 50)).flatMap((check) => check.targets(s).map((target) => ({ check, target })));

/** The Settings view's groups, in order. */
export const settingGroups = (): readonly SettingGroup[] => PROVIDERS.flatMap((p) => p.settingGroups ?? []).sort((a, b) => (a.order ?? 50) - (b.order ?? 50));

/** What a view draws (decision 042). */
export const screenOf = (view: string): Screen | undefined => SCREENS.find((s) => s.view === view);

/** The views that list pages under their head in the tree, and which. */
export const holdingScreens = (): readonly Screen[] => SCREENS.filter((s) => s.holds);

/**
 * Every column as a query's field, by its id; and two that are no column (decision 043): `listed`, whether a page stands
 * in the app's lists or is for reference, and `place`, where it is (`home`, or its repository's page).
 */
export const FIELDS: Fields = {
  ...Object.fromEntries(COLUMNS.map((c) => [c.id, c.value])),
  listed: (p: LibraryPage) => listed(p),
  place: (p: LibraryPage) => remotes.rootOf(p.name) ?? 'home',
};

/** The columns of a table: those a query selects (a field no provider declares read as it is), else its kinds' own. */
export function columnsFor(kinds: readonly string[], select?: readonly string[]): Column[] {
  if (select)
    return select
      .filter((f) => f !== 'title')
      .map(
        (f) =>
          COLUMNS.find((c) => c.id === f) ?? {
            id: f,
            label: f,
            value: (p) => {
              const v = fieldOf(p, f);
              return typeof v === 'number' || typeof v === 'string' ? v : Array.isArray(v) ? v.map(String) : v === undefined || v === null ? undefined : String(v);
            },
          },
      );
  const key = kinds.length === 1 ? (kinds[0] as PageKind) : 'mixed';
  return COLUMNS.filter((c) => c.for?.includes(key)).sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
}

export type {
  AgentTool,
  Attention,
  Captured,
  Check,
  CheckRun,
  CheckScope,
  CheckTarget,
  AnyAction,
  AnyBlock,
  AnyGlance,
  AnySection,
  AnyTake,
  Column,
  DoGroup,
  Fence,
  GlanceCell,
  Lamp,
  Layout,
  Screen,
  SettingGroup,
  Side,
  Subject,
};
export { DO_GROUPS };
