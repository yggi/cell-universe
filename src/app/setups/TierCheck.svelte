<script lang="ts">
  // A table's tier's check at its head (decisions 139 and 152): what it says of the table in a line, and the Checks view
  // opened on the setup to run it.
  import { TIERS, type CheckTier, type SetupPage } from '../../core';
  import Dot from '../../ui/Dot.svelte';
  import type { Tone } from '../../ui/tone';
  import { hrefOf } from '../route.svelte';

  let { page, tier, says, tone = 'off' }: { page: SetupPage; tier: CheckTier; says: string; tone?: Tone } = $props();
  const t = $derived(TIERS.find((x) => x.id === tier)!);
</script>

<p class="check" title={t.modes.evaluate}>
  <Dot {tone} /><strong>{t.label} check</strong><span class="soft">{says}</span>
  <a class="go" href={hrefOf('checks', page.name)}>Checks…</a>
</p>

<style>
  .check {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.45rem;
    margin: 0;
    padding: 0.4rem 0.6rem;
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  .go {
    margin-left: auto;
  }
</style>
