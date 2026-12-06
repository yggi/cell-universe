<script lang="ts">
  // The L6max's channel strips as they stand (decision 055): nothing can ask the mixer where its controls are, so each
  // shows once it is heard moving, from its control port on the channel set in L6 Editor; a scene switched on it sets
  // them all anew, so they are unknown again until moved. Nothing is sent.
  import { L6MAX_CONTROLS, effectOf, type DevicePage, type MixerControl } from '../../../core';
  import { devices } from '../../devices.svelte';
  import { channelOf, setChannelOf } from '../../midilog.svelte';
  import { mixers } from './mixer.svelte';

  let { page }: { page: DevicePage } = $props();
  let channel = $state(1);
  $effect.pre(() => {
    channel = channelOf(page);
  });
  const online = $derived(!!devices.foundFor(page));
  $effect(() => (online ? mixers.follow(page, channel) : undefined));
  const mix = $derived(mixers.of(page));
  const heard = $derived(Object.keys(mix.values).length);

  const strips = [1, 2, 3, 4, 5, 6, 7, 8];
  const control = (param: MixerControl['param'], strip?: number) => L6MAX_CONTROLS.find((c) => c.param === param && c.strip === strip);
  const value = (c: MixerControl | undefined) => (c ? mix.values[c.id] : undefined);
  const on = (c: MixerControl | undefined) => (value(c) === undefined ? undefined : value(c)! >= 64);
  const pan = (v: number | undefined) => (v === undefined ? '–' : v === 64 ? 'C' : v < 64 ? `L${64 - v}` : `R${v - 64}`);
  const ROWS: readonly { param: MixerControl['param']; label: string }[] = [
    { param: 'eq-hi', label: 'EQ hi' },
    { param: 'eq-mid-freq', label: 'Mid freq' },
    { param: 'eq-mid', label: 'EQ mid' },
    { param: 'eq-lo', label: 'EQ lo' },
    { param: 'aux-1', label: 'AUX 1' },
    { param: 'aux-2', label: 'AUX 2' },
    { param: 'efx', label: 'EFX' },
    { param: 'sub-mix', label: 'Sub mix' },
  ];
  const efx = $derived(value(control('efx-type')));
  const compressor = $derived(on(control('compressor')));
</script>

<section class="mixer" aria-label="{page.title}'s mixer as heard">
  <p class="head">
    <span class="soft small">
      {#if !online}Not plugged in: what was heard this visit stands below.
      {:else if !heard}Listening: move a fader or a knob on the L6max and it shows here; the mixer can't be asked where they stand.
      {:else}Heard {heard} of {L6MAX_CONTROLS.length} controls; the rest show once moved.{/if}
    </span>
    {#if mix.scene !== undefined}<span class="scene">Scene {'ABCD'[mix.scene] ?? mix.scene + 1}</span>{/if}
    <label class="small">
      Channel <select
        bind:value={channel}
        onchange={() => {
          setChannelOf(page, channel);
          mixers.forget(page);
        }}
        aria-label="The MIDI channel set in L6 Editor"
      >
        {#each Array.from({ length: 16 }, (_, i) => i + 1) as c (c)}<option value={c}>{c}</option>{/each}
      </select>
    </label>
  </p>
  <div class="strips">
    {#each strips as n (n)}
      {@const level = value(control('level', n))}
      {@const mute = on(control('mute', n))}
      <div class="strip" class:muted={mute}>
        <span class="ch">CH {n}</span>
        {#each ROWS as r (r.param)}
          {@const v = value(control(r.param, n))}
          <span class="row" title="{r.label}, CH {n}"><span class="k">{r.label}</span><span class="v num">{v ?? '–'}</span></span>
        {/each}
        <span class="row"><span class="k">Pan</span><span class="v num">{pan(value(control('pan', n)))}</span></span>
        <span class="fader" title="LEVEL CH {n}: {level ?? 'not heard yet'}">
          <span class="fill" class:unknown={level === undefined} style="height: {((level ?? 0) / 127) * 100}%"></span>
        </span>
        <span class="mute" class:on={mute} class:unknown={mute === undefined}>{mute === undefined ? 'Mute ?' : mute ? 'Muted' : 'Mute'}</span>
      </div>
    {/each}
  </div>
  <p class="soft small foot">
    Effect: {efx === undefined ? '–' : effectOf(efx)} · Compressor: {compressor === undefined ? '–' : compressor ? 'on' : 'off'} · by the L6max's default CC map; a map changed in L6
    Editor is learned in the MIDI log.
  </p>
</section>

<style>
  .head {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    flex-wrap: wrap;
    margin: 0 0 0.75rem;
  }
  .head label {
    margin-left: auto;
  }
  .scene {
    font-family: var(--mono);
    font-size: var(--fs-xs);
    padding: 0.1rem 0.4rem;
    border: 1px solid var(--line-strong);
    border-radius: 4px;
  }
  .strips {
    display: grid;
    grid-template-columns: repeat(8, minmax(4.5rem, 1fr));
    gap: 0.4rem;
    overflow-x: auto;
  }
  .strip {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    padding: 0.4rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--panel);
  }
  .strip.muted {
    opacity: 0.6;
  }
  .ch {
    font-weight: 600;
    font-size: 0.85rem;
  }
  .row {
    display: flex;
    justify-content: space-between;
    font-size: var(--fs-xs);
  }
  .k {
    color: var(--soft);
  }
  .fader {
    position: relative;
    height: 90px;
    margin: 0.3rem auto;
    width: 10px;
    border-radius: 5px;
    background: var(--line);
    overflow: hidden;
  }
  .fill {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    background: var(--accent);
  }
  .fill.unknown {
    background: transparent;
  }
  .mute {
    text-align: center;
    font-size: var(--fs-xs);
    border: 1px solid var(--line);
    border-radius: 4px;
    color: var(--soft);
  }
  .mute.on {
    color: var(--warn);
    border-color: var(--warn);
  }
  .mute.unknown {
    border-style: dashed;
  }
  .small {
    font-size: 0.8rem;
  }
  .foot {
    margin: 0.6rem 0 0;
  }
</style>
