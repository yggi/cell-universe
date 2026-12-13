<script lang="ts">
  // The person's word on a device's roles (decisions 102 and 158), said on its Overview under its roles' cards: every
  // role, those its driver or the probe holds ticked and fixed, the person's a tick kept on its page as `roles:`.
  import { ROLE_WORDS, ROLES, type DevicePage, type Role } from '../../core';
  import { deviceProbe } from '../device-probe.svelte';
  import Popover from '../../ui/Popover.svelte';

  let { page }: { page: DevicePage } = $props();
  const roles = $derived(deviceProbe.roles(page));
  function say(role: Role, on: boolean) {
    const said = deviceProbe.said(page);
    void deviceProbe.setSaid(page, on ? [...said, role] : said.filter((r) => r !== role));
  }
</script>

<Popover label="Say its roles" class="ghost small" width="17rem" title="Say what it is: your word beside its driver's">
  {#snippet button()}Say its roles…{/snippet}
  <div class="say" role="group" aria-label="Its roles">
    {#each ROLES as r (r)}
      {@const h = roles.find((x) => x.role === r)}
      <label title={h ? `${ROLE_WORDS[r].says}: ${h.why}` : ROLE_WORDS[r].says}>
        <input type="checkbox" checked={!!h} disabled={!!h && h.from !== 'said'} onchange={(e) => say(r, e.currentTarget.checked)} />
        {ROLE_WORDS[r].label}{#if h && h.from !== 'said'}<span class="why"> · {h.from === 'driver' ? 'its driver' : 'probed'}</span>{/if}
      </label>
    {/each}
  </div>
</Popover>

<style>
  .say {
    display: grid;
    gap: 0.35rem;
    font-size: 0.85rem;
  }
  .say label {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  .why {
    color: var(--faint);
  }
</style>
