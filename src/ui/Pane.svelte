<script lang="ts">
  // A pane that scrolls inside itself (decision 107), its scroll kept from the page around it, at most `max` tall where
  // one is given. The layout set's `cell-ui-pane` as an element.
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  let { max, tag = 'div', class: cls = '', children, ...rest }: { max?: string; tag?: string; class?: string; children?: Snippet } & HTMLAttributes<HTMLElement> = $props();
</script>

<svelte:element this={tag} class="cell-ui-pane {cls}" style:--lay-max={max} {...rest}>{@render children?.()}</svelte:element>
