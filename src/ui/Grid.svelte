<script lang="ts">
  // Cards as many to a line as fit (decision 107): never narrower than `min`, never wider than the line, so a phone
  // shows one a line and nothing runs off its side. The layout set's `cell-ui-grid` as an element; `tag="ol"` keeps a
  // list of slots a list.
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { space, type Space } from './space';

  let {
    min,
    gap,
    tag = 'div',
    class: cls = '',
    children,
    ...rest
  }: { min?: string; gap?: Space; tag?: string; class?: string; children?: Snippet } & HTMLAttributes<HTMLElement> = $props();
</script>

<svelte:element this={tag} class="cell-ui-grid {cls}" style:--lay-min={min} style:--lay-gap={space(gap)} {...rest}>{@render children?.()}</svelte:element>
