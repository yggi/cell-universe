<script lang="ts">
  // The proposed devices view (2026-12-13): three sections by presence, New (seen, not kept), Known (kept and seen) and
  // Offline (kept, not seen, folded); each device one line (`Fold`) that opens into its card in place. The line says what
  // it is doing now (what each synth plays, what it holds, when it was read), how it stands, and one action; the card its
  // glance (what providers declare a device says at a glance), where it is used, and its tools as rows by tier. Values
  // the drivers don't hold yet (patch names, setups, last seen) are illustrative.
  import { driverOf } from '../../src/core';
  import DeviceIcon from '../../src/app/item/DeviceIcon.svelte';
  import Act from '../../src/ui/Act.svelte';
  import Head from '../../src/ui/Head.svelte';
  import Pill from '../../src/ui/Pill.svelte';
  import Segmented from '../../src/ui/Segmented.svelte';
  import Fold from './Fold.svelte';

  /** `cards`: every section a grid of cards, each open; else lines, the Circuit Tracks open. */
  let { cards = false }: { cards?: boolean } = $props();
  let look = $state<'lines' | 'cards'>(cards ? 'cards' : 'lines');
  let offlineOpen = $state(true);
  const ct = driverOf('circuit-tracks');
  const ep = driverOf('ep-133');
  const nts = driverOf('nts-1-mk2');
  const l6 = driverOf('zoom-livetrak-l6max');
  const ms = driverOf('zoom-ms-70cdr') ?? driverOf('ms-70cdr');
  const generic = driverOf('midi-device');
</script>

{#snippet ctBody()}
  <div class="glance">
    <div class="cell">
      <p class="k">Synth 1 · ch 1</p>
      <p class="v">Wobble Bass</p>
      <p class="s">patch 3 · kept as a page</p>
    </div>
    <div class="cell">
      <p class="k">Synth 2 · ch 2</p>
      <p class="v">Glass Pad</p>
      <p class="s">patch 12 · edited since read</p>
    </div>
    <div class="cell">
      <p class="k">Samples</p>
      <p class="v">64 slots</p>
      <p class="s">3 pulled · 3 in the library</p>
    </div>
    <div class="cell">
      <p class="k">Used in</p>
      <p class="v"><a href="#devices">Studio desk</a></p>
      <p class="s">its route to the Scarlett heard</p>
    </div>
  </div>
  <div class="tools">
    <Act label="Remote control" glyph="play" tag="use" href="#devices" />
    <Act label="Patches" glyph="play" tag="use" href="#devices" />
    <Act label="Patch editor" glyph="edit" tag="edit" href="#devices" />
    <Act label="Samples" glyph="edit" tag="edit" href="#devices" />
    <Act label="MIDI templates · 8" glyph="edit" tag="edit" href="#devices" />
    <Act label="Probe" glyph="check" tag="manage" href="#devices" />
  </div>
  <p class="foot">
    <span class="mono">Circuit Tracks MIDI</span> in · out · firmware <span class="mono">1.2</span> assumed <button class="ghost small">Say…</button> · 9 of 10 features · read 07:49
  </p>
{/snippet}

{#snippet epBody()}
  <div class="glance">
    <div class="cell">
      <p class="k">Pads</p>
      <p class="v">4 groups</p>
      <p class="s">a drum map kept</p>
    </div>
    <div class="cell">
      <p class="k">Samples</p>
      <p class="v">—</p>
      <p class="s">never pulled</p>
    </div>
    <div class="cell">
      <p class="k">Used in</p>
      <p class="v soft">no setup</p>
      <p class="s">&nbsp;</p>
    </div>
  </div>
  <div class="tools">
    <Act label="Face" glyph="play" tag="use" href="#devices" />
    <Act label="Pads" glyph="edit" tag="edit" href="#devices" />
    <Act label="Samples" glyph="edit" tag="edit" href="#devices" />
  </div>
  <p class="foot"><span class="mono">EP-133 KO II MIDI 1</span> · OS not read · 8 of 10 features · never read</p>
{/snippet}

{#snippet l6Body()}
  <p class="soft">Its driver knows it: <b>Zoom LiveTrak L6max</b>, a mixer and a recorder. Adding it keeps a page for it; nothing is sent.</p>
  <div class="ports">
    <span class="chip cell-ui-chip main">speaks · L6max Mixer Control Port</span>
    <span class="chip cell-ui-chip">jacks · L6max MIDI I/O Port</span>
    <span class="chip cell-ui-chip">editor · for L6 Editor Port</span>
  </div>
  <div class="tools">
    <Act label="Not mine: don’t offer it again" glyph="close" onclick={() => {}} />
  </div>
{/snippet}

{#snippet unknownBody()}
  <p class="soft">No driver knows a device by this port's name. Added, it is a MIDI device; a probe asks who it is and what it does.</p>
  <div class="tools">
    <Act label="Add and probe it" glyph="check" tag="manage" onclick={() => {}} />
    <Act label="Not mine: don’t offer it again" glyph="close" onclick={() => {}} />
  </div>
{/snippet}

{#snippet ntsBody()}
  <p class="soft">Last seen yesterday 22:14 on <span class="mono">NTS-1 digital kit mkII</span>. Studio desk expects it: that setup's check warns while it is away.</p>
  <div class="tools">
    <Act label="Templates for it · 2" glyph="edit" tag="edit" href="#devices" />
    <Act label="History" glyph="info" tag="manage" href="#devices" />
  </div>
{/snippet}

{#snippet icon(driver: typeof ct, online = false)}<DeviceIcon {driver} {online} height={26} />{/snippet}

<div class="page">
  <Head title="Devices" about="Found on their MIDI ports and their audio ports. Reading one sends only what its maker documents; nothing is written to a device.">
    <span class="num">4</span> kept · <span class="num">2</span> here · <span class="num">2</span> new · <a href="#devices">This computer</a>
    {#snippet actions()}
      <span class="row">
        <button class="ghost">Look again</button>
        <Segmented
          label="Shown as"
          small
          options={[
            { value: 'lines', label: 'Lines' },
            { value: 'cards', label: 'Cards' },
          ]}
          bind:value={look}
        />
      </span>
    {/snippet}
  </Head>

  <section class="group">
    <h2 class="label">New <span class="hint">seen, not kept</span> <span class="count num">2</span></h2>
    <div class:grid={look === 'cards'} class="list">
      <Fold title="LiveTrak L6max" sub="Zoom · mixer, recorder" fresh open={look === 'cards'}>
        {#snippet picture()}{@render icon(l6, true)}{/snippet}
        {#snippet facts()}3 ports{/snippet}
        {#snippet status()}<Pill tone="normal">new</Pill>{/snippet}
        {#snippet action()}<button class="primary small">Add</button>{/snippet}
        {@render l6Body()}
      </Fold>
      <Fold title="Probe Synth" sub="no driver knows it" fresh open={look === 'cards'}>
        {#snippet picture()}{@render icon(generic, true)}{/snippet}
        {#snippet facts()}1 port{/snippet}
        {#snippet status()}<Pill tone="look">unknown</Pill>{/snippet}
        {#snippet action()}<button class="primary small">Add</button>{/snippet}
        {@render unknownBody()}
      </Fold>
    </div>
  </section>

  <section class="group">
    <h2 class="label">Known <span class="hint">kept and seen</span> <span class="count num">2</span></h2>
    <div class:grid={look === 'cards'} class="list">
      <Fold title="Circuit Tracks" sub="Novation · synth, sampler, sequencer" open>
        {#snippet picture()}{@render icon(ct, true)}{/snippet}
        {#snippet facts()}Wobble Bass · Glass Pad · read 07:49{/snippet}
        {#snippet status()}<Pill tone="normal">in Studio desk</Pill>{/snippet}
        {#snippet action()}<button class="small">Read</button><button class="ghost small" aria-label="More">⋯</button>{/snippet}
        {@render ctBody()}
      </Fold>
      <Fold title="EP-133 K.O. II" sub="Teenage Engineering · sampler" open={look === 'cards'}>
        {#snippet picture()}{@render icon(ep, true)}{/snippet}
        {#snippet facts()}never read{/snippet}
        {#snippet status()}<Pill tone="quiet">no setup</Pill>{/snippet}
        {#snippet action()}<button class="small">Read</button><button class="ghost small" aria-label="More">⋯</button>{/snippet}
        {@render epBody()}
      </Fold>
    </div>
  </section>

  <section class="group">
    <h2 class="label">
      <button class="fold-head" aria-expanded={offlineOpen} onclick={() => (offlineOpen = !offlineOpen)}>Offline</button>
      <span class="hint">kept, not seen</span> <span class="count num">2</span>
    </h2>
    {#if offlineOpen}
      <div class:grid={look === 'cards'} class="list">
        <Fold title="NTS-1 digital kit mkII" sub="Korg · synth, effect" dim open={look === 'cards'}>
          {#snippet picture()}{@render icon(nts)}{/snippet}
          {#snippet facts()}seen yesterday 22:14{/snippet}
          {#snippet status()}<Pill tone="look">Studio desk misses it</Pill>{/snippet}
          {@render ntsBody()}
        </Fold>
        <Fold title="MS-70CDR" sub="Zoom · effect" dim open={look === 'cards'}>
          {#snippet picture()}{@render icon(ms)}{/snippet}
          {#snippet facts()}never seen here{/snippet}
          {#snippet status()}<Pill tone="quiet">no setup</Pill>{/snippet}
          <p class="soft">Kept from a setup's page; never plugged into this computer. Its pages and templates stay; nothing about it is read.</p>
        </Fold>
      </div>
    {/if}
  </section>
  <p class="soft small">Other MIDI ports: Midi Through Port-0. Audio interfaces are named once an input has been allowed.</p>
</div>

<style>
  .page {
    max-width: 62rem;
  }
  .row {
    display: inline-flex;
    gap: 0.5rem;
    align-items: center;
  }
  .group {
    margin-top: 1.4rem;
  }
  h2 {
    display: flex;
    align-items: baseline;
    gap: 0.6rem;
    margin: 0 0 0.6rem;
  }
  .hint {
    text-transform: none;
    letter-spacing: 0;
    font-family: var(--sans);
    color: var(--faint);
    font-size: 0.8rem;
  }
  .count {
    color: var(--soft);
  }
  .fold-head {
    all: unset;
    cursor: pointer;
  }
  .fold-head::before {
    content: '▾ ';
    color: var(--faint);
  }
  .list {
    display: grid;
    gap: 0.5rem;
  }
  .list.grid {
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 26rem), 1fr));
    align-items: start;
  }
  .glance {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
    border: 1px solid var(--line);
  }
  .cell {
    padding: 0.55rem 0.75rem;
    border-right: 1px solid var(--line);
    min-width: 0;
  }
  .cell:last-child {
    border-right: 0;
  }
  .cell p {
    margin: 0;
  }
  .k {
    font-family: var(--mono);
    font-size: 0.66rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--faint);
  }
  .v {
    font-weight: 600;
    margin-top: 0.2rem !important;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .v a {
    color: var(--text);
  }
  .s {
    font-size: 0.75rem;
    color: var(--soft);
  }
  .tools {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
    gap: 0 1rem;
  }
  .foot {
    margin: 0;
    font-size: 0.78rem;
    color: var(--soft);
  }
  .ports {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .chip {
    font-family: var(--mono);
    font-size: 0.75rem;
  }
  .chip.main {
    border-color: var(--accent);
  }
  .mono {
    font-family: var(--mono);
    font-size: 0.75rem;
  }
  .soft {
    color: var(--soft);
    margin: 0;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
