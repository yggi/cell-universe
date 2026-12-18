<script lang="ts">
  // The palette on Ctrl or ⌘ K (decision 023), with the library's words: the pages opened last, the actions given, the
  // views; typed, the tags and the pages that match too, the ones a title starts with first.
  import { Palette, type PaletteCommand as Command } from '@yggi/cell-ui/ui';
  import { tagCounts } from '../core';
  import { codeOf } from './kinds';
  import { route, VIEWS, viewOf } from './route.svelte';
  import { session } from './session.svelte';

  let { actions, open = $bindable(false) }: { actions: readonly Command[]; open?: boolean } = $props();

  const page = (name: string): Command | null => {
    const p = session.library?.pages.get(name);
    return p
      ? {
          id: `page:${p.name}`,
          label: p.title,
          group: 'Pages',
          hint: `${codeOf(p)} · ${p.name}`,
          words: `${p.name} ${p.tags.join(' ')}`,
          run: () => route.go(viewOf(p.kind), p.name),
        }
      : null;
  };
  const views: Command[] = VIEWS.map((v) => ({ id: `view:${v.id}`, label: v.label, group: 'Views', hint: v.group, run: () => route.go(v.id) }));
  const commands = $derived([...actions, ...views]);
  const recent = $derived(
    route.recent
      .map(page)
      .filter((c): c is Command => !!c)
      .map((c) => ({ ...c, group: 'Recent' })),
  );

  function search(words: readonly string[], hit: (c: Command) => boolean): Command[] {
    const pages = session.pages;
    const tags = tagCounts(pages)
      .map(([t, n]): Command => ({ id: `tag:${t}`, label: `#${t}`, group: 'Tags', hint: `${n} page${n === 1 ? '' : 's'}`, run: () => route.go('tags', t) }))
      .filter(hit)
      .slice(0, 8);
    const starts = (c: Command) => (c.label.toLowerCase().startsWith(words[0]!) ? 0 : 1);
    const found = pages
      .map((p) => page(p.name)!)
      .filter(hit)
      .sort((a, b) => starts(a) - starts(b) || a.label.localeCompare(b.label, undefined, { numeric: true }))
      .slice(0, 40);
    return [...tags, ...found];
  }
</script>

<Palette {commands} {recent} {search} bind:open placeholder="Go to a page, a view, a tag, or do…" />
