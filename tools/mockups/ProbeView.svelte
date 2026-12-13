<script lang="ts">
  // The proposed probe (2026-12-13), as a device's Manage › Probe draws it: three parts, each a `Fold` or a `Section`
  // that every check shares. The plan one line of what will run (opened to change it); the run a row of its three steps,
  // Probe, Capture and Verify, the next one primary; what it found a line a tier, its verdict and its gist, opened into
  // what it said; what a capture would change a line with its count, opened into the Delta. Roles leave the probe for
  // the device's head, where they already show. The findings are the device-probe e2e's own (2026-12-13).
  import { driverOf } from '../../src/core';
  import DeviceIcon from '../../src/app/item/DeviceIcon.svelte';
  import Delta from '../../src/ui/Delta.svelte';
  import Pill from '../../src/ui/Pill.svelte';
  import Chip from '../../src/ui/Chip.svelte';
  import Head from './Head.svelte';
  import Fold from './Fold.svelte';

  /** `plan`: the plan opened to change it, before a run. */
  let { plan = false }: { plan?: boolean } = $props();
  const generic = driverOf('midi-device');
  const PARTS = [
    { id: 'identity', label: 'Who it is', tier: 'Device' },
    { id: 'channel', label: 'Where it is heard', tier: 'Wire' },
    { id: 'programs', label: 'Programs', tier: 'Interplay' },
    { id: 'ccs', label: 'CCs', tier: 'Interplay' },
  ];
  let parts = $state(PARTS.map((p) => p.id));
  const toggle = (id: string) => (parts = parts.includes(id) ? parts.filter((p) => p !== id) : [...parts, id]);
</script>

{#snippet step(n: number, label: string, says: string, state: 'done' | 'next' | 'later')}
  <div class="step {state}">
    <span class="n num">{state === 'done' ? '✓' : n}</span>
    <span class="what"><b>{label}</b><span>{says}</span></span>
    {#if state === 'next'}<button class="primary">{label}</button>{:else if state === 'done'}<button class="ghost small">Again</button>{/if}
  </div>
{/snippet}

<div class="page">
  <Head
    title="Probe Synth"
    kind="DEV"
    facts={['generic']}
    chips={[
      { label: 'Synthesizer', title: 'its voice' },
      { label: 'Control', guess: true, title: 'the probe heard it send' },
      { label: '+ role', guess: true, title: 'the person’s word, in a popover' },
    ]}
    status={{ tone: 'on', text: 'on Probe Synth' }}
    actions={[{ label: 'Read', icon: 'sync', primary: true }]}
    parts={[
      { id: 'main', label: 'Overview' },
      { id: 'use', label: 'Use' },
      { id: 'edit', label: 'Edit' },
      { id: 'probe', label: 'Manage · Probe' },
    ]}
    part="probe"
  >
    {#snippet face()}<DeviceIcon driver={generic} online height={36} />{/snippet}
  </Head>

  <div class="body">
    <Fold title="Plan" sub="as a synthesizer" open={plan}>
      {#snippet facts()}all 4 parts · its channel found · 4 programs · CCs 70–75 · at C4{/snippet}
      {#snippet status()}<span class="soft small">33 steps · about 28 s · hears Scarlett 2i2 USB</span>{/snippet}
      <div class="fields">
        <label class="f">Probe as <select><option>a synthesizer</option><option>an effect, played through</option></select></label>
        <label class="f">Channel <select><option>find it (1–16)</option><option>3</option></select></label>
        <label class="f">Note <input value="C4" class="short" /></label>
        <label class="f">Programs <input type="number" value="4" class="short" /></label>
        <label class="f">CCs <input type="number" value="70" class="short" /> to <input type="number" value="75" class="short" /></label>
      </div>
      <div class="parts">
        <span class="k">Parts</span>
        {#each PARTS as p (p.id)}<Chip pressed={parts.includes(p.id)} onclick={() => toggle(p.id)}>{p.label} <span class="soft">· {p.tier}</span></Chip>{/each}
      </div>
      <p class="soft small">Bank select, data entry, NRPN, RPN and the channel modes are never swept.</p>
    </Fold>

    <div class="steps" aria-label="Its steps">
      {@render step(1, 'Probe', plan ? 'play, switch and sweep it, listening' : 'ran 07:46, 28 s', plan ? 'next' : 'done')}
      {@render step(2, 'Capture', plan ? 'keep what it found as its profile' : '11 changes to its profile page', plan ? 'later' : 'next')}
      {@render step(3, 'Verify', 'play it again against its profile', 'later')}
    </div>

    {#if !plan}
      <section class="found">
        <h2 class="label">What it found</h2>
        <div class="list">
          <Fold title="Device">
            {#snippet status()}<Pill tone="normal">clear</Pill>{/snippet}
            {#snippet facts()}says it is id 7D · an instrument and a control{/snippet}
          </Fold>
          <Fold title="Wire">
            {#snippet status()}<Pill tone="normal">clear</Pill>{/snippet}
            {#snippet facts()}sounds on channel 3 · heard on Scarlett 2i2 USB Stereo{/snippet}
          </Fold>
          <Fold title="Interplay" open>
            {#snippet status()}<Pill tone="look">look</Pill>{/snippet}
            {#snippet facts()}2 of 4 programs · CC 74 · program 4 silent{/snippet}
            <ul class="says">
              <li class="look">1 program sounded nothing: 4.</li>
              <li class="look">Each CC swept was left at 64: its value before is not known.</li>
              <li>2 of 4 programs change its sound: 2, 3.</li>
              <li>1 of 6 CCs change its sound: CC 74.</li>
            </ul>
            <table>
              <thead><tr><th>CC</th><th>Level moved</th><th>Tone moved</th></tr></thead>
              <tbody><tr><td>CC 74</td><td class="num">0.0 dB</td><td class="num">+18.3 dB</td></tr></tbody>
            </table>
          </Fold>
          <Fold title="Latency">
            {#snippet status()}<Pill tone="normal">18 ms</Pill>{/snippet}
            {#snippet facts()}its notes sound 18 ms after they are sent{/snippet}
            {#snippet action()}<button class="small">Keep as its latency</button>{/snippet}
          </Fold>
        </div>
      </section>

      <section class="found">
        <h2 class="label">A capture would change</h2>
        <Fold title="Its profile page" sub="devices/probe-synth/profile.md">
          {#snippet facts()}11 values, all new{/snippet}
          {#snippet action()}<button class="primary small">Capture</button>{/snippet}
          <Delta
            label="What a capture changes"
            rows={[
              { key: 'a', label: 'Says it is', from: '—', to: 'Maker id 7D, family · model 1 · 2' },
              { key: 'b', label: 'Probed as', from: '—', to: 'synthesizer' },
              { key: 'c', label: 'Sounds on channel', from: '—', to: '3' },
              { key: 'd', label: 'Heard on', from: '—', to: 'Scarlett 2i2 USB Stereo' },
              { key: 'e', label: 'CCs that change it', from: '—', to: 'CC 74' },
            ]}
          />
        </Fold>
      </section>
    {/if}
  </div>
</div>

<style>
  .page {
    max-width: 62rem;
  }
  .body {
    display: grid;
    gap: 0.9rem;
    margin-top: 1rem;
  }
  .fields {
    display: flex;
    flex-wrap: wrap;
    gap: 0.8rem 1.4rem;
  }
  .f {
    display: inline-flex;
    gap: 0.5rem;
    align-items: center;
  }
  .short {
    width: 4.5rem;
  }
  .parts {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
  }
  .k {
    font-family: var(--mono);
    font-size: 0.66rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--faint);
    margin-right: 0.4rem;
  }
  .steps {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    border: 1px dashed var(--accent);
  }
  .step {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.6rem 0.8rem;
    border-right: 1px solid var(--line);
  }
  .step:last-child {
    border-right: 0;
  }
  .step.later {
    opacity: 0.5;
  }
  .n {
    display: inline-grid;
    place-items: center;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 50%;
    border: 1px solid var(--line-strong);
    font-size: 0.75rem;
    flex: none;
  }
  .step.next .n {
    border-color: var(--accent);
  }
  .what {
    display: grid;
    flex: 1;
    min-width: 0;
    font-size: 0.8rem;
  }
  .what span {
    color: var(--soft);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  h2 {
    margin: 0.4rem 0 0.5rem;
  }
  .list {
    display: grid;
    gap: 0.4rem;
  }
  .says {
    margin: 0;
    padding-left: 1.1rem;
    display: grid;
    gap: 0.25rem;
  }
  .says .look {
    color: var(--look, #e0a030);
  }
  table {
    border-collapse: collapse;
    font-size: 0.85rem;
  }
  th,
  td {
    text-align: left;
    padding: 0.3rem 0.9rem 0.3rem 0;
    border-bottom: 1px solid var(--line);
  }
  .soft {
    color: var(--soft);
    margin: 0;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
