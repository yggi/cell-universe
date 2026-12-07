<script lang="ts">
  // Background recording in the audio tab (decision 088, cell-universe#116): the inputs ticked, the depth, Start and
  // Stop, how long it has run, a meter for each channel of each input, the room left and what a closed tab left.
  import { RECORD_BOUNDS } from '../../core';
  import { background, clock } from '../background.svelte';
  import Icon from '../Icon.svelte';
  import { session } from '../session.svelte';

  const rec = $derived(background.running);
  const low = $derived(background.room !== undefined && background.room < RECORD_BOUNDS.warnSeconds);
  const leftSize = $derived(background.left.reduce((n, l) => n + l.size, 0));
  const mb = (b: number) => `${(b / 1024 / 1024).toFixed(1)} MB`;
</script>

{#if rec}
  <p class="now">
    <span class="dot warn"></span>
    <strong class="num">{clock(background.seconds)}</strong>
    <span class="soft small">· {rec.inputs.length === 1 ? rec.inputs[0]!.label : `${rec.inputs.length} inputs`}</span>
    <button class="rec" aria-label="Stop and keep" title="Stop, and keep its tracks in the library" onclick={() => void background.stop()}>
      <Icon name="stop" size="0.9em" /> Stop
    </button>
  </p>
  {#each rec.inputs as input, k (k)}
    <div class="input">
      <span class="soft small" title={input.label}>
        {input.label} · {input.channels} channel{input.channels === 1 ? '' : 's'} · {input.tracks.length} track{input.tracks.length === 1 ? '' : 's'}
      </span>
      <div class="meters" role="img" aria-label="{input.label}'s levels">
        {#each background.levels[k] ?? [] as level, c (c)}
          <span class="meter" class:clip={level >= 0.999} title="Channel {c + 1}"><span style:height="{Math.round(Math.sqrt(level) * 100)}%"></span></span>
        {/each}
      </div>
    </div>
  {/each}
  {#if background.room !== undefined}
    <p class="small" class:warn={low}>{low ? 'Room for only' : 'Room for'} {clock(background.room)} more.</p>
  {/if}
{:else}
  <fieldset>
    <legend class="soft small">Record from</legend>
    {#each background.choices as c (c.id)}
      <label class="small">
        <input type="checkbox" checked={background.chosen.includes(c.id)} onchange={() => background.toggle(c.id)} />
        {c.label}
      </label>
    {/each}
  </fieldset>
  <p class="row">
    <label class="small">
      As <select bind:value={background.format}>
        <option value="pcm24">24-bit</option>
        <option value="float32">32-bit float</option>
      </select>
    </label>
    <button class="rec" disabled={!session.library || background.starting || !background.chosen.length} onclick={() => void background.start()}>
      <span class="dot"></span> Record
    </button>
  </p>
  <p class="soft small">It keeps recording whatever you open, up to {RECORD_BOUNDS.hours} hours; each track a recording, several a multitrack.</p>
{/if}
{#if background.said}<p class="small">{background.said}</p>{/if}
{#if background.left.length && !rec}
  <p class="small">A closed tab left {background.left.length} track{background.left.length === 1 ? '' : 's'} ({mb(leftSize)}), not yet kept.</p>
  <p class="row">
    <button onclick={() => void background.keepLeft()}>Keep</button>
    <button class="ghost" onclick={() => void background.dropLeft()}>Drop</button>
  </p>
{/if}

<style>
  .now,
  .row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0 0 0.5rem;
  }
  .now .rec {
    margin-left: auto;
  }
  .rec {
    color: var(--warn);
    border-color: var(--warn);
  }
  fieldset {
    border: 0;
    margin: 0 0 0.5rem;
    padding: 0;
    display: grid;
    gap: 0.2rem;
  }
  legend {
    padding: 0;
    margin-bottom: 0.2rem;
  }
  .input {
    margin: 0 0 0.5rem;
  }
  .meters {
    display: flex;
    gap: 2px;
    height: 2.5rem;
    margin-top: 0.2rem;
  }
  .meter {
    flex: 1;
    max-width: 1rem;
    display: flex;
    align-items: flex-end;
    background: var(--line);
  }
  .meter > span {
    width: 100%;
    background: var(--ok);
  }
  .meter.clip > span {
    background: var(--warn);
  }
  .warn {
    color: var(--warn);
  }
</style>
