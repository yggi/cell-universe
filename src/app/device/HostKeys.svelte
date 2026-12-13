<script lang="ts">
  // This computer's Use › Keys (decision 150): the one widget every instrument is played on (decision 160), its voices
  // this computer's engines' first, the devices' after, or passed on as the setup's patch crosses them (decision 106);
  // what it plays, and its auditions, as `host-play.svelte.ts` says.
  import type { DevicePage } from '../../core';
  import Section from '../../ui/Section.svelte';
  import PlayPanel from '../PlayPanel.svelte';

  let { page }: { page: DevicePage } = $props();
</script>

<div class="keys-page">
  <Section title="Keys" level={3}>
    <PlayPanel {page} />
  </Section>
</div>

<style>
  .keys-page {
    overflow: auto;
    min-height: 0;
  }
</style>
