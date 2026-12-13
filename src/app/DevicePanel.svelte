<script lang="ts">
  // A device's state (decision 017) on its page: its card (decision 081) under the page's head; what it holds is its
  // driver's block (decision 037). The devices view draws it as a line that opens (decision 158).
  import type { DevicePage } from '../core';
  import DeviceCard from './item/DeviceCard.svelte';

  let { page }: { page: DevicePage } = $props();
</script>

<DeviceCard {page} />
