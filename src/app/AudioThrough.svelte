<script lang="ts">
  // A processor of audio's page (decision 180): an audio input of this computer's chosen and played live through its piece
  // on cells' shell, its input and what it plays as two meters, its controls as sliders moved as it plays.
  import { inputDevices, type InputDevice } from '@yggi/cell-ui/web';
  import type { ItemPage } from '../core';
  import Meter from '../ui/Meter.svelte';
  import Slider from '../ui/Slider.svelte';
  import Icon from './Icon.svelte';
  import { through } from './through.svelte';

  let { page }: { page: ItemPage } = $props();

  /** A meter's empty end, in dB below full scale. */
  const FLOOR = 48;
  let devices = $state.raw<InputDevice[]>([]);
  let device = $state('');
  const playing = $derived(through.page === page.name);
  $effect(() => void inputDevices().then((d) => (devices = d)));
  $effect(() => () => {
    if (through.page === page.name) through.stop();
  });

  async function play() {
    if (playing) return through.stop();
    await through.start(page, device || undefined);
    devices = await inputDevices(); // named once a device is allowed
  }
  const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
  const share = (x: number) => Math.max(0, (db(x) + FLOOR) / FLOOR);
  const said = (x: number) => (Number.isFinite(db(x)) ? `${db(x).toFixed(0)} dBFS` : 'silent');
</script>

<section class="through" aria-label="Play live through it">
  <p class="soft">
    A processor of audio written in cells: its piece plays over <code>&amp;in</code>, a live input. Choose an input of this computer's, a device or a microphone, and hear it
    through it as you play.
  </p>
  <div class="row">
    <label>
      Input
      <select bind:value={device} disabled={playing} aria-label="The input played through it">
        <option value="">The system's default</option>
        {#each devices as d (d.id)}<option value={d.id}>{d.label}</option>{/each}
      </select>
    </label>
    <button type="button" class:primary={!playing} disabled={through.starting} onclick={play}>
      <Icon name={playing ? 'stop' : 'play'} />{playing ? 'Stop' : through.starting ? 'Starting…' : 'Play live through it'}
    </button>
    {#if playing && through.live}<span class="soft small" data-latency={through.latency}>
        heard {Math.round(through.latency * 1000)} ms after it comes in{through.late ? `, ${through.late} frames late` : ''}
      </span>{/if}
  </div>
  {#if playing && through.live}
    <div class="meters">
      <span class="soft small">in</span><Meter thin value={share(through.levels.input)} label="The input’s level" text={said(through.levels.input)} />
      <span class="soft small">out</span><Meter thin value={share(through.levels.out)} label="What it plays, its level" text={said(through.levels.out)} />
    </div>
    {#each through.controls as c (c.index)}
      <label class="control">
        <span class="name">{c.cell} <span class="soft small">{c.label}</span></span>
        <Slider min={c.lo} max={c.hi} step={c.step} value={through.values[c.index] ?? c.value} aria-label={`${c.cell}: ${c.label}`} oninput={(v) => void through.set(c.index, v)} />
        <span class="num small">{(through.values[c.index] ?? c.value).toFixed(c.step >= 1 ? 0 : 2)}{c.unit ? ` ${c.unit}` : ''}</span>
      </label>
    {/each}
  {/if}
  {#if through.problem && (playing || !through.page)}<p class="warn" role="alert">{through.problem}</p>{/if}
</section>

<style>
  .through {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    align-items: center;
  }
  label {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  .meters {
    display: grid;
    grid-template-columns: 2rem minmax(0, 16rem);
    gap: 0.3rem 0.5rem;
    align-items: center;
  }
  .control .name {
    min-width: 7rem;
  }
  .num {
    font-family: var(--mono, monospace);
    min-width: 5rem;
  }
  .soft {
    color: var(--soft);
    margin: 0;
  }
  .small {
    font-size: 0.85rem;
  }
  .warn {
    color: var(--warn);
    margin: 0;
  }
</style>
