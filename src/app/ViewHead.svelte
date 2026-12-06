<script lang="ts">
  // A view's head (decision 033): its title, its label beside it, the actions for where the person is at its end, and
  // what the view is in a line under them. Every view has this one head.
  import type { Snippet } from 'svelte';
  import ActionBar from './ActionBar.svelte';

  let { title, about, children }: { title: string; about?: string; children?: Snippet } = $props();
</script>

<header class="viewhead">
  <h1>{title}</h1>
  {#if children}<p class="label">{@render children()}</p>{/if}
  <div class="act"><ActionBar /></div>
  {#if about}<p class="about" tabindex="-1" title={about}>{about}</p>{/if}
</header>

<style>
  .label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .act {
    margin-left: auto;
    align-self: center;
  }
</style>
