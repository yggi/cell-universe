<script lang="ts">
  import { here as where } from './here.svelte';
  import { inView } from '@yggi/cell-ui/ui';
  import Icon from './Icon.svelte';
  // Where the app is, as a trail across the bar after the signet, which is the library's: the view or the device a page belongs under, its folders,
  // then the page, whose ▾ lists the pages beside it to step to. A folder's crumb opens the folder's own page (decision
  // 108), and its whole path is its title; on a folder's page, the folders it is in.
  import type { LibraryPage, SetupPage } from '../core';
  import { folderOf } from './kinds';
  import KindTag from './KindTag.svelte';
  import { ownerOf } from './relations.svelte';
  import { route, VIEWS, viewOf, hrefOf, pageHref, tierHref } from './route.svelte';
  import { activitiesHere, TIER_LABELS } from './contrib';
  import { session } from './session.svelte';
  import { SETUP_TIERS, setupSubs, isSetupTier } from './setups/tiers';

  interface Crumb {
    readonly label: string;
    readonly href?: string;
    readonly title?: string;
    /** A folder's path: its crumb is drawn dimmer. */
    readonly folder?: string;
  }

  const map = $derived(session.library?.pages ?? new Map<string, LibraryPage>());
  const view = $derived(VIEWS.find((v) => v.id === route.view)!);
  const page = $derived(where.page);
  const owner = $derived(page ? ownerOf(page) : undefined);
  const trail = $derived.by((): Crumb[] => {
    const out: Crumb[] = [];
    if (route.view === 'overview' && !route.page) return out;
    if (page && owner) {
      // a page with an owner (a snapshot's device) is where its owner is
      const v = viewOf(owner.kind);
      out.push({ label: VIEWS.find((x) => x.id === v)?.label ?? v, href: hrefOf(v) });
      out.push({ label: owner.title, href: hrefOf(v, owner.name) });
      return out;
    }
    if (!route.page) return out;
    out.push({ label: view.label, href: hrefOf(view.id) });
    if (route.view === 'folders') {
      // a folder's page: the folders it is in, each its own page
      const all = route.page.split('/').slice(0, -1);
      return [
        ...out,
        ...all.map((label, i) => ({
          label,
          folder: all.slice(0, i + 1).join('/'),
          href: hrefOf('folders', all.slice(0, i + 1).join('/')),
          title: `${all.slice(0, i + 1).join('/')}/`,
        })),
      ];
    }
    if (page) {
      const dir = folderOf(page.name);
      // a folder named as its view (recordings/ under Recordings) says nothing the view's crumb did not
      const all = dir ? dir.split('/') : [];
      const folders = all.map((p, i) => ({ label: p, folder: all.slice(0, i + 1).join('/') })).filter((f, i) => !(i === 0 && f.label === view.id));
      // a long path shows its first and last folder; the rest is in the title of the dots
      const shown = folders.length > 3 ? [folders[0]!, { label: '…', folder: folders.at(-2)!.folder }, folders.at(-1)!] : folders;
      for (const f of shown) out.push({ ...f, href: hrefOf('folders', f.folder), title: `${f.folder}/` });
      // a part of the page (decision 091): the page, then the side a thing done with it is under
      if (partLabel) {
        out.push({ label: page.title, href: pageHref(page) });
        const top = route.tier!.split('/')[0]!;
        const side = page.kind === 'setup' ? SETUP_TIERS.find((t) => t.id === top)?.label : SIDES[top];
        if (route.tier!.includes('/') && side) out.push({ label: side, href: tierHref(page, top) });
      }
    }
    return out;
  });
  const SIDES: Readonly<Record<string, string>> = TIER_LABELS;
  const partLabel = $derived.by(() => {
    if (!page || !route.tier) return undefined;
    if (page.kind === 'setup') {
      // a setup's tier (decision 156), or a sub-page of it: a device in it by its title
      const [top, ...rest] = route.tier.split('/');
      if (!isSetupTier(top!)) return undefined;
      if (!rest.length) return SETUP_TIERS.find((t) => t.id === top)!.label;
      return setupSubs(page as SetupPage, top).find((s) => s.id === rest.join('/'))?.label ?? rest.join('/');
    }
    if (!route.tier.includes('/')) return SIDES[route.tier];
    // a tool's section after its id (`midi/templates`): the tool's label, then the section's word
    const [id, ...section] = route.tier.slice(route.tier.indexOf('/') + 1).split('/');
    const label = activitiesHere({ type: 'page', page }).find((a) => a.id === id)?.label ?? id;
    return section.length ? `${label} › ${section.join(' › ').replace(/^./, (c) => c.toUpperCase())}` : label;
  });
  const here = $derived(
    partLabel
      ? partLabel
      : page
        ? page.title
        : route.view === 'tags' && route.page
          ? `#${route.page}`
          : route.view === 'folders' && route.page
            ? `${route.page.slice(route.page.lastIndexOf('/') + 1)}/`
            : route.page
              ? route.page
              : route.view === 'overview'
                ? 'Home'
                : view.label,
  );
  const siblings = $derived.by(() => {
    if (!page) return [];
    const dir = folderOf(page.name);
    return [...map.values()]
      .filter((p) => (owner ? ownerOf(p)?.name === owner.name : p.kind === page.kind && folderOf(p.name) === dir && !ownerOf(p)))
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));
  });
  const at = $derived(page ? siblings.findIndex((p) => p.name === page.name) : -1);
  const step = (by: number) => {
    const next = siblings[at + by];
    if (next) route.go(viewOf(next.kind), next.name);
  };

  let open = $state(false);
  let box = $state<HTMLElement>();
  $effect(() => {
    void route.page;
    open = false;
  });
  $effect(() => {
    if (!open) return;
    box?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
    const away = (e: PointerEvent) => !box?.contains(e.target as Node) && (open = false);
    addEventListener('pointerdown', away);
    return () => removeEventListener('pointerdown', away);
  });
</script>

{#if route.view !== 'overview' || route.page}<nav class="crumbs" aria-label="Where">
    <ol>
      {#each trail as c, i (i)}
        <li class:dim={!!c.folder}>
          {#if c.href}<a href={c.href} title={c.title}>{c.label}</a>{:else}<span>{c.label}</span>{/if}
        </li>
      {/each}
      <li class="here" bind:this={box}>
        {#if page}<KindTag {page} />{/if}
        <span class="t" aria-current="page" title={page ? `${page.name}.md` : undefined}>{here}</span>
        {#if siblings.length > 1}
          <span class="stepper">
            <button class="ghost" aria-label="The page before" title="The page before" disabled={at <= 0} onclick={() => step(-1)}>‹</button>
            <button
              class="ghost count num"
              aria-haspopup="listbox"
              aria-expanded={open}
              title="The pages beside it"
              onclick={() => (open = !open)}
              onkeydown={(e) => e.key === 'Escape' && (open = false)}
            >
              {at + 1}/{siblings.length}
              <Icon name="down" size="0.85em" />
            </button>
            <button class="ghost" aria-label="The page after" title="The page after" disabled={at >= siblings.length - 1} onclick={() => step(1)}>›</button>
          </span>
          {#if open}
            <ul class="menu" role="listbox" aria-label="The pages beside it" use:inView>
              {#each siblings as s (s.name)}
                <li role="option" aria-selected={s.name === page?.name}>
                  <a href={pageHref(s)} aria-current={s.name === page?.name ? 'page' : undefined} onclick={() => (open = false)}>{s.title}</a>
                </li>
              {/each}
            </ul>
          {/if}
        {/if}
      </li>
    </ol>
  </nav>{/if}

<style>
  .crumbs {
    min-width: 0;
    flex: 0 1 auto;
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    align-items: center;
    min-width: 0;
    font-size: 0.85rem;
  }
  li {
    display: flex;
    align-items: center;
    min-width: 0;
    flex: 0 1 auto;
    white-space: nowrap;
  }
  li + li::before {
    content: '›';
    color: var(--faint);
    padding: 0 0.45rem;
    flex: none;
  }
  li > a,
  li > span {
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--soft);
    text-decoration: none;
    padding: 0.15rem 0.3rem;
    border-radius: 2px;
  }
  li > a:hover {
    color: var(--text);
    background: var(--hover);
  }
  /* a folder's crumb in the path's own type, dimmer */
  li.dim > a {
    font: 500 0.78rem var(--mono);
    color: var(--faint);
    overflow: hidden;
    text-overflow: ellipsis;
  }
  li.dim > a:hover {
    color: var(--text);
  }
  .here {
    position: relative;
    flex: 0 0.2 auto;
    gap: 0.35rem;
  }
  .here .t {
    font-weight: 700;
    color: var(--text);
    overflow: hidden;
    text-overflow: ellipsis;
    padding: 0;
  }
  .stepper {
    display: inline-flex;
    align-items: center;
    flex: none;
    margin-left: 0.2rem;
    border: 1px solid var(--line);
    border-radius: 2px;
  }
  .stepper button {
    min-height: 24px;
    min-width: 22px;
    padding: 0 0.3rem;
    font-size: 0.85rem;
    color: var(--soft);
  }
  .stepper .count {
    font: 0.72rem var(--mono);
    border-left: 1px solid var(--line);
    border-right: 1px solid var(--line);
    border-radius: 0;
  }
  .menu {
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    z-index: 30;
    list-style: none;
    margin: 0;
    padding: 0.25rem 0;
    min-width: 14rem;
    max-width: 24rem;
    max-height: 60vh;
    overflow-y: auto;
    background: var(--panel);
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
  }
  .menu li::before {
    content: none;
  }
  .menu a {
    display: block;
    width: 100%;
    padding: 0.35rem 0.8rem;
    color: var(--text);
    text-decoration: none;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .menu a:hover {
    background: var(--hover);
  }
  .menu a[aria-current='page'] {
    background: var(--accent-soft);
    box-shadow: inset 2px 0 0 var(--accent);
    font-weight: 600;
  }
  @media (max-width: 640px) {
    li:not(.here) {
      display: none;
    }
    li.here::before {
      content: none;
    }
  }
  @media (pointer: coarse) {
    .stepper button {
      min-height: 36px;
      min-width: 36px;
    }
  }
</style>
