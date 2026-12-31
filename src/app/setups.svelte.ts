// Setups as the app sees them (decision 048): the current one, of what is plugged in now, and the saved ones as pages;
// each wire's state from what is plugged and what was checked this session, and the checks: a driver's MIDI round trip,
// a sound played and listened for where it enters the computer, or the person's word. A check's outcome is kept for the
// session by the wire's key, so a cable checked in one setup is checked in every setup that has it.
import {
  type Actor,
  type LibraryPage,
  layerKeys,
  type FeatureValues,
  clockPaths,
  isHost,
  endTitle,
  nowPage,
  foldSetup,
  inheritedFrom,
  SETUP_KEYS,
  type FoldedKey,
  type FoldedSetup,
  NOW,
  matchOf,
  MATCH_ORDER,
  wireKey,
  type SetupMatch,
  driverFor,
  driverOf,
  cablesOf,
  COMPUTER_JACKS,
  jacksOf,
  jackSaid,
  namedRoute,
  withCables,
  graphOf,
  heard,
  isItem,
  IMPACT_WORDS,
  listenPath,
  loadWords,
  messagesFor,
  diff,
  mostOf,
  planLoads,
  type Load,
  valueWords,
  partOfParameter,
  type LoadPlan,
  narrow,
  setupFrontmatter,
  slug,
  withKey,
  innerGraph,
  liveStageOf,
  stageLines,
  type StageKnows,
  partYaml,
  withLivePart,
  type PlayPart,
  partsOfPatch,
  mixYaml,
  writePage,
  reachOf,
  type DevicePage,
  type Jack,
  type Node,
  type Place,
  type PatchRoute,
  type Route,
  type RouteChannels,
  type Plugged,
  type SetupClock,
  auditionedBy,
  DEVICE_PRESET_TAG,
  laidOn,
  sameAddress,
  setKeys,
  draftedBy,
  type SetupPage,
  type SetupAbsence,
  type SetupRange,
  type SetupChange,
  type Wire,
  type WireCheck,
} from '../core';
import { isPerformancePage, performanceOf } from '../core/perform/performance';
import { playPlace } from '../core/perform/play-place';
import { listen, tone } from '../web/local/listen';
import { hold } from './player';
import { clocks } from './clock.svelte';
import { patchbay } from './patch.svelte';
import { partOn } from './names.svelte';
import { states } from './states.svelte';
import { devices } from './devices.svelte';
import { drawsPage, editPage, editPages } from './pages.svelte';
import { now, session } from './session.svelte';
import { changes, keep, undoAction } from './changes.svelte';
import { channelsSet } from './drivers/channels';
import { dialogs } from './dialogs.svelte';
import { verdictFor } from './impacts.svelte';
import { notify } from './notify.svelte';
import { wholeLoaderOf } from './drivers/wholes';
import { keepText, keptText } from './kept';

/** A setup's devices and routes: a page's, or the current one's. */
/** What the matrix changes on a setup's page (decision 106), each where given. */
export interface PatchChange {
  readonly devices?: readonly string[];
  readonly patch?: readonly PatchRoute[];
  readonly clock?: SetupClock;
}

export type SetupShape = Pick<SetupPage, 'devices' | 'routes' | 'places' | 'modes' | 'loads' | 'clock' | 'patch' | 'controls'> & Partial<Pick<SetupPage, 'layers' | 'changes'>>;
/** A change to a setup's page: its text's rule, and what it says. */
export type Edit = { readonly rule: (text: string) => { readonly text: string } | { readonly problem: string }; readonly say: string };
/** A setup's graph: its nodes and wires. */
export type Graph = { readonly nodes: readonly Node[]; readonly wires: readonly Wire[] };

class Setups {
  /** Each wire's last check this session, by its key. */
  checks = $state.raw<Readonly<Record<string, WireCheck>>>({});
  /** What the last signal check found, in a sentence, by the key of the wire it started from. */
  findings = $state.raw<Readonly<Record<string, string>>>({});
  /** The wire being checked now, by key. */
  checking = $state<string | null>(null);
  /** The setup last loaded in this browser, by page name (decision 096): its devices are expected, and missed when away. */
  loaded = $state<string | undefined>(keptText('setup-loaded'));

  constructor() {
    devices.reachOf = (page, way) => this.#reaches?.[way].get(page.name);
  }

  /** The way MIDI goes to each device of the loaded setup that has no port here, and from it (decision 213). */
  readonly #reaches = $derived.by(() => {
    const page = this.loadedPage();
    if (!page || !devices.midi) return undefined;
    const graph = this.graph(this.folded(page).setup);
    const here = new Map(graph.nodes.flatMap((n) => (n.device ? [[n.id, !!devices.foundFor(n.device)] as const] : [])));
    const away = graph.nodes.filter((n) => n.device && !here.get(n.id));
    const ways = (way: 'to' | 'from') =>
      new Map(
        away.flatMap((n) => {
          const r = reachOf(
            graph,
            n.id,
            way,
            (d) => !!here.get(d),
            channelsSet,
            (w) => this.checks[w.key]?.ok === false,
          );
          return r ? [[n.id, r] as const] : [];
        }),
      );
    return { to: ways('to'), from: ways('from') };
  });

  /** The loaded setup's page, while it is in the library. */
  loadedPage(): SetupPage | undefined {
    const p = this.loaded ? session.library?.pages.get(this.loaded) : undefined;
    return p?.kind === 'setup' ? (p as SetupPage) : undefined;
  }

  /** The device pages expected now (decision 096): the loaded setup's, the clock's leader and followers, and the ends of the patch the app runs on (decision 095). */
  expected(): ReadonlySet<string> {
    const c = clocks.chosen;
    const patch = patchbay.chosen.flatMap((r) => [r.from, r.to]);
    return new Set([...(this.loadedPage()?.devices ?? []), ...(c ? [c.leader, ...c.followers] : []), ...patch].filter((n) => !isHost(n)));
  }

  /** The loaded setup let go of, or another taken as loaded. */
  setLoaded(name: string | undefined): void {
    this.loaded = name;
    keepText('setup-loaded', name);
  }

  /** The app run on a setup: its clock and its patch chosen, and it loaded, its devices expected in the tree (decision 096). */
  runOn(page: SetupPage): void {
    void clocks.choose(page.clock);
    patchbay.choose(page.patch ?? []);
    this.setLoaded(page.name);
  }

  /** The setup of what is plugged in now: every device page online, on the clock and the patch the app runs on (decisions 080 and 095). */
  current(): SetupShape {
    return this.nowPage();
  }

  /**
   * The current setup as a setup page the app draws, `#/setups/now`, first among the setups as this computer is among
   * the devices (decision 167): drawn by the same tiers as any, its first change keeping it as a page of its own.
   */
  nowPage(): SetupPage {
    const c = clocks.chosen;
    const patch = patchbay.chosen;
    return nowPage(
      // (one reached through a cable of the loaded setup is that setup's, not plugged in)
      devices.pages().filter((p) => devices.online(p) && !devices.reach(p, 'to') && !devices.reach(p, 'from')),
      { ...(c ? { clock: c } : {}), ...(patch.length ? { patch } : {}) },
    );
  }

  /** Setups in the order they are listed: the current one first, then those that match what is plugged in, partly, and the rest. */
  byMatch<T extends SetupPage>(pages: readonly T[]): T[] {
    const rank = (p: T) => MATCH_ORDER.indexOf(this.match(p).match);
    return [...pages].sort((x, y) => rank(x) - rank(y) || x.title.localeCompare(y.title));
  }

  /** The setup pages of the library, by name. */
  #setupOf = (name: string): SetupPage | undefined => {
    const p = session.library?.pages.get(name);
    return p?.kind === 'setup' ? (p as SetupPage) : undefined;
  };

  /** Any page of the library, by name: a setup's layers are setups, layers and plays. */
  #pageOf = (name: string): LibraryPage | undefined => session.library?.pages.get(name);

  /** A setup page with its layers folded under it (decisions 168 and 210): what it says as a whole, and the layer each row came from. */
  folded(page: SetupPage): FoldedSetup {
    // (the library's own page by its name, so a setup handed on already folded folds the same)
    return foldSetup(this.#setupOf(page.name) ?? page, this.#pageOf);
  }

  /** The title of the layer a row of a setup came from, where it is one's and not the page's own (decision 168). */
  from(page: SetupPage, key: FoldedKey, rowKey: string): string | undefined {
    const at = inheritedFrom(this.folded(page), key, rowKey);
    return at && (this.#pageOf(at)?.title ?? at);
  }

  /** A page's jacks by its name, as its driver declares them: a device's, or this computer's. */
  jacksOf = (name: string): readonly Jack[] | undefined => {
    if (isHost(name)) return COMPUTER_JACKS;
    const page = this.#page(name);
    return page && jacksOf(page, driverFor(page));
  };

  /** How a setup's page is written: as the library's version writes it (decision 209), its jacks by their ids. */
  #how(page?: SetupPage) {
    return {
      ...(session.library?.format ? { format: session.library.format } : {}),
      jacksOf: this.jacksOf,
      // (a page that writes its layers as version 16 does keeps to it, decision 210)
      layered: session.layered || (!!page && (page.meta.layers !== undefined || page.meta.set !== undefined)),
      placeOf: this.placeOf,
    };
  }

  /** A place a layer sets in a play, a voice by its part's name, where the play is a page of its own. */
  placeOf = (page: string, path: string): string => {
    const p = this.#pageOf(page);
    return p && isPerformancePage(p) ? playPlace(performanceOf(p.meta), path) : path;
  };

  /** A setup's page's text with its layers and what it sets written anew, in the keys the page uses. */
  #layersTo(page: SetupPage, to: Pick<SetupPage, 'layers' | 'changes'>): Edit['rule'] {
    const how = this.#how(page);
    const keys = layerKeys(to, (n) => this.#pageOf(n)?.kind, how);
    return (t) => {
      let r: ReturnType<Edit['rule']> = { text: t };
      for (const k of how.layered ? ['layers', 'set', 'was', 'base', 'changes', 'stage'] : ['base', 'changes', 'stage']) if ('text' in r) r = withKey(r.text, k, keys[k]);
      return r;
    };
  }

  /** How many cables routes are: those of one socket one, a splitter (decision 209). */
  cables(routes: readonly Route[]): number {
    return cablesOf(routes, this.jacksOf).length;
  }

  /** That many cables, in words. */
  cablesSay(routes: readonly Route[]): string {
    const n = this.cables(routes);
    return `${n} cable${n === 1 ? '' : 's'}`;
  }

  /** A route's end's jack by its label, where its driver knows it. */
  jackSaid(route: Route, side: 'in' | 'out'): string | undefined {
    return jackSaid(this.jacksOf(side === 'out' ? route.from : route.to), route.signal, side, side === 'out' ? route.out : route.in);
  }

  /**
   * A setup's keys as its page writes them, less what its layers already say the same (decision 168): a layer writes
   * only what it adds or changes, so a change made on a folded setup lands on the page as its own alone.
   */
  yaml(page: SetupPage, setup: Parameters<typeof setupFrontmatter>[2]): ReturnType<typeof setupFrontmatter> {
    const kindOf = (n: string) => session.library?.pages.get(n)?.kind;
    const withParts = { ...setup, ...(setup.patch && !setup.parts ? { parts: page.parts } : {}) };
    const how = this.#how(page);
    if (!page.layers?.length) return setupFrontmatter(page.title, '', withParts, kindOf, how);
    const under = foldSetup({ kind: 'setup', name: page.name, title: page.title, tags: [], meta: {}, body: '', devices: [], routes: [], layers: page.layers }, this.#pageOf).setup;
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    // (a cable's jacks by their ids first, so one the base says in the same words is the same)
    setup = { ...setup, routes: setup.routes.map((r) => namedRoute(r, how.jacksOf)) };
    const thin: Record<string, unknown> = { ...withParts, routes: setup.routes };
    for (const k of Object.keys(SETUP_KEYS) as (keyof typeof SETUP_KEYS)[]) {
      const list = setup[k as keyof typeof setup] as readonly unknown[] | undefined;
      if (!list) continue;
      const key = SETUP_KEYS[k] as (x: unknown) => string;
      const theirs = new Map(((k === 'routes' ? under.routes.map((r) => namedRoute(r, how.jacksOf)) : (under[k] as readonly unknown[] | undefined)) ?? []).map((x) => [key(x), x]));
      thin[k] = list.filter((x) => !theirs.has(key(x)) || !same(theirs.get(key(x)), x));
    }
    if (setup.clock && same(setup.clock, under.clock)) delete thin.clock;
    return setupFrontmatter(page.title, '', thin as Parameters<typeof setupFrontmatter>[2], kindOf, how);
  }

  /**
   * The computer's inner graph in a setup (decision 184, #350 step 7): its live parts a row each, its main chain, and what
   * its readiness says; the current setup's from the app's patch.
   */
  inner(page: SetupPage | undefined, shape: SetupShape = page ?? this.current()) {
    const lib = session.library?.pages;
    const kindOf = (n: string) => lib?.get(n)?.kind;
    const { parts } = partsOfPatch(shape.patch ?? [], page?.parts ?? [], kindOf);
    return innerGraph(parts, page?.mix, this.knows());
  }

  /**
   * The computer's stage in a setup (decision 189, setups and stages step 3): its live parts, its mix and its main chain as
   * the stage's graph draws them, each feature judged, and what its readiness says; the current setup's from the app's patch.
   */
  stage(page: SetupPage | undefined, shape: SetupShape = page ?? this.current()) {
    const lib = session.library?.pages;
    const { parts } = partsOfPatch(shape.patch ?? [], page?.parts ?? [], (n: string) => lib?.get(n)?.kind);
    const input = liveStageOf(parts, page?.mix, this.knows(), { routes: shape.routes });
    return { input, lines: stageLines(input) };
  }

  /** What a stage is told of the world (decision 189): each page's title and kind in the library, and which devices are plugged in. */
  knows(): StageKnows {
    const lib = session.library?.pages;
    const p = this.plugged();
    return { title: (n) => lib?.get(n)?.title, kind: (n) => lib?.get(n)?.kind, here: (n) => p.midi(n) || p.audioIn(n) || p.audioOut(n), part: partOn };
  }

  /** How a setup stands against what is plugged in now: the current one, every device here, some, or none. */
  match(page: SetupPage): SetupMatch {
    const online = new Set(
      devices
        .pages()
        .filter((p) => devices.online(p))
        .map((p) => p.name),
    );
    // a route heard: a cable between its ends checked through this session (decision 168's absences)
    const heard = (r: Pick<Route, 'from' | 'to' | 'signal'>) => !!this.checks[wireKey({ ...r, via: 'cable' })]?.ok;
    return matchOf(this.folded(page).setup, (n) => online.has(n), heard);
  }

  /**
   * A setup's page changed from its patch's matrix in one edit with one Undo (decision 106): its devices (one taken out
   * takes its routes, crossings, place, mode, load and following with it, and the clock where it led), its patch and its
   * clock, each where given.
   */
  patchChanged(page: SetupPage, change: PatchChange) {
    const { rule, say } = this.patchEdit(page, change);
    return editPage('Changing the setup…', page, rule, say);
  }

  /**
   * A live part kept in a setup (decision 184, #350 step 8): one from the same source into the same instrument replaced,
   * else added; the app runs on it again where it runs on the setup, so the part plays at once.
   */
  async keepPart(page: SetupPage, part: PlayPart): Promise<void> {
    const parts = withLivePart(page.parts ?? [], part);
    await editPage(
      'Keeping it in the setup…',
      page,
      (t) => withKey(t, 'parts', parts.map(partYaml)),
      `${page.title} plays ${part.name ?? 'a part'} into ${this.title(part.chain?.instrument?.to ?? '')}.`,
    );
    const fresh = this.loadedPage();
    if (fresh?.name === page.name) this.runOn(fresh);
  }

  /**
   * A setup's live parts set anew from its stage (decision 185 step 8), in one edit with one Undo (its mix is its main chain's block's); the app runs
   * on it again where it runs on the setup, so they play at once.
   */
  async partsChanged(page: SetupPage, parts: readonly PlayPart[]): Promise<void> {
    await editPage(
      'Changing what it plays…',
      page,
      (t) => withKey(t, 'parts', parts.length ? parts.map(partYaml) : undefined),
      `${page.title}'s live parts: ${parts.map((p) => p.name ?? 'a part').join(', ') || 'none'}.`,
    );
    const fresh = this.loadedPage();
    if (fresh?.name === page.name) this.runOn(fresh);
  }

  /** A setup's main chain changed (decision 184): its processors of audio, in order, on everything this computer plays. */
  mainChanged(page: SetupPage, main: readonly string[], values?: readonly (FeatureValues | undefined)[]) {
    const strips = page.mix?.strips ?? [];
    // (the rest of its mix kept as it is; its main features' values kept with them where given)
    const { mainValues: _, ...rest } = page.mix ?? { strips };
    const mainValues = values?.some((v) => v && Object.keys(v).length) ? values : undefined;
    const mix = strips.length || main.length ? mixYaml({ ...rest, strips, main, ...(mainValues ? { mainValues } : {}) }) : undefined;
    const titles = main.map((n) => session.library?.pages.get(n)?.title ?? n);
    return editPage(
      'Changing the main chain…',
      page,
      (t) => withKey(t, 'mix', mix),
      titles.length ? `${page.title}'s main chain: ${titles.join(', then ')}.` : `${page.title}'s main chain taken away.`,
    );
  }

  /** What `patchChanged` does to a setup's page's text, and says: the person's change and an agent's share it. */
  patchEdit(page: SetupPage, change: PatchChange): Edit {
    const names = change.devices ?? page.devices;
    const gone = (n: string) => !isHost(n) && !names.includes(n);
    const clock = change.clock ?? page.clock;
    const next = {
      devices: names,
      routes: page.routes.filter((r) => !gone(r.from) && !gone(r.to)),
      places: page.places?.filter((p) => !gone(p.node)) ?? [],
      modes: page.modes?.filter((m) => !gone(m.device)) ?? [],
      loads: page.loads?.filter((l) => !gone(l.device)) ?? [],
      ...(clock && !gone(clock.leader) ? { clock: { ...clock, followers: clock.followers.filter((f) => !gone(f)) } } : {}),
      patch: (change.patch ?? page.patch ?? []).filter((r) => !gone(r.from) && !gone(r.to)),
    };
    const yaml = this.yaml(page, next);
    const rule = (t: string) => {
      let r: { readonly text: string } | { readonly problem: string } = { text: t };
      for (const k of ['devices', 'routes', 'places', 'modes', 'loads', 'clock', 'parts', 'patch'] as const)
        if ('text' in r) r = k === 'routes' ? withCables(r.text, yaml) : withKey(r.text, k, yaml[k]);
      return r;
    };
    const left = page.devices.filter(gone).map((n) => this.title(n));
    const added = names.filter((n) => !page.devices.includes(n)).map((n) => this.title(n));
    const said = [added.length ? `${added.join(', ')} added to ${page.title}` : '', left.length ? `${left.join(', ')} taken out of ${page.title}` : ''].filter(Boolean).join('; ');
    return { rule, say: said ? `${said}.` : `${page.title}'s patch changed.` };
  }

  /** The setups a page may be a layer on (decision 168): every other one whose layers don't stand on it. */
  bases(page: SetupPage): SetupPage[] {
    const all = [...(session.library?.pages.values() ?? [])].filter((p): p is SetupPage => p.kind === 'setup' && p.name !== page.name);
    return all.filter((p) => !foldSetup(p, this.#pageOf).layers.includes(page.name)).sort((a, b) => a.title.localeCompare(b.title));
  }

  /** The setup right under a page: the last setup among its layers. */
  base(page: SetupPage): string | undefined {
    return (page.layers ?? []).filter((l) => this.#setupOf(l)).at(-1);
  }

  /** The setup a page is a layer on set, or (none) let go of, with an Undo (decision 168): its own rows stay as written. */
  setBase(page: SetupPage, base: string | undefined) {
    // (its own page's, not the folded one's: what its layers set stays theirs)
    const own = this.#setupOf(page.name) ?? page;
    const was = this.base(own);
    const rest = (own.layers ?? []).filter((l) => l !== base);
    const layers = !was ? [...(base ? [base] : []), ...rest] : rest.flatMap((l) => (l === was ? (base ? [base] : []) : [l]));
    const title = base ? (this.#setupOf(base)?.title ?? base) : undefined;
    return editPage(
      'Changing its base…',
      page,
      this.#layersTo(own, { layers, ...(own.changes ? { changes: own.changes } : {}) }),
      title ? `${page.title} is a layer on ${title}.` : `${page.title} stands on no other setup.`,
    );
  }

  /** What may be laid over a setup besides the one it stands on (decision 210): layer pages, presets among them, plays, and other setups. */
  overs(page: SetupPage): LibraryPage[] {
    const has = new Set([page.name, ...(page.layers ?? [])]);
    const setups = new Set(this.bases(page).map((p) => p.name));
    return [...(session.library?.pages.values() ?? [])]
      .filter((p) => !has.has(p.name) && (p.kind === 'play' || (p.kind === 'layer' && auditionedBy(p) === undefined && draftedBy(p) === undefined) || setups.has(p.name)))
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  /** The layers under a setup set, bottom first, with an Undo (decision 210). */
  setLayers(page: SetupPage, layers: readonly string[], say: string) {
    const own = this.#setupOf(page.name) ?? page;
    return editPage('Changing its layers…', page, this.#layersTo(own, { layers, ...(own.changes ? { changes: own.changes } : {}) }), say);
  }

  /** What a setup says must be absent set, with an Undo (decision 168): a device that must not be plugged in, a route that must not be heard. */
  setAbsent(page: SetupPage, absent: readonly SetupAbsence[], say: string) {
    const yaml = this.yaml(page, { devices: page.devices, routes: page.routes, absent }).absent;
    return editPage('Changing what must be absent…', page, (t) => withKey(t, 'absent', yaml), say);
  }

  /** The loaded setup's changes to other pages, its layers folded (decision 201): read over those pages while it is loaded. */
  layered(): readonly SetupChange[] {
    const p = this.loadedPage();
    return p ? (this.folded(p).setup.changes ?? []) : [];
  }

  /** The plays the loaded setup arms, its layers folded (decision 201). */
  armed(): readonly string[] {
    const p = this.loadedPage();
    return p ? this.folded(p).armed : [];
  }

  /**
   * Open changes kept as a layer (decision 201): a setup of their changes and the plays they stand on, on the setup
   * loaded now where there is one, saved and loaded; the pages they change stay as saved.
   */
  async keepLayer(title: string, changes: readonly SetupChange[], stage: readonly string[]): Promise<string | undefined> {
    const base = this.loadedPage()?.name;
    const name = await this.save(title, { devices: [], routes: [], layers: [...(base ? [base] : []), ...stage], changes });
    if (name) this.setLoaded(name);
    return name;
  }

  /** The setups and layer pages open changes may be saved into (decision 211), those on now first; an audition and a draft belong to their pages. */
  layerPages(): { readonly page: LibraryPage; readonly on: boolean }[] {
    const top = this.loadedPage();
    const on = new Set(top ? this.folded(top).layers : []);
    return [...(session.library?.pages.values() ?? [])]
      .filter(
        (p) => p.kind === 'setup' || (session.layered && p.kind === 'layer' && !p.tags.includes(DEVICE_PRESET_TAG) && auditionedBy(p) === undefined && draftedBy(p) === undefined),
      )
      .map((page) => ({ page, on: on.has(page.name) }))
      .sort((a, b) => Number(b.on) - Number(a.on) || a.page.title.localeCompare(b.page.title));
  }

  /** Changes each at its place on its page, as a layer says it. */
  placed(changes: readonly SetupChange[]): SetupChange[] {
    return changes.map((c) => ({ ...c, path: this.placeOf(c.page, c.path) }));
  }

  /** Open changes set on a setup or a layer page there already, with an Undo (decision 211). */
  layOn(page: LibraryPage, changes: readonly SetupChange[]) {
    const say = `${page.title} sets ${changes.length} more value${changes.length === 1 ? '' : 's'}.`;
    if (page.kind === 'setup') return this.setChanges(page as SetupPage, laidOn((page as SetupPage).changes ?? [], changes), say);
    return editPage(
      'Setting its values…',
      page,
      this.#setTo(page, (there) => laidOn(there, changes)),
      say,
    );
  }

  /** Open changes kept as a layer page of their own (decision 211), below the page they are all of, else among the layers. */
  async newLayer(title: string, changes: readonly SetupChange[]): Promise<string | undefined> {
    const pages = [...new Set(changes.map((c) => c.page))];
    const base = `${pages.length === 1 ? pages[0] : 'layers'}/${slug(title, 'layer')}`;
    let name = base;
    // (a name that would make it its page's audition or draft is another's)
    const kept = (n: string) => session.taken(n) || /\/(audition|draft)$/.test(n);
    for (let i = 2; kept(name); i++) name = `${base}-${i}`;
    const ok = await session.task(`Saving the layer ${title}…`, async () => {
      const data = writePage({ frontmatter: { kind: 'layer', title, added: now(), ...setKeys({}, () => changes) }, body: '' });
      await keep({ say: `Saved ${name}.`, creates: [`${name}.md`], write: [{ path: `${name}.md`, data }] });
    });
    return ok ? name : undefined;
  }

  /** Values taken out of the layers that set them, each named with its page, as one change with an Undo (decision 211). */
  takeOut(from: readonly { readonly change: SetupChange; readonly by: string }[]) {
    const pages = [...new Set(from.map((x) => x.by))].flatMap((n) => this.#pageOf(n) ?? []);
    const left = (name: string, there: readonly SetupChange[]) => there.filter((c) => !from.some((x) => x.by === name && sameAddress(x.change, c)));
    return editPages(
      'Changing what it changes…',
      pages,
      (t, p) =>
        p.kind === 'setup'
          ? this.#layersTo(p as SetupPage, { ...((p as SetupPage).layers ? { layers: (p as SetupPage).layers! } : {}), changes: left(p.name, (p as SetupPage).changes ?? []) })(t)
          : this.#setTo(p, (there) => left(p.name, there))(t),
      `${pages.map((p) => p.title).join(', ')} no longer set${pages.length === 1 ? 's' : ''} ${from.length} of these.`,
    );
  }

  /** A layer page's text with what it sets written anew. */
  #setTo(page: LibraryPage, change: (there: readonly SetupChange[]) => readonly SetupChange[]): Edit['rule'] {
    const keys = setKeys(page.meta, change);
    return (t) => {
      const r = withKey(t, 'set', keys.set);
      return 'text' in r ? withKey(r.text, 'was', keys.was) : r;
    };
  }

  /** A setup's changes to other pages set, with an Undo (decision 201). */
  setChanges(page: SetupPage, changes: readonly SetupChange[], say: string) {
    return editPage('Changing what it changes…', page, this.#layersTo(page, { ...(page.layers ? { layers: page.layers } : {}), changes }), say);
  }

  /** A layer's change let go of where the page says otherwise now ("Take the page's", decision 201): taken out of the layer that says it. */
  takePage(change: SetupChange) {
    const top = this.loadedPage();
    if (!top) return;
    return this.takeOut([{ change, by: this.folded(top).from.changes?.get(SETUP_KEYS.changes(change)) ?? top.name }]);
  }

  /** A setup's ranges set, with an Undo (decision 168, #234). */
  setRanges(page: SetupPage, ranges: readonly SetupRange[], say: string) {
    const yaml = this.yaml(page, { devices: page.devices, routes: page.routes, ranges }).ranges;
    return editPage('Changing its ranges…', page, (t) => withKey(t, 'ranges', yaml), say);
  }

  /** A setup's patch changed on its page, with an Undo (decision 095). */
  setPatch(page: SetupPage, patch: readonly PatchRoute[]) {
    const yaml = patch.length ? this.yaml(page, { devices: page.devices, routes: page.routes, patch }) : undefined;
    const n = patch.length;
    return editPage(
      'Changing the patch…',
      page,
      (t) => {
        const r = withKey(t, 'parts', yaml?.parts);
        return 'text' in r ? withKey(r.text, 'patch', yaml?.patch) : r;
      },
      n ? `${page.title} passes on ${n} crossing${n === 1 ? '' : 's'}.` : `${page.title} passes nothing on.`,
    );
  }

  /** Where a setup's clock goes and what stands in its way (decision 080), each device's clock settings as its state knows them (decision 074), else as it leaves the factory. */
  clock(setup: SetupShape, graph: Graph) {
    return clockPaths(setup.clock, graph, (node) => (isHost(node) ? undefined : states.of({ name: node })));
  }

  /** A setup's clock changed on its page, or (none) taken off, with an Undo (decision 080). */
  setClock(page: SetupPage, clock: SetupClock | undefined) {
    const { rule, say } = this.clockChanged(page, clock);
    return editPage('Changing the clock…', page, rule, say);
  }

  /** What a clock does to a setup's page's text, and says: the person's change and an agent's share it. */
  clockChanged(page: SetupPage, clock: SetupClock | undefined): Edit {
    const yaml = clock ? this.yaml(page, { devices: page.devices, routes: page.routes, clock }).clock : undefined;
    const say = clock
      ? `${page.title} runs on ${this.title(clock.leader)}'s clock${clock.followers.length ? `, ${clock.followers.map((f) => this.title(f)).join(', ')} following` : ''}.`
      : `${page.title} names no clock.`;
    return { rule: (t) => withKey(t, 'clock', yaml), say };
  }

  /** The setup a device's own graph is drawn in: the loaded one where it holds the device (this computer always), else what is plugged in now. */
  around(end: string): { readonly page?: SetupPage; readonly setup: SetupShape } {
    const page = this.loadedPage();
    return page && (isHost(end) || page.devices.includes(end)) ? { page, setup: this.folded(page).setup } : { setup: this.current() };
  }

  graph(setup: SetupShape): { readonly nodes: readonly Node[]; readonly wires: readonly Wire[] } {
    const pages = new Map(devices.pages().map((p) => [p.name, p]));
    // the computer's own interfaces drawn with the sides they have now: a tablet's speaker has no input (cell-universe#80)
    const sides = (n: string) => {
      const page = pages.get(n);
      const found = page && devices.audioFor(page);
      return found ? { input: !!found.input, output: !!found.output } : undefined;
    };
    return graphOf(setup, (n) => pages.get(n), driverFor, sides);
  }

  /** What is plugged in now, by device page. */
  plugged(): Plugged {
    const page = (n: string) => devices.pages().find((p) => p.name === n);
    return {
      // (one reached through a cable is there too, decision 213)
      midi: (n) => !!(page(n) && (devices.foundFor(page(n)!) || devices.reach(page(n)!, 'to') || devices.reach(page(n)!, 'from'))),
      audioIn: (n) => !!(page(n) && devices.audioFor(page(n)!)?.input),
      audioOut: (n) => !!(page(n) && devices.audioFor(page(n)!)?.output),
    };
  }

  title(node: string): string {
    return endTitle(node, (n) => devices.pages().find((p) => p.name === n)?.title, true);
  }

  /** Whether a wire can be checked here: a MIDI wire over USB by its driver's probe, an audio wire by listening where it ends. */
  checkable(wire: Wire, { wires, nodes }: Graph): boolean {
    if (wire.signal === 'midi') return wire.via === 'usb' && !!driverOf(this.#page(isHost(wire.from) ? wire.to : wire.from)?.driver ?? '')?.probe;
    const path = listenPath(wires, wire, nodes);
    return !!path && path.some((_, i) => !!this.#player(path, i));
  }

  /** The person's word on a wire: checked by ear or by eye, or not. */
  mark(wire: Wire, ok: boolean): void {
    this.#set([wire], ok, 'person', ok ? 'the person says it gets through' : 'the person says it does not get through');
  }

  forget(wire: Wire): void {
    const { [wire.key]: _, ...rest } = this.checks;
    this.checks = rest;
  }

  /** Checks a wire as it can be: a MIDI round trip, or a sound played and listened for; what goes wrong a problem shown. */
  async check(wire: Wire, graph: Graph): Promise<void> {
    try {
      await this.run(wire, graph);
    } catch (e) {
      session.problems = [e instanceof Error ? e.message : String(e)];
    }
  }

  /** A wire checked, as `check`, what goes wrong thrown: what an agent's call answers with (decision 064), its note played as `by`'s (decision 073). */
  async run(wire: Wire, graph: Graph, by: Actor = 'person'): Promise<void> {
    if (this.checking) throw new Error(`A wire is being checked already (${this.checking}).`);
    this.checking = wire.key;
    try {
      if (wire.signal === 'midi') await this.#probe(wire, graph.wires);
      else await this.#signal(wire, graph, by);
    } finally {
      this.checking = null;
    }
  }

  /** Saves a setup as a page under `setups/`, and returns its name. */
  async save(title: string, setup: SetupShape): Promise<string | undefined> {
    const { name, file } = this.saved(title, setup);
    const ok = await session.task(`Saving the setup ${title}…`, async () => {
      await keep({ say: `Saved ${name}.`, creates: [file.path], write: [file] });
    });
    return ok ? name : undefined;
  }

  /** A setup's page as saving writes it, under a name no page has: the person's save and an agent's share it. */
  saved(title: string, setup: SetupShape): { readonly name: string; readonly file: { readonly path: string; readonly data: string } } {
    const base = `setups/${slug(title, 'setup')}`;
    let name = base;
    for (let i = 2; session.library?.pages.has(name); i++) name = `${base}-${i}`;
    const kindOf = (n: string) => session.library?.pages.get(n)?.kind;
    return {
      name,
      file: {
        path: `${name}.md`,
        data: writePage({ frontmatter: setupFrontmatter(title, now(), setup, kindOf, this.#how()), body: 'What is plugged in, and how it is wired.\n' }),
      },
    };
  }

  /** A route added to a setup's page, its ends among its devices, with an Undo. */
  addRoute(page: SetupPage, route: Route) {
    const { rule, say } = this.routeAdded(page, route);
    return editPage('Adding a cable…', page, rule, say);
  }

  /** Routes added at once, as one change with one Undo (a probe's proposals, decision 099). */
  addRoutes(page: SetupPage, routes: readonly Route[]) {
    const { rule, say } = this.routesAdded(page, routes);
    return editPage(routes.length === 1 ? 'Adding a cable…' : 'Adding cables…', page, rule, say);
  }

  /** What adding a route does to a setup's page's text, and says: the person's Undo and an agent's change share it. */
  routeAdded(page: SetupPage, route: Route): Edit {
    return this.routesAdded(page, [route]);
  }

  routesAdded(page: SetupPage, routes: readonly Route[]): Edit {
    const ends = routes.flatMap((r) => [r.from, r.to]).filter((n) => !isHost(n));
    const next = { devices: [...new Set([...page.devices, ...ends])], routes: [...page.routes, ...routes] };
    const yaml = this.yaml(page, next);
    const one = routes.length === 1 ? routes[0]! : undefined;
    return {
      rule: (t) => {
        const a = withKey(t, 'devices', yaml.devices);
        return 'problem' in a ? a : withCables(a.text, yaml);
      },
      say: one ? `Added a cable from ${this.title(one.from)} to ${this.title(one.to)} to ${page.title}.` : `Added ${routes.length} cables to ${page.title}.`,
    };
  }

  /** Where the graph's nodes stand, kept on a setup's page, or (none) forgotten, with an Undo (decision 053). */
  keepPlaces(page: SetupPage, places: readonly Place[] | undefined) {
    const yaml = places && this.yaml(page, { devices: page.devices, routes: page.routes, places }).places;
    return editPage(
      places ? 'Keeping the places…' : 'Back to columns…',
      page,
      (t) => withKey(t, 'places', yaml),
      places ? `Kept where ${page.title}'s devices stand.` : `${page.title}'s devices stand in their columns again.`,
    );
  }

  /** What a setup's devices load, each planned against its state now (decision 074). */
  plans(page: Pick<SetupPage, 'loads' | 'changes'>): LoadPlan[] {
    return planLoads(
      page,
      (n) => session.library?.pages.get(n),
      driverFor,
      (d) => states.of({ name: d }),
      channelsSet,
    );
  }

  /**
   * A setup's loads applied (decision 074): every device's part planned as one diff, the whole asked once, each device's
   * messages then sent as far as the actor's allowance goes; one change in the history whose Undo sends back what was
   * known before. Returns what was done, in words, or why nothing was. A preset's page sends itself as a load of its own,
   * named by no setup.
   */
  async load(page: Pick<SetupPage, 'title' | 'loads' | 'changes'> & { readonly name?: string }, by: Actor = 'person'): Promise<string> {
    const plans = this.plans(page);
    if (!plans.length) return `${page.title} loads nothing: say what each device loads first.`;
    const blocked = plans.filter((p) => p.problems.length);
    if (blocked.length) return `Not loaded: ${blocked.map((p) => loadWords(p, this.title(p.device))).join(' ')}`;
    const pageOf = (p: LoadPlan) => this.#page(p.device)!;
    const away = plans.filter((p) => (p.whole ? !devices.foundFor(pageOf(p)) : p.messages.length && !devices.takes(pageOf(p))));
    if (away.length) return `Not loaded: ${away.map((p) => this.title(p.device)).join(', ')} not plugged in.`;
    // a page loaded whole is a parameter set (decision 073), as the working memory's Load judges it
    const wholes = plans.filter((p) => p.whole);
    const unable = wholes.filter((p) => !wholeLoaderOf(pageOf(p).driver));
    if (unable.length) return `Not loaded: nothing here loads a page whole into ${unable.map((p) => this.title(p.device)).join(', ')}.`;
    const impact = mostOf([...plans.flatMap((p) => p.messages.map((m) => devices.impactOf(pageOf(p), [...m]).impact)), ...(wholes.length ? (['parameter'] as const) : [])]);
    if (plans.some((p) => p.messages.length || p.whole) && verdictFor(by, impact) === 'never')
      return `Not loaded: ${IMPACT_WORDS[impact].label.toLowerCase()} is past what Settings → Acting on devices allows ${by === 'agent' ? 'an agent' : 'you'} here.`;
    const yes = await dialogs.ask({
      title: `Load ${page.title}?`,
      body: `Each device is set as the setup says, in this order. What is set over MIDI goes at once; Undo sends back what was known before.`,
      list: plans.map((p) => loadWords(p, this.title(p.device))),
      confirm: 'Load',
    });
    if (!yes) return 'Not loaded: the person said no.';
    for (const p of plans) for (const m of p.messages) if (!devices.play(pageOf(p), m, undefined, by, true)) return `Stopped: ${this.title(p.device)} refused or went away.`;
    // then each page loaded whole, after its part's recall, what the part held kept first by its loader
    const loaded: LoadPlan[] = [];
    for (const p of wholes) {
      const preset = session.library?.pages.get(p.whole!.preset);
      const ok = preset && isItem(preset) && (await wholeLoaderOf(pageOf(p).driver)!.load(pageOf(p), p.whole!.part, preset));
      if (!ok) return `Stopped: ${p.whole!.title} didn’t load into ${this.title(p.device)}’s ${p.whole!.label}${loaded.length ? '; what loaded before it stays' : ''}.`;
      loaded.push(p);
    }
    const menus = plans.flatMap((p) => p.unsendable.map((id) => `${this.title(p.device)}’s ${p.changes.find((c) => c.parameter.id === id)?.parameter.name ?? id}`));
    const said = `Loaded ${page.title}.${menus.length ? ` To set by hand on the device: ${menus.join(', ')}.` : ''}`;
    const backs = plans.filter((p) => Object.keys(p.back).length);
    const undo = async () => {
      // what each part held before is loaded back first, then the values known before are sent over it
      for (const p of [...loaded].reverse())
        if (!(await wholeLoaderOf(pageOf(p).driver)!.back(pageOf(p), p.whole!.part)))
          throw new Error(`${this.title(p.device)}’s ${p.whole!.label} could not be given back what it held.`);
      this.#back(backs.map((p) => ({ device: pageOf(p), back: p.back })));
    };
    const c = backs.length || loaded.length ? changes.device(said, undo, by === 'agent' ? 'agent' : 'person') : null;
    notify(said, 'ok', c ? undoAction(() => c.id) : undefined);
    // a preset sent on its own (decision 145) is a load of no setup: no setup is the one loaded after it
    if (page.name) this.setLoaded(page.name);
    return said;
  }

  /** Each device's values sent back as known before a load, as far as MIDI reaches; refused where one is unplugged. */
  #back(backs: readonly { readonly device: DevicePage; readonly back: Readonly<Record<string, number>> }[]): void {
    for (const { device, back } of backs) {
      const parameters = driverFor(device)?.parameters ?? [];
      const messages = messagesFor(diff(states.of(device), parameters, back).changes, channelsSet(device));
      for (const m of messages) if (!devices.play(device, m, undefined, 'person', true)) throw new Error(`${device.title} is not plugged in.`);
    }
  }

  /** What a device loads in a setup set, or taken off with `null`, on its page with an Undo. */
  setLoad(page: SetupPage, device: string, part: string | undefined, load: Omit<Load, 'device' | 'part'> | null) {
    const { rule, say } = this.loadChanged(page, device, part, load);
    return editPage('Changing what a device loads…', page, rule, say);
  }

  /** A setup's loads in another order, the order they are sent in (decision 152), with an Undo. */
  moveLoad(page: SetupPage, from: number, to: number) {
    const loads = [...(page.loads ?? [])];
    if (from < 0 || from >= loads.length || to < 0 || to >= loads.length || from === to) return Promise.resolve(false);
    const [moved] = loads.splice(from, 1);
    loads.splice(to, 0, moved!);
    const yaml = this.yaml(page, { devices: page.devices, routes: page.routes, loads }).loads;
    return editPage('Moving a load…', page, (t) => withKey(t, 'loads', yaml), `${this.title(moved!.device)} loads ${to < from ? 'earlier' : 'later'} in ${page.title}.`);
  }

  /** A device's slot in words, as its driver's parameter that recalls names it: SCENE B. */
  #slotWords(device: string, part: string | undefined, slot: number): string {
    const page = this.#page(device);
    const recaller = (page && driverFor(page)?.parameters)?.find((p) => p.recalls && (part === undefined || partOfParameter(p) === part));
    return recaller ? `${recaller.name} ${valueWords(recaller, slot)}` : `slot ${slot}`;
  }

  /** What setting a device's load does to a setup's page's text, and says. */
  loadChanged(page: SetupPage, device: string, part: string | undefined, load: Omit<Load, 'device' | 'part'> | null): Edit {
    const rest = (page.loads ?? []).filter((l) => !(l.device === device && l.part === part));
    const loads = load && (load.slot !== undefined || load.preset) ? [...rest, { device, ...(part ? { part } : {}), ...load }] : rest;
    const yaml = loads.length ? this.yaml(page, { devices: page.devices, routes: page.routes, loads }).loads : undefined;
    const what = !load
      ? 'nothing'
      : [load.slot !== undefined ? this.#slotWords(device, part, load.slot) : '', load.preset ? (session.library?.pages.get(load.preset)?.title ?? load.preset) : '']
          .filter(Boolean)
          .join(', then ');
    return { rule: (t) => withKey(t, 'loads', yaml), say: `${this.title(device)} loads ${what} in ${page.title}.` };
  }

  /** A jack used in another of its modes on a setup's page, with an Undo (decision 055); its first mode is written as no entry. */
  setMode(page: SetupPage, node: Node, jack: Jack, mode: string) {
    const { rule, say } = this.modeChanged(page, node, jack, mode);
    return editPage('Changing a jack’s mode…', page, rule, say);
  }

  /** What using a jack in a mode does to a setup's page's text, and says. */
  modeChanged(page: SetupPage, node: Node, jack: Jack, mode: string): Edit {
    const rest = (page.modes ?? []).filter((m) => !(m.device === node.id && m.jack === jack.id));
    const modes = jack.modes[0]?.id === mode ? rest : [...rest, { device: node.id, jack: jack.id, mode }];
    const label = jack.modes.find((m) => m.id === mode)?.label ?? mode;
    const yaml = modes.length ? this.yaml(page, { devices: page.devices, routes: page.routes, modes }).modes : undefined;
    return { rule: (t) => withKey(t, 'modes', yaml), say: `${node.title}'s ${jack.label} is used as ${label} in ${page.title}.` };
  }

  /** The channels a route takes set on a setup's page (cell-universe#204), none for all of each, with an Undo. */
  setChannels(page: SetupPage, route: Route, channels: RouteChannels | undefined) {
    const { rule, say } = this.channelsSet(page, route, channels);
    return editPage('Setting the channels…', page, rule, say);
  }

  /** What setting a route's channels does to a setup's page's text, and says. */
  channelsSet(page: SetupPage, route: Route, channels: RouteChannels | undefined): Edit {
    const routes = page.routes.map((r) => {
      if (r !== route) return r;
      const { channels: _, ...rest } = r;
      return channels ? { ...rest, channels } : rest;
    });
    return {
      rule: (t) => withCables(t, this.yaml(page, { devices: page.devices, routes })),
      say: `The cable from ${this.title(route.from)} to ${this.title(route.to)} takes ${channels ? 'the channels chosen' : 'every channel, each to its own'}.`,
    };
  }

  /** A route taken off a setup's page, with an Undo. */
  removeRoute(page: SetupPage, route: Route) {
    const { rule, say } = this.routeRemoved(page, route);
    return editPage('Removing a cable…', page, rule, say);
  }

  /** What taking a route off does to a setup's page's text, and says. */
  routeRemoved(page: SetupPage, route: Route): Edit {
    const routes = page.routes.filter((r) => r !== route);
    return {
      rule: (t) => withCables(t, this.yaml(page, { devices: page.devices, routes })),
      say: `Removed the cable from ${this.title(route.from)} to ${this.title(route.to)}.`,
    };
  }

  #page(name: string): DevicePage | undefined {
    return devices.pages().find((p) => p.name === name);
  }

  #set(wires: readonly Wire[], ok: boolean, how: WireCheck['how'], detail: string): void {
    const at = now();
    this.checks = { ...this.checks, ...Object.fromEntries(wires.map((w) => [w.key, { ok, how, at, detail }])) };
  }

  /** A driver's round trip over USB MIDI: a reply needs both ways, so both wires take what it found. */
  async #probe(wire: Wire, wires: readonly Wire[]): Promise<void> {
    const name = isHost(wire.from) ? wire.to : wire.from;
    const page = this.#page(name);
    const driver = page && driverFor(page);
    if (!page || !driver?.probe) throw new Error(`Nothing here can ask ${this.title(name)} for an answer over MIDI.`);
    const answered = await devices.withLink(page, (link) => driver.probe!(link));
    if (typeof answered === 'string') throw new Error(answered);
    const both = wires.filter((w) => w.signal === 'midi' && w.via === 'usb' && (w.from === name || w.to === name));
    this.#set(both, answered, 'probe', answered ? `${page.title} answered over MIDI` : `${page.title} did not answer over MIDI within a second`);
  }

  /** Whether a source can be played: a device's documented note over MIDI, or the computer's tone to an interface's output. */
  #player(path: readonly Wire[], i: number, by: Actor = 'person'): (() => void) | undefined {
    const from = path[i]!.from;
    if (isHost(from)) {
      // played from the computer: by its own interface's output where the wire leaves one, else by the device's own USB audio
      const via = this.#page(path[i]!.port ?? path[i]!.to);
      const out = via && devices.audioFor(via)?.output;
      return out ? () => void tone(out.id) : undefined;
    }
    const page = this.#page(from);
    const trigger = page && driverFor(page)?.trigger;
    if (!page || !trigger || !devices.foundFor(page)) return undefined;
    return () => {
      const release = hold(trigger.note, trigger.velocity, { send: (data) => void devices.play(page, data, undefined, by) }, trigger.channel);
      setTimeout(release, 400);
    };
  }

  /**
   * A sound played at the wire's start and listened for where the route enters the computer; not heard, each source
   * further on is played in turn, so the first heard shows where the signal stops (`narrow`).
   */
  async #signal(wire: Wire, { wires, nodes }: Graph, by: Actor): Promise<void> {
    const path = listenPath(wires, wire, nodes);
    if (!path) throw new Error(`Nothing hears ${this.title(wire.to)}: no cable from it reaches the computer's audio input.`);
    // heard where the last wire enters the computer: its own interface's input, or the device's own USB audio
    const last = path[path.length - 1]!;
    const at = this.#page(last.port ?? last.from);
    const input = at && devices.audioFor(at)?.input;
    if (!input) throw new Error(`${at ? at.title : 'The interface'}'s input is not plugged in, or not named yet: allow an input in Record.`);
    // whether the first source answers MIDI, asked first, so a sound not heard can say whether it was played at all
    const first = path[0]!.from;
    const firstPage = isHost(first) ? undefined : this.#page(first);
    if (firstPage && driverFor(firstPage)?.probe && devices.foundFor(firstPage)) {
      const toIt = wires.find((w) => w.key === `midi:usb:computer>${first}`);
      if (toIt) await this.#probe(toIt, wires);
    }
    // a source that can't be played counts as heard when every wire from it on was checked this session, by any means
    const before = (i: number) => path.slice(i).every((w) => this.checks[w.key]?.ok);
    const results: (boolean | 'earlier' | undefined)[] = [];
    for (let i = 0; i < path.length; i++) {
      const play = this.#player(path, i, by);
      if (!play) {
        results.push(i > 0 && before(i) ? 'earlier' : undefined);
        if (results[i]) break;
        continue;
      }
      const level = await listen(input.id, play);
      results.push(heard(level.before, level.after));
      if (results[i]) break;
    }
    if (results.every((r) => r === undefined))
      throw new Error(`Nothing on the way to ${at!.title} can be played from here: play ${this.title(path[0]!.from)} by hand and mark the wire.`);
    const answers = isHost(first) ? undefined : this.checks[`midi:usb:${first}>computer`]?.ok;
    const found = narrow(
      path,
      results,
      (n) => this.title(n),
      answers,
      (w, side) => w.route && this.jackSaid(w.route, side),
    );
    for (const w of found.verified) if (results[0] === true || !this.checks[w.key]?.ok) this.#set([w], true, 'signal', found.sentence);
    if (found.failed) this.#set([found.failed], false, 'signal', found.sentence);
    // not narrowed to one wire: the one checked carries the finding, the rest stay as they were
    if (results[0] !== true && !found.failed) this.#set([wire], false, 'signal', found.sentence);
    this.findings = { ...this.findings, [wire.key]: found.sentence };
  }
}

export const setups = new Setups();

// the current setup changed as any page is kept first, under a title the person gives (decision 167's way, for setups)
drawsPage(NOW, {
  kept: (title) => {
    const { name, file } = setups.saved(title, setups.current());
    return { name, data: file.data };
  },
  title: 'Studio',
  about:
    'What is plugged in now is drawn by the app. Changing it keeps it as a setup of its own, with the change, to declare how the devices are cabled and check it again whenever it is plugged in.',
});
