<script lang="ts">
  // A column, its parts a gap of the spacing scale apart (decision 107): the layout set's `cell-ui-stack` as an
  // element, `tag` keeping a list a list.
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { space, type Space } from './space';

  let {
    gap,
    align,
    tag = 'div',
    class: cls = '',
    children,
    ...rest
  }: { gap?: Space; align?: 'start' | 'center' | 'end' | 'stretch'; tag?: string; class?: string; children?: Snippet } & HTMLAttributes<HTMLElement> = $props();
</script>

<svelte:element this={tag} class="cell-ui-stack {cls}" style:--lay-gap={space(gap)} style:align-items={align} {...rest}>{@render children?.()}</svelte:element>
