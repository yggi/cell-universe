<script lang="ts">
  // A bar (decision 107): what starts it, then `children` taking the room in the middle, then `end` at its right; one
  // line while it fits, wrapping when not, `end` keeping to the right. A view's tools, a list's filters, a sheet's foot.
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { space, type Space } from './space';

  let {
    gap,
    tag = 'div',
    class: cls = '',
    children,
    end,
    ...rest
  }: { gap?: Space; tag?: string; class?: string; children?: Snippet; end?: Snippet } & HTMLAttributes<HTMLElement> = $props();
</script>

<svelte:element this={tag} class="cell-ui-bar {cls}" style:--lay-gap={space(gap)} {...rest}>
  {@render children?.()}{#if end}<div class="end">{@render end()}</div>{/if}
</svelte:element>
