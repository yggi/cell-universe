<script lang="ts">
  // A device's remote control (decision 020): its driver's panel (core's `RemoteControl`, data), played in webmidi's PanelView
  // and sent to the device's output as it is touched, only notes and control changes (devices.play). It follows the device
  // too: what the device's input sends moves the controls bound to it (a knob turned there turns here), the blocks below
  // included while they are closed, and nothing heard is sent back. Each part's MIDI channel is a setting here, the
  // vendor's default until changed, kept in this browser per device.
  import { PanelRuntime } from '@yggi/webmidi/panels';
  import { PanelView } from '@yggi/webmidi/ui/panels';
  import { untrack } from 'svelte';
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
  const more = $derived(control.more?.(channels) ?? []);
  // a folded block is drawn only once opened, and stays drawn after: closing it again leaves its notes to release as any
  let opened = $state<Record<string, boolean>>({});
  // the runtimes are kept here, so a block not yet drawn follows the device as the face does
  const face = $derived(new PanelRuntime(panel));
  const blocks = $derived(Object.fromEntries(more.map((m) => [m.id, new PanelRuntime(m.panel)])));
  /** The last program change heard on each channel: the device loaded a patch or a project, and what was sent before is no longer what plays. */
  let programs = $state<Record<number, number>>({});
  const send = (data: readonly number[]) => devices.play(page, data);
  $effect(() => {
    const all = [face, ...Object.values(blocks)];
    const stop = devices.listen(page, (data) => {
      for (const r of all) r.receive(data);
      if ((data[0] ?? 0) >> 4 === 0xc && data.length > 1) programs = { ...programs, [(data[0]! & 0x0f) + 1]: data[1]! };
    });
    return () => {
      stop();
      for (const r of all) r.silence().forEach(send);
    };
  });
  /** Reading what the device holds (decision 021): when the remote control opens, after the device changes program, or asked. */
  let recalling = $state(false);
  let recalled = $state('');
  async function recall(): Promise<void> {
    if (!control.recall || recalling) return;
    recalling = true;
    const got = await devices.recall(page, control, channels);
    recalling = false;
    if (typeof got === 'string') {
      recalled = got;
      return;
    }
    for (const r of [face, ...Object.values(blocks)]) for (const m of got.messages) r.receive(m);
    programs = {};
    recalled = got.problems.length ? got.problems.join('; ') : `read from the device at ${new Date().toLocaleTimeString()}`;
  }
  $effect(() => {
    void face;
    untrack(() => void recall());
  });
  // a program change heard: the device loaded a patch, read once it has settled
  let settle: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    if (!control.recall || !Object.keys(programs).length) return;
    clearTimeout(settle);
    settle = setTimeout(() => untrack(() => void recall()), 300);
    return () => clearTimeout(settle);
  });
  const heard = (channel: number) =>
    programs[channel] === undefined
      ? ''
      : `the device changed to program ${programs[channel]! + 1} on channel ${channel}: these show what was last sent or heard, not what it loaded`;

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

<section class="remote" aria-label="Remote">
  <header>
    <h4 class="label">Remote</h4>
    {#if control.recall}
      <div class="recall">
        <button type="button" disabled={recalling} onclick={() => void recall()}>{recalling ? 'Reading…' : 'Read from the device'}</button>
        {#if recalled}<span class="note">{recalled}</span>{/if}
      </div>
    {/if}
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
  <PanelView runtime={face} bar={false} onsend={send} />
  {#each more as m (m.id)}
    <details class="more" ontoggle={(e) => e.currentTarget.open && (opened = { ...opened, [m.id]: true })}>
      <summary>
        <span class="label">{m.label}</span><span class="note">{m.note}</span>{#if heard(Number(m.panel.channel ?? 0))}<span class="heard">
            {heard(Number(m.panel.channel ?? 0))}
          </span>{/if}
      </summary>
      {#if opened[m.id] && blocks[m.id]}<PanelView runtime={blocks[m.id]} bar={false} onsend={send} />{/if}
    </details>
  {/each}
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
    /* the app's 4 px corners (--radius) on webmidi's widgets: 0.4 of theirs (webmidi's decision 015) */
    --wm-radius: 0.4;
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
  .recall {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.7rem;
    align-items: center;
  }
  .recall .note {
    color: var(--soft);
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
  .more {
    border-top: 1px solid var(--line);
  }
  .more summary {
    display: flex;
    flex-wrap: wrap;
    gap: 0.2rem 0.8rem;
    align-items: baseline;
    min-height: 44px;
    padding: 0.6rem 0;
    cursor: pointer;
  }
  .more summary .heard {
    flex-basis: 100%;
    color: var(--warn);
  }
  .more summary .note {
    color: var(--soft);
    font-size: 0.85rem;
  }
  .more[open] summary {
    margin-bottom: 0.4rem;
  }
  /* 44 px touch targets (decision 016): a control a unit wide (a switch 0.8 of it), a white key its own width */
  @media (pointer: coarse) {
    .remote {
      --wm-panel-unit: 56px;
      --wm-key-width: 44px;
    }
  }
</style>
