<script lang="ts">
  // A LiveTrak's channel strips (decisions 055 and 056): the values known, each "–" where none is (not heard yet, or
  // not in a preset); on a device's page each moved here sends its control change, through `onset`.
  import type { LiveTrakMixer, MixerControl } from '../../../core';

  let { map, values, onset }: { map: LiveTrakMixer; values: Readonly<Record<string, number>>; onset?: (id: string, value: number) => void } = $props();

  const control = (param: MixerControl['param'], strip?: number) => map.controls.find((c) => c.param === param && c.strip === strip);
  const value = (c: MixerControl | undefined) => (c ? values[c.id] : undefined);
  const on = (c: MixerControl | undefined) => (value(c) === undefined ? undefined : value(c)! >= 64);
  const pan = (v: number | undefined) => (v === undefined ? '–' : v === 64 ? 'C' : v < 64 ? `L${64 - v}` : `R${v - 64}`);
  const ALL: readonly { param: MixerControl['param']; label: string }[] = [
    { param: 'eq-hi', label: 'EQ hi' },
    { param: 'eq-mid-freq', label: 'Mid freq' },
    { param: 'eq-mid', label: 'EQ mid' },
    { param: 'eq-lo', label: 'EQ lo' },
    { param: 'aux-1', label: 'AUX 1' },
    { param: 'aux-2', label: 'AUX 2' },
    { param: 'efx', label: 'EFX' },
    { param: 'sub-mix', label: 'Sub mix' },
    { param: 'pan', label: 'Pan' },
  ];
  const ROWS = $derived(ALL.filter((r) => control(r.param, 1)));
  const efx = $derived(value(control('efx-type')));
  const compressor = $derived(on(control('compressor')));
  const set = (c: MixerControl | undefined, e: Event) => c && onset?.(c.id, Number((e.currentTarget as HTMLInputElement).value));
</script>

{#snippet slider(c: MixerControl | undefined, label: string, vertical = false)}
  {@const v = value(c)}
  {#if onset && c}
    <input
      type="range"
      min="0"
      max="127"
      class:vertical
      class:unknown={v === undefined}
      value={v ?? 64}
      aria-label={c.name}
      title="{label}: {v ?? 'not heard yet'}"
      oninput={(e) => set(c, e)}
    />
  {/if}
{/snippet}

<div class="strips" style:--n={map.strips.length}>
  {#each map.strips as n (n)}
    {@const level = control('level', n)}
    {@const mute = control('mute', n)}
    <div class="strip" class:muted={on(mute)}>
      <span class="ch">CH {n}</span>
      {#each ROWS as r (r.param)}
        {@const c = control(r.param, n)}
        {@const v = value(c)}
        <span class="row" title="{r.label}, CH {n}"><span class="k">{r.label}</span><span class="v num">{r.param === 'pan' ? pan(v) : (v ?? '–')}</span></span>
        {@render slider(c, r.label)}
      {/each}
      {#if onset}
        {@render slider(level, 'Level', true)}
      {:else}
        <span class="fader" title="LEVEL CH {n}: {value(level) ?? '–'}">
          <span class="fill" class:unknown={value(level) === undefined} style="height: {((value(level) ?? 0) / 127) * 100}%"></span>
        </span>
      {/if}
      <span class="row"><span class="k">Level</span><span class="v num">{value(level) ?? '–'}</span></span>
      {#if onset && mute}
        <button
          type="button"
          class="mute"
          class:on={on(mute)}
          class:unknown={on(mute) === undefined}
          aria-pressed={on(mute) ?? false}
          onclick={() => onset(mute.id, on(mute) ? 0 : 127)}
        >
          {on(mute) === undefined ? 'Mute ?' : on(mute) ? 'Muted' : 'Mute'}
        </button>
      {:else}
        <span class="mute" class:on={on(mute)} class:unknown={on(mute) === undefined}>{on(mute) === undefined ? 'Mute ?' : on(mute) ? 'Muted' : 'Mute'}</span>
      {/if}
    </div>
  {/each}
</div>
<p class="soft small foot">Effect: {efx === undefined ? '–' : map.effectOf(efx)} · Compressor: {compressor === undefined ? '–' : compressor ? 'on' : 'off'}</p>

<style>
  .strips {
    display: grid;
    grid-template-columns: repeat(var(--n), minmax(4.75rem, 1fr));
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
  input[type='range'] {
    width: 100%;
    height: 14px;
    margin: 0 0 0.15rem;
    accent-color: var(--accent);
  }
  input[type='range'].unknown {
    opacity: 0.35;
  }
  input[type='range'].vertical {
    writing-mode: vertical-lr;
    direction: rtl;
    width: 22px;
    height: 90px;
    margin: 0.3rem auto;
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
    padding: 0.1rem 0;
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
