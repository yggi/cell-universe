<script lang="ts">
  // A device's state (decision 017): its card (decision 081), with its own head in a list of devices, under the page's
  // head on its page; what it holds is its driver's block (decision 037).
  import type { DevicePage } from '../core';
  import DeviceCard from './item/DeviceCard.svelte';

  let { page, compact = false }: { page: DevicePage; compact?: boolean } = $props();
</script>

<DeviceCard {page} head={compact} />
