<script lang="ts">
  // The proposed Pins tool of a protocell (2026-12-22): its seven free pins as they stand now, what each plays and what
  // it moves, one chosen and set beside the table, or being learned; under them the four channels its instruments are on.
  // Drawn from the driver's own roles; how each pin stands is illustrative, after the owner's board run of that day.
  import { driverOf, rolesOf, ROLE_WORDS } from '../../src/core';
  import DeviceIcon from '../../src/app/item/DeviceIcon.svelte';
  import { Chip, Dot, Field, Meter, Segmented, TabList, Table } from '@yggi/cell-ui/ui';
  import Head from './Head.svelte';

  let { learning = false }: { learning?: boolean } = $props();
  const driver = driverOf('microcell-protocell');
  const roles = driver ? rolesOf(driver).map((r) => ROLE_WORDS[r.role].label) : [];

  // illustrative: where each pin stands, what it was found to be and what it plays
  const PINS = [
    { gpio: 7, now: 0, found: '', does: 'C4', channel: 1, moves: '' },
    { gpio: 8, now: 0.04, found: 'touch', does: 'D4', channel: 1, moves: '' },
    { gpio: 9, now: 0.68, found: 'touch', does: 'E4', channel: 1, moves: 'synthlead bright' },
    { gpio: 10, now: 0.02, found: 'resistance', does: 'G4', channel: 1, moves: '' },
    { gpio: 11, now: 0.31, found: 'charge', does: 'CC 74', channel: 2, moves: '' },
    { gpio: 12, now: 0, found: 'touch', does: 'Kick', channel: 10, moves: '' },
    { gpio: 13, now: 0, found: 'touch', does: 'Snare', channel: 10, moves: '' },
  ];
  type Pin = (typeof PINS)[number];
  const COLUMNS = [
    { id: 'pin', label: 'Pin', width: '5rem' },
    { id: 'now', label: 'Now' },
    { id: 'found', label: 'Read by', width: '8rem' },
    { id: 'does', label: 'Plays', width: '6rem' },
    { id: 'channel', label: 'Channel', width: '6rem' },
    { id: 'moves', label: 'Pressing also moves', width: '11rem' },
  ];
  const PARTS = [
    { channel: 1, name: 'synthlead', keys: 1 },
    { channel: 2, name: 'synthbass', keys: 0 },
    { channel: 3, name: 'none', keys: 0 },
    { channel: 10, name: 'ensemble_kit', keys: 0 },
  ];
  const OPTIONS = ['ensemble_keys', 'synthbass', 'synthlead', 'synthpad', 'synthstab', 'clarinet', 'ensemble_kit', 'drumkit'];
  let chosen = $state<string | null>('9');
  let to = $state<'here' | 'usb' | 'both'>('both');
  let kind = $state<'note' | 'cc'>('note');
  let way = $state<'auto' | 'touch' | 'charge' | 'resistance'>('auto');
  const tab = $state({ on: 'pins' });
</script>

<div class="page">
  <Head
    title="protocell"
    kind="DEV"
    facts={[driver?.maker ?? '']}
    chips={roles.map((label) => ({ label }))}
    status={{ tone: 'on', text: 'on protocell' }}
    parts={[
      { id: 'main', label: 'Overview' },
      { id: 'control', label: 'Use' },
      { id: 'on', label: 'On it' },
      { id: 'manage', label: 'Manage' },
    ]}
    part="control"
  >
    {#snippet face()}<DeviceIcon {driver} online height={36} />{/snippet}
  </Head>
  <TabList
    tabs={[
      { id: 'remote', label: 'Remote control' },
      { id: 'cells', label: 'Instruments' },
      { id: 'pins', label: 'Pins' },
    ]}
    bind:value={tab.on}
    label="Its tools"
  />

  <div class="bar new">
    <span class="soft">Pins play</span>
    <Segmented
      label="Where the pins go"
      bind:value={to}
      options={[
        { value: 'here', label: 'Its own sound' },
        { value: 'usb', label: 'USB MIDI' },
        { value: 'both', label: 'Both' },
      ]}
    />
    <span class="soft end">Over USB it is a controller: a setup’s chains can take its pins as they take a keyboard’s keys.</span>
  </div>

  <div class="two">
    <Table columns={COLUMNS} rows={PINS} key={(p: Pin) => String(p.gpio)} label="Its pins" bind:selected={chosen} onselect={(k) => (chosen = k)}>
      {#snippet cell(p: Pin, c)}
        {#if c.id === 'pin'}<span class="pin"><Dot tone={p.now > 0.12 ? 'live' : p.found ? 'on' : 'off'} />{p.gpio}</span>
        {:else if c.id === 'now'}<div class="now"><Meter thin value={learning && p.gpio === 9 ? 0.9 : p.now} label="Pin {p.gpio} now" /></div>
        {:else if c.id === 'found'}{#if p.found}<Chip>{p.found}</Chip>{:else}<span class="soft">not touched yet</span>{/if}
        {:else if c.id === 'does'}{p.does}
        {:else if c.id === 'channel'}<span class="num">{p.channel}</span>
        {:else}<span class:soft={!p.moves}>{p.moves || (p.does.startsWith('CC') ? '' : 'volume')}</span>{/if}
      {/snippet}
    </Table>

    <aside class="set" aria-label="Pin 9">
      {#if learning}
        <h2>Pin 9: touch it</h2>
        <ol class="steps">
          <li class="done">Hands off, and off what is wired to it: read</li>
          <li class="now-step">Touch it as firmly as you will play it, and hold</li>
        </ol>
        <Meter value={0.9} text="+258 %" label="How far it moved" />
        <p class="soft">All three ways are read; the one it moves most is kept.</p>
        <div class="acts"><button type="button">Stop</button></div>
      {:else}
        <header>
          <h2>Pin 9</h2>
          <button type="button">Learn it</button>
        </header>
        <Field name="Plays" group>
          <div class="acts">
            <Segmented
              small
              label="What it plays"
              bind:value={kind}
              options={[
                { value: 'note', label: 'Note' },
                { value: 'cc', label: 'Controller' },
              ]}
            />
            <select aria-label="Its note"><option>E4</option></select>
            <select aria-label="Its channel"><option>channel 1 · synthlead</option><option>channel 10 · ensemble_kit</option></select>
          </div>
        </Field>
        <Field name="Pressing harder also moves" group>
          <div class="acts">
            <select aria-label="What pressure moves"><option>bright, of synthlead</option><option>volume</option><option>nothing</option></select>
          </div>
        </Field>
        <Field name="Read by" group>
          <Segmented
            small
            label="How it is read"
            bind:value={way}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'touch', label: 'Touch' },
              { value: 'charge', label: 'Charge' },
              { value: 'resistance', label: 'Resistance' },
            ]}
          />
        </Field>
        <p class="soft">Found by itself: touch, up to +258 % when pressed hard.</p>
      {/if}
    </aside>
  </div>

  <section class="parts new" aria-label="Channels">
    <h2>Channels</h2>
    <div class="four">
      {#each PARTS as p (p.channel)}
        <div class="part">
          <span class="pin"><Dot tone={p.keys ? 'live' : p.name === 'none' ? 'off' : 'on'} />Channel {p.channel}{p.channel === 10 ? ' · drums' : ''}</span>
          <select aria-label="What channel {p.channel} plays">
            <option selected={p.name === 'none'}>nothing</option>
            {#each OPTIONS as o (o)}<option selected={o === p.name}>{o}</option>{/each}
          </select>
        </div>
      {/each}
    </div>
  </section>
</div>

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  h2 {
    margin: 0;
    font-size: 1rem;
  }
  p {
    margin: 0;
  }
  .soft {
    color: var(--soft);
    font-size: 0.82rem;
  }
  .new {
    outline: 1px dashed var(--line-strong);
    outline-offset: 0.35rem;
    border-radius: 4px;
  }
  .bar,
  .acts,
  .pin {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    align-items: center;
  }
  .pin {
    gap: 0.4rem;
  }
  .end {
    margin-left: auto;
  }
  .two {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 21rem;
    gap: 1.2rem;
    align-items: start;
  }
  .now {
    min-width: 6rem;
  }
  .set {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    padding: 0.9rem 1rem;
    border: 1px dashed var(--line-strong);
    border-radius: 6px;
  }
  .set header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .steps {
    margin: 0;
    padding-left: 1.2rem;
    display: grid;
    gap: 0.3rem;
  }
  .done {
    color: var(--soft);
  }
  .now-step {
    font-weight: 600;
  }
  .parts {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .four {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 1rem;
  }
  .part {
    display: grid;
    gap: 0.35rem;
  }
</style>
