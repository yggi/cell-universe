<script lang="ts">
  // A device's remote control (decision 020): its driver's panel (core's `RemoteControl`, data), played in webmidi's PanelView
  // and sent to the device's output as it is touched, only notes and control changes (devices.play). Each part's MIDI
  // channel is a setting here, the vendor's default until changed, kept in this browser per device.
  import { instantiate } from '@yggi/webmidi/panels';
  import { PanelView } from '@yggi/webmidi/ui/panels';
  import { channelsOf, type DevicePage, type RemoteControl } from '../../core';
  import { devices } from '../devices.svelte';

  let { page, control }: { page: DevicePage; control: RemoteControl } = $props();

  const key = $derived(`cell-universe.remote-control.${page.name}`);
  const stored = (k: string): Record<string, unknown> => {
    try {
      return JSON.parse(globalThis.localStorage?.getItem(k) ?? '{}') ?? {};
    } catch {
      return {};
    }
  };
  let picked = $derived(channelsOf(control, stored(key)));
  const channels = $derived(channelsOf(control, picked));
  const panel = $derived(control.panel(channels));
  // a panel with a keyboard takes a wider unit on a touch screen, so a white key is 44 px
  const keyboard = $derived(instantiate(panel).controls.some((c) => c.type === 'keyboard'));

  function set(part: string, channel: number): void {
    picked = { ...channels, [part]: channel };
    try {
      globalThis.localStorage?.setItem(key, JSON.stringify(picked));
    } catch {
      // kept for this visit only
    }
  }
  const range = (lo: number, hi: number) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
</script>

<section class="remote" class:keyboard aria-label="Remote">
  <header>
    <h4 class="label">RemoteControl</h4>
    <div class="channels">
      {#each control.parts as part (part.id)}
        <label title="Its default, {part.channel}: {part.seen}">
          <span class="label">{part.label} ch</span>
          <select class="num" value={channels[part.id]} onchange={(e) => set(part.id, Number(e.currentTarget.value))}>
            {#each range(...part.channels) as c (c)}<option value={c}>{c}</option>{/each}
          </select>
        </label>
      {/each}
    </div>
  </header>
  <PanelView {panel} bar={false} onsend={(data) => devices.play(page, data)} />
</section>

<style>
  .remote {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
    padding-top: 0.8rem;
    border-top: 1px solid var(--line);
    /* webmidi's panels drawn in the app's tokens, so they follow its theme switch rather than the system's */
    --wm-text: var(--text);
    --wm-muted: var(--soft);
    --wm-faint: var(--faint);
    --wm-off: var(--line-strong);
    --wm-line: var(--line-strong);
    --wm-panel: var(--bg);
    --wm-panel-2: var(--raise);
    --wm-accent: var(--accent);
    --wm-live: var(--ok);
    --wm-warn: var(--warn);
    --wm-surface: var(--bg);
    --wm-font: var(--sans);
    --wm-font-label: var(--sans);
    --wm-font-num: var(--mono);
  }
  header {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem 1rem;
    align-items: center;
    justify-content: space-between;
  }
  h4 {
    margin: 0;
  }
  .channels {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.9rem;
  }
  .channels label {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  select {
    min-width: 4rem;
  }
  /* 44 px touch targets (decision 016): a control a unit wide, a white key half a unit */
  @media (pointer: coarse) {
    .remote {
      --wm-panel-unit: 56px;
    }
    .remote.keyboard {
      --wm-panel-unit: 88px;
    }
  }
</style>
