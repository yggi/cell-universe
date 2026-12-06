<script lang="ts">
  // One of the person's devices as a panel (decision 017): online or not, its driver, a read, what it holds, shown by its
  // driver's own view where it has one (drivers/index.ts), else as its slots; on its page, its remote control while online
  // (decision 020) and its snapshots too.
  import { driverOf, isItem, isSnapshot, type DevicePage } from '../core';
  import { devices } from './devices.svelte';
  import { DRIVER_VIEWS, type Holding } from './drivers';
  import RemoteControl from './drivers/RemoteControl.svelte';
  import { heldBy } from './places';
  import { session } from './session.svelte';

  let { page, compact = false }: { page: DevicePage; compact?: boolean } = $props();

  const driver = $derived(driverOf(page.driver));
  const found = $derived(devices.foundFor(page));
  const live = $derived(devices.live[page.name]);
  const last = $derived(devices.lastSnapshot(page));
  // a read is saved as a snapshot at once, with what it holds linked by hash: the snapshot, when it is as fresh as the read
  const saved = $derived(!!last && (!live || last.taken >= live.at));
  const holding = $derived<Holding | null>(
    saved
      ? { facts: Object.entries((last!.meta.facts as Record<string, string> | undefined) ?? {}), placements: last!.placements }
      : live
        ? { facts: live.state.facts.map((f) => [f.label, f.value] as const), placements: live.state.placements }
        : null,
  );
  const View = $derived(DRIVER_VIEWS[page.driver]);
  const items = $derived([...(session.library?.pages.values() ?? [])].filter(isItem));
  const snapshots = $derived(
    [...(session.library?.pages.values() ?? [])]
      .filter((p) => isSnapshot(p) && p.device === page.name)
      .sort((a, b) => ((b as { taken: string }).taken ?? '').localeCompare((a as { taken: string }).taken ?? '')),
  );
  /** The bundles laid out for its driver (a pack) and the instruments of its engines (decision 032). */
  const held = $derived(heldBy(page, session.library?.pages.values() ?? []));
  const when = (iso: string) => iso.slice(0, 16).replace('T', ' ');
</script>

<section class="panel" class:compact>
  <header>
    <span class="led" class:on={found} title={found ? 'online' : 'offline'}></span>
    <div class="name">
      {#if compact}<h3><a href="#/devices/{page.name}">{page.title}</a></h3>{/if}
      <p class="soft">{driver ? `${driver.maker} ${driver.name}` : `driver ${page.driver} (unknown)`}</p>
    </div>
    {#if found && driver?.read}
      <button class="primary" disabled={session.busy} onclick={() => devices.sync(page)}>{devices.reading === page.name ? 'Reading…' : 'Read'}</button>
    {/if}
  </header>
  <p class="status">
    <span class="label">{found ? 'Online' : 'Offline'}</span>
    <span class="soft">{found ? found.name : devices.midi ? 'not plugged in' : 'MIDI not connected'}</span>
    {#if holding}<span class="label right">{saved ? `Read ${when(last!.taken)}` : `Read ${when(live!.at)}`}</span>{/if}
  </p>

  {#if holding?.facts.length}
    <dl class="readout cells">
      {#each holding.facts as [k, v] (k)}<div>
          <dt class="label">{k}</dt>
          <dd class="num">{v}</dd>
        </div>{/each}
    </dl>
  {/if}

  {#if View}
    <View {page} {holding} {compact} />
  {:else if holding?.placements.length}
    <ul class="slots">
      {#each holding.placements as p (p.slot)}
        {@const item = p.item ? items.find((i) => i.hash === p.item) : undefined}
        <li>
          <span class="slot num">{p.slot}</span>{#if item}<a href="#/instruments/{item.name}">{p.name ?? item.title}</a>{:else}{p.name ?? '—'}{/if}
        </li>
      {/each}
    </ul>
  {:else if !holding}
    <p class="soft small">Never read{driver?.read ? '' : ': its driver reads nothing yet'}.</p>
  {/if}
  {#if live?.state.problems.length}<p class="warn small">{live.state.problems.join('; ')}</p>{/if}
  {#if !compact && found && driver?.remoteControl}<RemoteControl {page} control={driver.remoteControl} />{/if}

  {#if !compact && held.bundles.length}
    <h4 class="label">Bundles for it <span class="num">{held.bundles.length}</span></h4>
    <ul class="snaps">
      {#each held.bundles as b (b.name)}
        <li><a href="#/bundles/{b.name}">{b.title}</a><span class="num soft">{b.layout}</span></li>
      {/each}
    </ul>
  {/if}
  {#if !compact && held.instruments.length}
    <p class="soft small">
      <span class="num">{held.instruments.length}</span> instrument{held.instruments.length === 1 ? '' : 's'} for its engines, listed under it in the tree.
    </p>
  {/if}
  {#if !compact && snapshots.length}
    <h4 class="label">Snapshots</h4>
    <ul class="snaps">
      {#each snapshots as s (s.name)}
        <li><a href="#/bundles/{s.name}">{s.title}</a><span class="num soft">{isSnapshot(s) ? when(s.taken) : ''}</span></li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .panel {
    border: 1px solid var(--line);
    background: var(--panel);
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
  }
  header {
    display: flex;
    gap: 0.7rem;
    align-items: center;
  }
  .name {
    flex: 1;
    min-width: 0;
  }
  h3 {
    margin: 0;
    font-size: 1.05rem;
  }
  h3 a {
    color: var(--text);
    text-decoration: none;
  }
  h3 a:hover {
    color: var(--accent);
  }
  p {
    margin: 0;
  }
  .led {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--line-strong);
    flex: none;
  }
  .led.on {
    background: var(--ok);
    box-shadow: 0 0 8px var(--ok);
  }
  .status {
    display: flex;
    gap: 0.6rem;
    align-items: baseline;
    font-size: 0.85rem;
    padding-bottom: 0.6rem;
    border-bottom: 1px solid var(--line);
  }
  .right {
    margin-left: auto;
  }
  .readout div {
    padding: 0.5rem 0.7rem;
  }
  dd {
    margin: 0.3rem 0 0;
    font-size: 0.95rem;
    overflow-wrap: anywhere;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .slots li,
  .snaps li {
    display: flex;
    gap: 0.75rem;
    min-height: 32px;
    align-items: center;
    border-bottom: 1px solid var(--line);
    font-size: 0.9rem;
  }
  .snaps li {
    justify-content: space-between;
  }
  .slot {
    min-width: 5rem;
    color: var(--faint);
    font-size: 0.8rem;
  }
  h4 {
    margin: 0.4rem 0 0;
  }
  .small {
    font-size: 0.85rem;
  }
  .warn {
    color: var(--warn);
  }
</style>
