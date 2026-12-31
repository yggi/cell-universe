<script lang="ts">
  import { typing, TreeEntry, Chip, Count, Dot, TreeView, type TreeNode } from '@yggi/cell-ui/ui';
  import Icon from './Icon.svelte';
  import type { IconName } from './icons';
  import { activitiesHere, dropOn, holdingScreens, subPagesHere, TIER_LABELS, tiersHere, takesHere, type DoGroup, type Subject } from './contrib';
  import { selection } from './selection.svelte';
  // The library as one tree (decision 017, its sidebar one tree since 032): searched and filtered at its top, then the
  // devices with what each holds (the bundles laid out for its driver, its snapshots, the instruments of its engines),
  // every page by kind and folder, a crate or a bundle opening onto what it holds, and the tags as a folder. A head opens
  // its view, a page opens in the view, a folder its own page (decision 108), a page can be dragged onto a crate, a
  // bundle or the composer's slots. Each row reads as decision 096 has it: a device by its icon and where it is, those away folded under Offline unless the loaded
  // setup expects them, then warned; a recording or a score heard from its row; a setup's devices counted, the loaded one marked.
  import { draftedBy, driverFor, isOwnInterface, slotted, VIEWS_FOLDER, type CratePage, type DevicePage, type LibraryPage, type SetupPage, tagCounts } from '../core';
  import { hostPage } from './host-page';
  import CrateIcon from './CrateIcon.svelte';
  import { attention } from './attention/attention.svelte';
  import DeviceIcon from './item/DeviceIcon.svelte';
  import { deviceAtAGlance } from './item/device';
  import { audible, hearing } from './item/hearing.svelte';
  import PlayButton from './item/PlayButton.svelte';
  import { setups } from './setups.svelte';
  import { drafts } from './drafts.svelte';
  import { listed, pageNamed, remotes } from './remotes.svelte';
  import { devices } from './devices.svelte';
  import { folderOf, KIND_ORDER, pluralOf, lengthOf, seconds, type PageKind } from './kinds';
  import KindTag from './KindTag.svelte';
  import { heldGroups, ownerOf } from './relations.svelte';
  import { DRAG } from './dnd';
  import Waveicon from './Waveicon.svelte';
  import { route, viewOf, VIEWS, type View } from './route.svelte';
  import { session } from './session.svelte';
  import { find } from './find.svelte';
  import { clocks } from './clock.svelte';
  import { SETUP_TIERS, setupSubs } from './setups/tiers';

  let { onpicked }: { onpicked?: () => void } = $props();

  let showFilters = $state(false);
  /** What the person opened or closed; anything else is open when it holds the open page. */
  let toggled = $state<Record<string, boolean>>({});
  /** The row last chosen, so a page opened from a crate stays chosen there and not only in its kind. */
  let chosen = $state<string | null>(null);
  let search = $state<HTMLInputElement>();

  const map = $derived(session.library?.pages ?? new Map<string, LibraryPage>());
  // (a draft is among the open changes, its page marked here; no row of its own, decision 211)
  const all = $derived([...map.values()].filter((p) => draftedBy(p) === undefined));
  /** A repository's pages that stand in the lists (decision 043), under their kinds' heads beside the person's. */
  const listedRemote = $derived(remotes.all.filter(listed));
  const present = $derived(KIND_ORDER.filter((k) => all.some((p) => p.kind === k)));
  const tagsCounted = $derived(tagCounts(all));
  const q = $derived(find.query.trim().toLowerCase());
  const filtering = $derived(find.active);
  const filters = $derived(find.kinds.length + (find.tag ? 1 : 0));
  const matches = (p: LibraryPage) => find.matches(p);
  const shownCount = $derived(all.filter(matches).length);

  type Row =
    | { readonly t: 'group'; readonly view: View; readonly label: string; readonly kind?: PageKind; readonly icon?: IconName; readonly count: number }
    | { readonly t: 'sub'; readonly label: string; readonly count: number }
    /** A part of a page, a page of its own (decision 091): a device's side, or a thing done with it. */
    | { readonly t: 'part'; readonly page: LibraryPage; readonly part: string; readonly label: string; readonly count?: number; readonly icon?: IconName }
    /** A folder; `internal` the app's own (`views/`, its views' and screens' pages), shown last, folded and faded (#229). */
    | { readonly t: 'folder'; readonly path: string; readonly count: number; readonly internal?: boolean }
    | { readonly t: 'tag'; readonly tag: string; readonly count: number }
    /** The rows past a head's first few, as one row that opens its view (decision 043). */
    | { readonly t: 'more'; readonly view: View; readonly page: string | null; readonly count: number }
    | { readonly t: 'page'; readonly page: LibraryPage; readonly home: boolean; readonly mixed: boolean; readonly as?: string }
    /** A view that isn't a page: the home, the setup plugged in now, Record, Import. */
    | { readonly t: 'view'; readonly view: View; readonly label: string; readonly icon: IconName; readonly count?: number; readonly live?: boolean };
  type Node = TreeNode<Row>;

  /** The views of doing, at the tree's foot. */
  const DOING: readonly { view: View; label: string; icon: IconName }[] = [
    { view: 'record', label: 'Record', icon: 'record' },
    { view: 'import', label: 'Import', icon: 'import' },
    { view: 'midi', label: 'MIDI log', icon: 'log' },
    { view: 'settings', label: 'Settings', icon: 'settings' },
  ];
  const byTitle = (a: LibraryPage, b: LibraryPage) => a.title.localeCompare(b.title, undefined, { numeric: true });
  /** Deeper than this a crate or a bundle in a crate or a bundle is a leaf. */
  const DEPTH = 3;
  /** A head or a folder shows this many pages, the rest one row that opens its view: a list of thousands is the view's (decision 043). */
  const TREE_SHOWS = 30;

  /** The devices the loaded setup and the clock expect (decision 096), and those of them away. */
  const expected = $derived(setups.expected());
  const missing = $derived(all.filter((p): p is DevicePage => p.kind === 'device' && expected.has(p.name) && !devices.online(p as DevicePage)));
  const loadedSetup = $derived(setups.loadedPage());
  /** Why a device is expected, in words. */
  const expectedBy = (name: string): string =>
    loadedSetup?.devices.includes(name)
      ? `${loadedSetup.title} expects it`
      : clocks.chosen?.leader === name
        ? 'it leads the clock'
        : clocks.chosen?.followers.includes(name)
          ? 'it follows the clock'
          : 'the app’s patch passes its MIDI';
  /** A setup's devices, and how many of them are here. */
  const setupHere = (p: SetupPage) => {
    const named = p.devices.filter((n) => map.get(n)?.kind === 'device');
    return { all: named.length, here: named.filter((n) => devices.online(map.get(n) as DevicePage)).length };
  };

  const tree = $derived.by((): Node[] => {
    if (!session.library) return [];
    /** A page's row: a device opens onto what it holds, a crate or a bundle onto its pages; pruned to what matches. */
    const pageNode = (p: LibraryPage, parent: string, home: boolean, mixed: boolean, depth = 0, seen: ReadonlySet<string> = new Set()): Node | null => {
      const id = `${parent}>${p.name}`;
      const within = new Set([...seen, p.name]);
      let children: Node[] = [];
      if (p.kind === 'repository') children = remoteKids(p, id);
      else if (p.kind === 'device') children = deviceKids(p, id, within);
      else if (depth < DEPTH) {
        // what a page holds, by its relations: a crate its members, a device its snapshots and what is for it
        const groups = heldGroups(p)
          .map((g) => ({
            g,
            kids: g.pages
              .filter((x) => !within.has(x.name))
              .sort(byTitle)
              .map((x) => pageNode(x, `${id}/${g.dir}:${g.key}`, ownerOf(x)?.name === p.name, true, depth + 1, within))
              .filter((x): x is Node => !!x),
          }))
          .filter((x) => x.kids.length);
        children =
          groups.length === 1
            ? groups[0]!.kids
            : groups.map(({ g, kids }): Node => ({ id: `${id}/${g.dir}:${g.key}`, label: g.label, data: { t: 'sub', label: g.label, count: kids.length }, children: kids }));
      }
      // a setup opens onto its tiers first, then what it holds
      if (p.kind === 'setup') children = [...setupTiers(p as SetupPage, id), ...children];
      if (filtering && !matches(p) && !children.length) return null;
      return { id, label: p.title, data: { t: 'page', page: p, home, mixed }, children };
    };
    /**
     * A device's tiers, each a branch under it (decisions 091, 130 and 147): Play, Edit and Manage, each sub-page a row;
     * Edit's Voices holds what is on it as last read (the library's pages kept for its slots, in their order) and the
     * pages made or kept for it. Each tier is there while something is done in it, so the person always finds them.
     */
    const deviceKids = (p: LibraryPage, id: string, within: ReadonlySet<string>): Node[] => {
      const groups = heldGroups(p);
      const forIt = [...(groups.find((g) => g.key === 'for')?.pages ?? [])].sort(byTitle);
      const node = (x: LibraryPage, at: string) => pageNode(x, at, ownerOf(x)?.name === p.name, true, 1, within);
      const kids = (list: readonly LibraryPage[], at: string) => list.map((x) => node(x, at)).filter((x): x is Node => !!x);
      const held = p.kind === 'device' ? devices.onIt(p).flatMap((x) => (x.page && !within.has(x.page.name) ? [x.page] : [])) : [];
      const subject = { type: 'page' as const, page: p };
      const done = activitiesHere(subject);
      const host = p.kind === 'device' && !!driverFor(p as DevicePage)?.unclaimed?.audio;
      const tier = (where: DoGroup): Node => {
        // the sub-pages its tabs show (decision 215), one the tier itself is being the tier's row
        const nodes = subPagesHere(subject, where, done)
          .filter((x) => x.at !== where)
          .map((x): Node => {
            const at = `${id}/${x.at}`;
            const below =
              x.id === 'voices'
                ? [...kids(held, `${at}/on`), ...kids(forIt, `${at}/for`)]
                : x.id === 'audio' && host
                  ? kids(devices.interfacePages().sort(byTitle), `${at}/interfaces`)
                  : [];
            return {
              id: at,
              label: x.label,
              data: { t: 'part', page: p, part: x.at, label: x.label, ...(x.icon ? { icon: x.icon } : {}), ...(below.length ? { count: below.length } : {}) },
              ...(below.length ? { children: below } : {}),
            };
          });
        return {
          id: `${id}/${where}`,
          label: TIER_LABELS[where],
          data: { t: 'part', page: p, part: where, label: TIER_LABELS[where], count: nodes.length },
          ...(nodes.length ? { children: nodes } : {}),
        };
      };
      return tiersHere({ type: 'page', page: p }).map(tier);
    };
    /**
     * A setup's tiers, each a branch under it (decision 156): Devices with a row a device in it, Cables with Patch and
     * Clock, Settings with Controls and Modes; each tier is its first sub-page, as a device's are.
     */
    const setupTiers = (p: SetupPage, id: string): Node[] =>
      SETUP_TIERS.map((t): Node => {
        const subs = setupSubs(p, t.id).map((x): Node => ({
          id: `${id}/${t.id}/${x.id}`,
          label: x.label,
          data: { t: 'part', page: p, part: `${t.id}/${x.id}`, label: x.label, icon: x.icon ?? 'device' },
        }));
        return {
          id: `${id}/${t.id}`,
          label: t.label,
          data: { t: 'part', page: p, part: t.id, label: t.label, count: subs.length },
          ...(subs.length ? { children: subs } : {}),
        };
      });
    /** A remote repository's pages (decision 040): its crates and bundles, each with its pages; pruned to what matches. */
    const remoteKids = (p: LibraryPage, id: string): Node[] => {
      const all = remotes.of(p.name);
      const byName = new Map(all.map((x) => [x.name, x]));
      return all
        .filter((h) => h.kind === 'crate' || h.kind === 'bundle')
        .sort(byTitle)
        .map((h): Node | null => {
          const names = h.kind === 'crate' ? h.members : h.kind === 'bundle' ? slotted(h.slots) : [];
          const kids = names
            .map((n) => byName.get(n))
            .filter((x): x is LibraryPage => !!x && (!filtering || matches(x)))
            .map((x): Node => ({ id: `${id}/${h.name}>${x.name}`, label: x.title, data: { t: 'page', page: x, home: true, mixed: true } }));
          if (filtering && !kids.length && !matches(h)) return null;
          return { id: `${id}>${h.name}`, label: h.title, data: { t: 'page', page: h, home: true, mixed: true }, children: kids };
        })
        .filter((x): x is Node => !!x);
    };
    /** A list of rows cut at its first few, the rest one row that opens `view` (the tree isn't built again as the person moves). */
    const capped = (list: Node[], parent: string, view: View, page: string | null = null): Node[] => {
      if (list.length <= TREE_SHOWS) return list;
      const kept = list.slice(0, TREE_SHOWS);
      return [...kept, { id: `${parent}/…more`, label: 'more', data: { t: 'more', view, page, count: list.length - kept.length } }];
    };
    /** Pages under a head, by folder when they are in more than one. */
    const byFolder = (pages: LibraryPage[], parent: string): Node[] => {
      const view = viewOf(pages[0]?.kind ?? '');
      const nodes = pages
        .sort(byTitle)
        .map((p) => ({ p, n: pageNode(p, parent, true, false) }))
        .filter((x): x is { p: LibraryPage; n: Node } => !!x.n);
      const by = new Map<string, Node[]>();
      for (const { p, n } of nodes) by.set(folderOf(p.name), [...(by.get(folderOf(p.name)) ?? []), n]);
      if (by.size <= 1)
        return capped(
          nodes.map((x) => x.n),
          parent,
          view,
        );
      return [...by]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([dir, list]): Node => ({
          id: `${parent}/${dir || '.'}`,
          label: dir || '/',
          data: { t: 'folder', path: dir, count: list.length },
          children: capped(list, `${parent}/${dir || '.'}`, view),
        }));
    };
    const count = (nodes: readonly Node[]): number => nodes.reduce((s, n) => s + (n.data.t === 'folder' || n.data.t === 'more' ? n.data.count : 1), 0);

    // the home first (decision 089), the way back from anywhere in the library
    const out: Node[] = filtering ? [] : [{ id: 'home', label: 'Home', data: { t: 'view', view: 'overview', label: 'Home', icon: 'home' } }];
    // the devices here (or expected and missed) first, the others folded under Offline (decision 096)
    // this computer first, always here (decision 167); its own interfaces are its ports, rows of its Manage › Audio
    const mine = all.filter((p) => p.kind === 'device' && !isOwnInterface(driverFor(p as DevicePage)) && !driverFor(p as DevicePage)?.host).sort(byTitle);
    const here = mine.filter((p) => devices.online(p as DevicePage) || expected.has(p.name));
    const away = mine.filter((p) => !here.includes(p));
    const devs = [hostPage(), ...here].map((d) => pageNode(d, 'devices', true, false)).filter((x): x is Node => !!x);
    const awayKids = away.map((d) => pageNode(d, 'devices/offline', true, false)).filter((x): x is Node => !!x);
    if (awayKids.length) devs.push({ id: 'devices/offline', label: 'Offline', data: { t: 'sub', label: 'Offline', count: awayKids.length }, children: awayKids });
    if (devs.length || !filtering)
      out.push({ id: 'devices', label: 'Devices', data: { t: 'group', view: 'devices', label: 'Devices', kind: 'device', count: mine.length }, children: devs });

    // setups (decision 048): the one plugged in now first among them, a setup page the app draws (as this computer is
    // among the devices), then those saved, those that match what is plugged in first
    const saved = setups.byMatch(all.filter((p): p is SetupPage => p.kind === 'setup'));
    const setupKids = [...(filtering ? [] : [setups.nowPage()]), ...saved].map((x) => pageNode(x, 'setups', true, false)).filter((x): x is Node => !!x);
    if (setupKids.length || !filtering)
      out.push({ id: 'setups', label: 'Setups', data: { t: 'group', view: 'setups', label: 'Setups', kind: 'setup', count: saved.length }, children: setupKids });

    for (const kind of KIND_ORDER) {
      if (kind === 'device' || kind === 'setup') continue;
      // a snapshot is shown under its device, when that is in the library
      const pages = [...all.filter((p) => p.kind === kind && !ownerOf(p)), ...listedRemote.filter((p) => p.kind === kind)];
      // the app's own pages (the views' queries, the screens) one folder at the end, apart from the person's (#229)
      const own = pages.filter((p) => p.name.startsWith(`${VIEWS_FOLDER}/`));
      const children = byFolder(
        pages.filter((p) => !own.includes(p)),
        kind,
      );
      if (own.length) {
        const id = `${kind}/${VIEWS_FOLDER}`;
        const kids = own
          .sort((a, b) => folderOf(a.name).localeCompare(folderOf(b.name)) || byTitle(a, b))
          .map((p) => pageNode(p, id, true, false))
          .filter((x): x is Node => !!x);
        if (kids.length) children.push({ id, label: VIEWS_FOLDER, data: { t: 'folder', path: VIEWS_FOLDER, count: kids.length, internal: true }, children: kids });
      }
      // repositories stand even when there are none: adding one (cells, a space) starts there
      if (children.length || (kind === 'repository' && !filtering))
        out.push({ id: kind, label: pluralOf(kind), data: { t: 'group', view: viewOf(kind), label: pluralOf(kind), kind, count: count(children) }, children });
    }

    // the pages a view holds, again under its head where its own view of them opens (cells' pages, decision 042)
    for (const sc of holdingScreens()) {
      const kids = all
        .filter(sc.holds!)
        .sort(byTitle)
        .map((p) => pageNode(p, sc.view, false, true))
        .filter((x): x is Node => !!x);
      const label = VIEWS.find((v) => v.id === sc.view)?.label ?? sc.view;
      if (kids.length) out.push({ id: sc.view, label, data: { t: 'group', view: sc.view, label, icon: sc.icon, count: kids.length }, children: capped(kids, sc.view, sc.view) });
    }

    const tags = tagsCounted
      .map(([t]): Node | null => {
        const pages = all.filter((p) => p.tags.includes(t) && (!filtering || matches(p) || t.includes(q)));
        if (filtering && !pages.length) return null;
        const kids = capped(
          pages.sort(byTitle).map((p): Node => ({ id: `tags/${t}>${p.name}`, label: p.title, data: { t: 'page', page: p, home: false, mixed: true } })),
          `tags/${t}`,
          'tags',
          t,
        );
        return { id: `tags/${t}`, label: t, data: { t: 'tag', tag: t, count: pages.length }, children: kids };
      })
      .filter((x): x is Node => !!x);
    if (tags.length || (!filtering && tagsCounted.length))
      out.push({ id: 'tags', label: 'Tags', data: { t: 'group', view: 'tags', label: 'Tags', icon: 'tag', count: tags.length }, children: tags });
    // what the person does, beside what the library holds: on a phone the tree's drawer is the only way there
    if (!filtering) for (const d of DOING) out.push({ id: `do/${d.view}`, label: d.label, data: { t: 'view', ...d } });
    return out;
  });

  /** Every row's id with its parent's, to find what holds the open page. */
  const parents = $derived.by(() => {
    const up = new Map<string, string | null>();
    const walk = (list: readonly Node[], parent: string | null) => {
      for (const n of list) {
        up.set(n.id, parent);
        if (n.children) walk(n.children, n.id);
      }
    };
    walk(tree, null);
    return up;
  });
  const nodes = $derived.by(() => {
    const byId = new Map<string, Node>();
    const walk = (list: readonly Node[]) => {
      for (const n of list) {
        byId.set(n.id, n);
        if (n.children) walk(n.children);
      }
    };
    walk(tree);
    return byId;
  });
  /** The row that stands for the open page: the one chosen, else its home (its kind's, or its device's). */
  const current = $derived.by(() => {
    if (route.view === 'tags') return route.page ? `tags/${route.page}` : null;
    if (route.view === 'folders') {
      const path = route.page ?? '';
      const c = chosen && nodes.get(chosen);
      if (c && c.data.t === 'folder' && c.data.path === path) return c.id;
      for (const n of nodes.values()) if (n.data.t === 'folder' && n.data.path === path) return n.id;
      return null;
    }
    if (!route.page) return null;
    if (route.tier) {
      // (a section of a sub-page, or a place of it, is its sub-page's row)
      const parts = [...nodes.values()].flatMap((n) =>
        n.data.t === 'part' && n.data.page.name === route.page && `${route.tier}/`.startsWith(`${n.data.part}/`) ? [{ id: n.id, part: n.data.part }] : [],
      );
      const at = parts.sort((a, b) => b.part.length - a.part.length)[0];
      if (at) return at.id;
    }
    const c = chosen && nodes.get(chosen);
    if (c && c.data.t === 'page' && c.data.page.name === route.page) return c.id;
    for (const n of nodes.values()) if (n.data.t === 'page' && n.data.home && n.data.page.name === route.page) return n.id;
    return null;
  });
  const holding = $derived.by(() => {
    const open = new Set<string>();
    for (let id = current ? (parents.get(current) ?? null) : null; id; id = parents.get(id) ?? null) open.add(id);
    // a device opened shows what it holds
    if (current && nodes.get(current)?.data.t === 'page' && (nodes.get(current)!.data as { page: LibraryPage }).page.kind === 'device') open.add(current);
    if (!route.page) for (const n of tree) if (n.data.t === 'group' && n.data.view === route.view) open.add(n.id);
    open.add('devices');
    return open;
  });
  /** A head's few folders open by default. */
  const few = (n: Node) => n.data.t === 'folder' && !n.data.internal && (tree.find((t) => n.id.startsWith(`${t.id}/`))?.children?.length ?? 0) <= 3;
  /** Offline is open by itself only while nothing is here, so the devices aren't all hidden. */
  const offlineOpen = (n: Node) => n.id === 'devices/offline' && !devices.onlineCount() && !missing.length;
  const isOpen = (n: Node) => (filtering ? true : (toggled[n.id] ?? (holding.has(n.id) || few(n) || offlineOpen(n))));
  const flip = (n: Node) => (toggled = { ...toggled, [n.id]: !isOpen(n) });

  function activate(n: Node): void {
    const d = n.data;
    if (d.t === 'page') {
      chosen = n.id;
      route.go(viewOf(d.page.kind), d.page.name);
    } else if (d.t === 'part') route.go(viewOf(d.page.kind), d.page.name, d.part);
    else if (d.t === 'group' || d.t === 'view') route.go(d.view);
    else if (d.t === 'tag') route.go('tags', d.tag);
    else if (d.t === 'more') route.go(d.view, d.page);
    else if (d.t === 'folder') {
      // a folder opens its own page (decision 108), and opens in the tree to show what it holds
      chosen = n.id;
      if (!isOpen(n)) flip(n);
      route.go('folders', d.path || null);
    } else {
      flip(n);
      return;
    }
    onpicked?.();
  }
  const toggleKind = (k: PageKind) => (find.kinds = find.kinds.includes(k) ? find.kinds.filter((x) => x !== k) : [...find.kinds, k]);
  const clear = () => find.clear();

  function keys(e: KeyboardEvent) {
    const t = e.target as HTMLElement;
    if (e.key === '/' && !typing(t)) {
      e.preventDefault();
      search?.focus();
    }
  }
  // a row as a drop target (decision 038): a page or a tag, taking what its providers declare
  const targetOf = (n: Node): Subject | undefined =>
    n.data.t === 'page' ? { type: 'page', page: n.data.page } : n.data.t === 'tag' ? { type: 'tag', tag: n.data.tag } : undefined;
  /** A dragged page carries every ticked page with it when it is ticked. */
  const carried = (name: string) => (selection.has(name) ? selection.names.join('\n') : name);
</script>

<svelte:window onkeydown={keys} />

<div class="tree">
  <div class="find cell-ui-stack">
    <div class="searchrow">
      <div class="searchbox">
        <input
          type="search"
          placeholder="Search {all.length} pages"
          bind:this={search}
          bind:value={find.query}
          aria-label="Search the library"
          onkeydown={(e) => e.key === 'Escape' && clear()}
        />
        {#if !find.query}<kbd>/</kbd>{/if}
      </div>
      <button
        class="filterbtn"
        class:on={filters > 0}
        aria-expanded={showFilters}
        aria-controls="tree-filters"
        title="Filter by kind and tag"
        onclick={() => (showFilters = !showFilters)}
      >
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M2 3h12l-4.5 5.5V13l-3 1.5V8.5z" fill="none" stroke="currentColor" stroke-width="1.4" /></svg>
        <Count n={filters} />
        <span class="sr">Filters</span>
      </button>
    </div>
    {#if showFilters}
      <div class="cell-ui-stack" id="tree-filters">
        {#if present.length}
          <div class="chips cell-ui-row" role="group" aria-label="Kinds">
            {#each present as k (k)}
              <button class="kf" aria-pressed={find.kinds.includes(k)} onclick={() => toggleKind(k)} title={pluralOf(k)}><KindTag kind={k} /></button>
            {/each}
          </div>
        {/if}
        {#if tagsCounted.length}
          <div class="chips cell-ui-row" role="group" aria-label="Tags">
            {#each tagsCounted.slice(0, 16) as [t, n] (t)}
              <Chip pressed={find.tag === t} count={n} onclick={() => (find.tag = find.tag === t ? null : t)}>{t}</Chip>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
    {#if filtering}
      <p class="matched cell-ui-row">
        <span class="num">{shownCount}</span> of <span class="num">{all.length}</span>
        {#if find.folder}<Chip onclick={() => (find.folder = null)} title="Remove">in {find.folder}/ ✕</Chip>{/if}
        {#each find.kinds as k (k)}<Chip onclick={() => toggleKind(k)} title="Remove">{pluralOf(k)} ✕</Chip>{/each}
        {#if find.tag}<Chip onclick={() => (find.tag = null)} title="Remove">#{find.tag} ✕</Chip>{/if}
        <button class="ghost clear" onclick={clear}>Clear</button>
      </p>
    {/if}
  </div>

  <div class="pages">
    {#if !session.library}
      <p class="soft pad">{session.busy ? 'Opening…' : 'No library.'}</p>
    {:else if !tree.length}
      <p class="soft pad">{all.length ? 'Nothing matches.' : 'The library is empty: import something.'}</p>
    {:else}
      <TreeView
        nodes={tree}
        label="The library"
        dragType={DRAG.page}
        selected={(n) => n.id === current || (n.data.t === 'view' && route.view === n.data.view && !route.page)}
        {isOpen}
        toggle={flip}
        onactivate={activate}
        dragData={(n) => (n.data.t === 'page' && n.data.page.kind !== 'device' ? carried(n.data.page.name) : undefined)}
        canDrop={(n) => !!targetOf(n) && takesHere(targetOf(n)!).length > 0}
        ondropData={(n, names) => {
          const s = targetOf(n);
          if (s) dropOn(s, names.split('\n'), pageNamed);
        }}
      >
        {#snippet row(n)}
          {@const d = n.data}
          {#if d.t === 'group'}
            {@const devs = d.view === 'devices'}
            <span class="head" class:here={route.view === d.view && !route.page}>
              <TreeEntry
                title={d.label}
                strong
                count={devs ? undefined : d.count}
                tone={devs && missing.length ? 'warn' : 'on'}
                alert={devs && missing.length ? `${missing.map((m) => m.title).join(', ')} expected and not here` : undefined}
              >
                {#snippet icon()}
                  {#if d.kind}<KindTag kind={d.kind} />{:else if d.icon}<span class="glyph"><Icon name={d.icon} size="1.2em" /></span>{/if}
                {/snippet}
              </TreeEntry>
              {#if devs && devices.onlineCount()}<span class="live" title="{devices.onlineCount()} online">
                  <Dot tone="on" />{devices.onlineCount()}
                </span>{/if}
              {#if devs}<span class="n num">{d.count}</span>{/if}
            </span>
          {:else if d.t === 'view'}
            <span class="head doing" class:here={route.view === d.view && !route.page}>
              <span class="glyph"><Icon name={d.icon} size="1.2em" /></span>
              <span class="t">{d.label}</span>
              {#if d.live}<span class="live" class:off={!d.count} title="{d.count ?? 0} online">
                  <Dot tone={d.count ? 'on' : 'off'} />{d.count ?? 0}
                </span>{:else if d.count !== undefined}<span class="n num">
                  {d.count}
                </span>{/if}
            </span>
          {:else if d.t === 'part'}
            <span class="sub part" class:thing={d.part.includes('/')}>
              {#if d.icon}<Icon name={d.icon} size="0.85em" />{/if}{d.label}
            </span>{#if d.count !== undefined}<span class="n num">{d.count}</span>{/if}
          {:else if d.t === 'sub'}
            <span class="sub">{d.label}</span><span class="n num">{d.count}</span>
          {:else if d.t === 'folder'}
            <span class="path" class:internal={d.internal} title={d.internal ? 'The app’s own: each view’s query and the screens, yours to change' : undefined}>
              <Icon name="folder" size="0.85em" />{d.path || '/'}{#if d.internal}<span> · internal</span>{/if}
            </span><span class="n num">{d.count}</span>
          {:else if d.t === 'more'}
            <span class="more">and <span class="num">{d.count}</span> more</span>
          {:else if d.t === 'tag'}
            <span class="tag" class:here={route.view === 'tags' && route.page === d.tag}><span class="hash">#</span>{d.tag}</span><span class="n num">{d.count}</span>
          {:else}
            {@const p = d.page}
            {#if p.kind === 'device'}
              {@const g = deviceAtAGlance(p as DevicePage)}
              {@const miss = !g.online && expected.has(p.name)}
              <TreeEntry
                title={p.title}
                subtitle={g.reading
                  ? 'being read…'
                  : miss
                    ? `not here · ${expectedBy(p.name)}`
                    : g.online
                      ? `${g.what} · ${g.where}`
                      : [g.what, g.read].filter(Boolean).join(' · ')}
                tone={miss ? 'warn' : g.online ? 'on' : 'off'}
                alert={miss ? `${p.title} is not plugged in: ${expectedBy(p.name)}` : undefined}
                moment={attention.freshFor({ subject: p.name })?.says}
              >
                {#snippet icon()}<DeviceIcon driver={g.driver} page={p as DevicePage} found={g.midi} online={g.online} reading={g.reading} height={20} />{/snippet}
              </TreeEntry>
            {:else if p.kind === 'setup'}
              {@const s = setupHere(p as SetupPage)}
              {@const loaded = setups.loaded === p.name}
              <TreeEntry
                title={p.title}
                subtitle={`${loaded ? 'loaded · ' : ''}${s.all ? `${s.here} of ${s.all} here` : 'no devices'}`}
                tone={loaded && s.here < s.all ? 'look' : 'on'}
                alert={loaded && s.here < s.all ? `${s.all - s.here} of its devices not here` : undefined}
                pinned={loaded}
              >
                {#snippet icon()}{#if d.mixed}<KindTag page={p} />{/if}{/snippet}
                {#snippet action()}
                  <button
                    class="quick"
                    class:on={loaded}
                    tabindex="-1"
                    aria-pressed={loaded}
                    title={loaded ? 'Expect its devices no longer' : 'Expect its devices: one away is warned of in the tree. Nothing is sent.'}
                    onclick={() => setups.setLoaded(loaded ? undefined : p.name)}
                  >
                    <Icon name="plug" size="0.85em" />
                  </button>
                {/snippet}
              </TreeEntry>
            {:else}
              <TreeEntry
                title={d.as ?? p.title}
                measure={lengthOf(p) !== undefined ? seconds(lengthOf(p)) : undefined}
                count={lengthOf(p) === undefined && n.children?.length ? n.children.length : undefined}
                pinned={hearing.playing(p)}
                moment={attention.freshFor({ subject: p.name })?.says}
              >
                {#snippet icon()}{#if d.mixed}<KindTag page={p} />{/if}{#if p.kind === 'crate'}<CrateIcon page={p as CratePage} />{/if}<Waveicon
                    page={p}
                  />{#if drafts.has(p.name)}<span class="unsaved" data-unsaved={p.name} title="Its play changed here, not kept: Save or Revert on its page">●</span>{/if}{/snippet}
                {#snippet action()}{#if audible(p)}<PlayButton page={p} />{/if}{/snippet}
              </TreeEntry>
            {/if}
          {/if}
        {/snippet}
      </TreeView>
    {/if}
  </div>
</div>

<style>
  .unsaved {
    color: var(--accent);
    font-size: 0.6rem;
    margin-left: 0.2rem;
  }
  .tree {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }
  .find {
    padding: 0.5rem;
    border-bottom: 1px solid var(--line);
  }
  .searchrow {
    display: flex;
    gap: 0.3rem;
  }
  .searchbox {
    position: relative;
    flex: 1;
    min-width: 0;
  }
  .searchbox input {
    width: 100%;
    min-height: 32px;
    padding-right: 2rem;
    background-color: var(--bg);
  }
  kbd {
    position: absolute;
    right: 0.5rem;
    top: 50%;
    transform: translateY(-50%);
    pointer-events: none;
  }
  .filterbtn {
    position: relative;
    flex: none;
    min-height: 32px;
    min-width: 32px;
    padding: 0 0.4rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.25rem;
    color: var(--soft);
    background: var(--bg);
  }
  .filterbtn[aria-expanded='true'],
  .filterbtn.on {
    color: var(--accent);
    border-color: var(--accent);
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .chips {
    --lay-gap: var(--cell-ui-space-2);
  }
  .kf {
    min-height: 0;
    padding: 2px;
    border: 1px solid transparent;
    background: transparent;
    opacity: 0.55;
  }
  .kf[aria-pressed='true'] {
    opacity: 1;
    border-color: var(--line-strong);
    background: var(--raise);
  }
  .kf:hover {
    opacity: 1;
  }
  .matched {
    --lay-gap: var(--cell-ui-space-2);
    margin: 0;
    color: var(--soft);
    font-size: 0.8rem;
  }
  .clear {
    margin-left: auto;
    min-height: 22px;
    font-size: 0.8rem;
    color: var(--accent);
  }
  .pages {
    flex: 1;
    overflow-y: auto;
    padding: 0.3rem 0 2rem;
    min-height: 0;
  }
  .pad {
    padding: 0 0.9rem;
  }
  .head {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 0.55rem;
    min-width: 0;
  }
  .head.here :global(.title),
  .tag.here {
    color: var(--accent);
  }
  .quick {
    width: 24px;
    height: 24px;
    min-height: 0;
    padding: 0;
    display: inline-grid;
    place-items: center;
    border-radius: 50%;
    color: var(--soft);
    background: var(--raise);
    border: 1px solid var(--line-strong);
  }
  .quick:hover {
    color: var(--accent);
    border-color: var(--accent);
  }
  .quick.on {
    color: var(--accent-ink);
    background: var(--accent);
    border-color: var(--accent);
  }
  .glyph {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    /* as a kind's icon is drawn (KindTag): the same room, no frame */
    width: 1.55em;
    height: 1.55em;
    font-size: 0.8rem;
    color: var(--k-other);
  }
  .part {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
  .part.thing {
    font: 0.85rem var(--sans);
    letter-spacing: 0;
    text-transform: none;
    color: var(--text);
  }
  .sub {
    font: 700 0.68rem var(--sans);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--soft);
  }
  .tag {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .hash {
    color: var(--faint);
    margin-right: 0.1rem;
  }
  .n {
    margin-left: auto;
    color: var(--faint);
    font-size: 0.75rem;
    font-weight: 500;
    flex: none;
  }
  .head .n {
    margin-left: 0;
  }
  .head .t {
    flex: 1;
  }
  .more {
    color: var(--faint);
    font-style: italic;
  }
  .path {
    display: inline-flex;
    align-items: center;
    gap: 0.35em;
    min-width: 0;
    font: 500 0.75rem var(--mono);
    color: var(--soft);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .path.internal {
    color: var(--faint);
  }
  .live {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    color: var(--text);
    font: 700 0.72rem var(--mono);
  }
  .live.off {
    color: var(--faint);
  }
  .doing .t {
    font-weight: 500;
    color: var(--soft);
  }
  .doing.here .t {
    color: var(--text);
  }
  @media (pointer: coarse) {
    .chips :global(.cell-ui-chip),
    .kf,
    .filterbtn {
      min-height: 36px;
    }
  }
</style>
