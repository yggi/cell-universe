<script lang="ts">
  // What a device is and how it stands, on its Manage › Device (decision 214): its card (decision 081), then its last
  // change, what is on it and for it and its documents kept, each a link, and its roles said. This computer's: its
  // engines and its setups, since nothing is kept on it or for it as a device's page is (decision 150).
  import { changeWords, documentOf, driverFor, engineOf, historyOf, snapshotsOf, type DevicePage } from '../../core';
  import { Facts, type Fact } from '@yggi/cell-ui/ui';
  import { devices } from '../devices.svelte';
  import { isHostDevice, isKept } from '../host-page';
  import DeviceCard from '../item/DeviceCard.svelte';
  import { groupsOf } from '../relations.svelte';
  import { tierHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import SayRoles from './SayRoles.svelte';

  let { page }: { page: DevicePage } = $props();
  const driver = $derived(driverFor(page));
  const spans = $derived(historyOf(snapshotsOf(page.name, session.pages)));
  const last = $derived(spans.find((s) => s.changes.length));
  const forIt = $derived(groupsOf(page).find((g) => g.key === 'for' && g.dir === 'in')?.pages ?? []);
  const docs = $derived(driver?.documents ?? []);
  const kept = $derived(forIt.filter((p) => documentOf(p)).length);
  const when = (t: string) => t.slice(0, 16).replace('T', ' ');
  const engines = $derived((driver?.engines ?? []).map((e) => engineOf(e)?.label ?? e));
  const stats = $derived<Fact[]>(
    isHostDevice(page)
      ? [
          { text: `${engines.length} ${engines.length === 1 ? 'engine' : 'engines'}: ${engines.join(', ')}`, href: tierHref(page, 'manage/engines') },
          { text: `${session.pages.filter((p) => p.kind === 'setup').length} setups`, href: tierHref(page, 'edit/general') },
        ]
      : [
          {
            text: last
              ? `${changeWords(last.changes[0]!, driver?.parameters ?? [])}${last.changes.length > 1 ? `, and ${last.changes.length - 1} more` : ''} · changed ${when(last.from)}`
              : spans.length
                ? `unchanged since ${when(spans.at(-1)!.from)}`
                : 'no history yet',
          },
          { text: `On it ${devices.holdingOf(page)?.placements.length ?? 0}`, href: tierHref(page, 'edit/general') },
          { text: `For it ${forIt.length - kept}`, href: tierHref(page, 'edit/general') },
          ...(docs.length ? [{ text: `${kept} of ${docs.length} documents kept` }] : []),
        ],
  );
</script>

<DeviceCard {page} />
<div class="line soft">
  <Facts facts={stats} />{#if isKept(page)}<SayRoles {page} />{/if}
</div>

<style>
  .line {
    font-size: 0.82rem;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    align-items: center;
    justify-content: space-between;
  }
</style>
