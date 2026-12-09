<script lang="ts">
  // The proposed instrument page, one layout for an instrument of cells and a Circuit Tracks patch: the shared head (its
  // facts in its line, where the patch's Name · Category · Genre · Size table stood), then the play strip (what stands in
  // the way with its fix, else its keys and auto-play over an audition), then its knobs (cells' optional parameters, the
  // patch's eight macros: what the device's own knobs turn), then its editor folded under them (cells' text, the patch
  // editor's tabs).
  import { Keys } from '@yggi/webmidi/ui/panels';
  import { driverOf, initialPatch } from '../../src/core';
  import PatchEditor from '../../src/app/drivers/circuit-tracks/PatchEditor.svelte';
  import DeviceIcon from '../../src/app/item/DeviceIcon.svelte';
  import Icon from '../../src/app/Icon.svelte';
  import Dot from '../../src/ui/Dot.svelte';
  import Slider from '../../src/ui/Slider.svelte';
  import Head from './Head.svelte';

  let { of, loaded = true }: { of: 'cells' | 'circuit'; loaded?: boolean } = $props();
  const ct = $derived(of === 'circuit');
  const body = initialPatch('Acid line');
  const KNOBS = $derived(
    ct
      ? ['Osc', 'Osc mod', 'Amp env', 'Filt env', 'Freq', 'Res', 'Mod', 'FX'].map((label, i) => ({ label, value: [0.3, 0.1, 0.5, 0.6, 0.45, 0.7, 0, 0.2][i]! }))
      : [
          { label: 'cutoff', value: 0.4 },
          { label: 'res', value: 0.3 },
        ],
  );
</script>

<div class="page">
  <Head
    title={ct ? 'Acid line' : 'Saw bass'}
    kind="INS"
    facts={ct ? ['circuit', 'bass', 'genre 0', '340 B'] : ['cells', 'bass', '2 knobs']}
    tags={ct ? ['circuit-tracks', 'made here'] : ['audition', 'bass']}
    status={ct ? (loaded ? { tone: 'live', text: 'Synth 1 of Circuit Tracks plays it' } : { tone: 'look', text: 'not loaded' }) : { tone: 'on', text: 'plays here, on cells' }}
    actions={ct
      ? [
          { label: loaded ? 'Load again' : 'Load into Synth 1', icon: 'import', primary: !loaded },
          { label: 'Save as new', icon: 'copy' },
          { label: 'Reset', icon: 'undo' },
        ]
      : [
          { label: 'Hear', icon: 'play', primary: true },
          { label: 'Render samples', icon: 'render' },
          { label: 'Similar in Cells', icon: 'cells' },
        ]}
  >
    {#snippet face()}
      {#if ct}<DeviceIcon driver={driverOf('circuit-tracks')} online height={36} />{:else}<span class="glyph"><Icon name="cells" size="2rem" /></span>{/if}
    {/snippet}
  </Head>

  <section class="play" aria-label="Play it">
    {#if ct && !loaded}
      <ul class="lines">
        <li><Dot tone="ok" />MIDI open in this browser</li>
        <li><Dot tone="ok" />Circuit Tracks plugged in</li>
        <li><Dot tone="look" />No synth holds it <button type="button">Load into Synth 1</button><button type="button">Synth 2</button></li>
      </ul>
    {:else}
      <div class="keys"><Keys low={36} high={60} label="Keys" onstrike={() => undefined} onunstrike={() => undefined} /></div>
      <div class="auto">
        <button type="button"><Icon name="play" size="0.9em" /> Auto-play</button>
        <span class="soft">over</span>
        <select><option>Bassline</option><option>Melody</option></select>
      </div>
    {/if}
  </section>

  <section class="knobs" aria-label="Its knobs">
    <h2 class="label">Knobs</h2>
    <div class="grid" style:--n={KNOBS.length}>
      {#each KNOBS as k (k.label)}
        <label class="knob">
          <span class="name">{k.label}</span><Slider value={k.value} min={0} max={1} step="0.01" aria-label={k.label} /><span class="num">{k.value.toFixed(2)}</span>
        </label>
      {/each}
    </div>
  </section>

  <details class="fold" open={ct}>
    <summary class="label">{ct ? 'Patch editor · six pages' : 'Its text · fragment seed_saw_bass'}</summary>
    {#if ct}<PatchEditor {body} from={body} live={loaded} onset={() => undefined} />{:else}<pre class="text">&bass from (&cutoff, &res) …</pre>{/if}
  </details>
</div>

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .glyph {
    display: grid;
    place-items: center;
    width: 3.2rem;
    height: 2.4rem;
    border: 1px solid var(--line);
    border-radius: 4px;
  }
  .play {
    display: flex;
    gap: 1rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .keys {
    --wm-keys-height: 5rem;
    flex: 0 1 38rem;
  }
  .auto {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  .auto button {
    display: inline-flex;
    gap: 0.3rem;
    align-items: center;
  }
  .lines {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.35rem;
  }
  .lines li {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  .soft {
    color: var(--soft);
  }
  .knobs {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  h2 {
    margin: 0;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
    gap: 0.4rem 1.2rem;
  }
  .knob {
    display: grid;
    grid-template-columns: 4.5rem 1fr 2.5rem;
    gap: 0.5rem;
    align-items: center;
    font-size: 0.82rem;
  }
  .name {
    font-family: var(--mono);
  }
  .fold summary {
    cursor: pointer;
    margin-bottom: 0.5rem;
  }
  .text {
    margin: 0;
    font: 0.8rem var(--mono);
    color: var(--soft);
  }
</style>
