<script lang="ts">
  // A row that wraps, its parts centred and a gap of the spacing scale apart (decision 107): a toolbar, a field and its
  // buttons, chips; a part marked `data-grow` takes the room left. The layout set's `cell-ui-row` as an element.
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { space, type Space } from './space';

  let {
    gap,
    align,
    justify,
    wrap = true,
    tag = 'div',
    class: cls = '',
    children,
    ...rest
  }: {
    gap?: Space;
    align?: 'start' | 'center' | 'end' | 'baseline' | 'stretch';
    justify?: 'start' | 'center' | 'end' | 'space-between';
    wrap?: boolean;
    tag?: string;
    class?: string;
    children?: Snippet;
  } & HTMLAttributes<HTMLElement> = $props();
</script>

<svelte:element this={tag} class="cell-ui-row {cls}" class:nowrap={!wrap} style:--lay-gap={space(gap)} style:align-items={align} style:justify-content={justify} {...rest}>
  {@render children?.()}
</svelte:element>
