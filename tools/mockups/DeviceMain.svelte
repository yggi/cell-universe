<script lang="ts">
  // The proposed main page of a device: built around its simple face (its look, decision 085) and its roles (decision
  // 102). The face at the left with how it stands and, for an instrument, its keys to play it as an instrument's page
  // plays (decision 123); at the right a card for each role, why it is held, and two quick actions, each marked by when
  // it is safe (decision 091's groups). A dashed action is new, a dotted one built but elsewhere today.
  import { Keys } from '@yggi/webmidi/ui/panels';
  import { driverOf, ROLE_WORDS } from '../../src/core';
  import { DO_GROUPS } from '../../src/app/contrib/types';
  import Icon from '../../src/app/Icon.svelte';
  import DeviceIcon from '../../src/app/item/DeviceIcon.svelte';
  import Dot from '../../src/ui/Dot.svelte';
  import Segmented from '../../src/ui/Segmented.svelte';
  import Head from './Head.svelte';
  import { rolesFor, type Mock } from './data';

  let { mock }: { mock: Mock } = $props();
  const driver = $derived(driverOf(mock.driver));
  const roles = $derived(rolesFor(mock));
  const instrument = $derived(roles.some((r) => r.role === 'synthesizer' || r.role === 'sampler'));
  let voice = $state('');
  const at = (g: string) => DO_GROUPS.find((d) => d.id === g)?.label ?? g;
</script>

<div class="page">
  <Head
    title={mock.title}
    kind="DEV"
    facts={[driver?.maker ?? '', `${roles.length} roles`]}
    chips={roles.map((r) => ({ label: ROLE_WORDS[r.role].label, guess: r.from !== 'driver', title: r.why }))}
    status={{ tone: 'on', text: `on ${mock.port}` }}
    actions={[
      { label: 'Read', icon: 'sync', primary: true },
      { label: 'Probe…', icon: 'check' },
    ]}
    parts={[
      { id: 'main', label: 'Overview' },
      { id: 'control', label: 'Control', count: mock.tools.length },
      { id: 'on', label: 'On it' },
      { id: 'for', label: 'For it' },
      { id: 'manage', label: 'Manage' },
    ]}
    part="main"
  >
    {#snippet face()}<DeviceIcon {driver} online height={36} />{/snippet}
  </Head>

  <div class="body">
    <section class="faceside" aria-label="Its face">
      <div class="big"><DeviceIcon {driver} online height={150} /></div>
      <dl>
        <dt class="label">Port</dt>
        <dd>{mock.port}</dd>
        <dt class="label">Firmware</dt>
        <dd>{mock.firmware}</dd>
        <dt class="label">Last read</dt>
        <dd class="num">2026-12-09 15:25 · unchanged</dd>
      </dl>
      {#if instrument && mock.voices.length}
        <div class="play">
          <div class="voice">
            <span class="label">Play</span>
            <Segmented small label="Voice" options={mock.voices.map((v) => ({ value: v, label: v }))} value={voice || mock.voices[0]!} onchange={(v) => (voice = v)} />
          </div>
          <div class="keys"><Keys low={48} high={72} label={voice || mock.voices[0]!} onstrike={() => undefined} onunstrike={() => undefined} /></div>
        </div>
      {/if}
    </section>

    <section class="roles" aria-label="Its roles">
      {#each roles as r (r.role)}
        {@const quick = mock.quick[r.role]}
        <article class="role">
          <header>
            <h2>{ROLE_WORDS[r.role].label}</h2>
            <span class="from" class:said={r.from !== 'driver'}>{r.from === 'driver' ? `driver: ${r.why}` : r.from === 'said' ? 'you said so' : 'probed'}</span>
          </header>
          <p class="says">{ROLE_WORDS[r.role].says}</p>
          {#if quick}
            <div class="quick">
              {#each quick as q (q.label)}
                <button type="button" class="act {q.built}" title={q.note}>
                  <Icon name={q.icon} size="0.95em" /><span class="t">{q.label}</span><span class="g">{at(q.safety)}</span>
                </button>
              {/each}
            </div>
          {/if}
        </article>
      {/each}
      <article class="role more">
        <header><h2>Last changed</h2></header>
        <p class="says"><Dot tone="off" /> {mock.last[0]}</p>
        <p class="says">{mock.last[1]}</p>
      </article>
    </section>
  </div>
</div>

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .body {
    display: grid;
    grid-template-columns: minmax(16rem, 22rem) 1fr;
    gap: 1rem;
    align-items: start;
  }
  .faceside {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 0.9rem;
  }
  .big {
    display: grid;
    place-items: center;
    padding: 0.6rem 0;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.25rem 0.8rem;
    margin: 0;
    font-size: 0.82rem;
  }
  dd {
    margin: 0;
  }
  .play {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    border-top: 1px solid var(--line);
    padding-top: 0.7rem;
  }
  .voice {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .keys {
    --wm-keys-height: 4.5rem;
  }
  .roles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    gap: 0.7rem;
  }
  .role {
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 0.7rem 0.8rem;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .role header {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
  }
  h2 {
    margin: 0;
    font-size: 0.95rem;
  }
  .from {
    margin-left: auto;
    font: 0.68rem var(--mono);
    color: var(--faint);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .from.said {
    color: var(--look);
  }
  .says {
    margin: 0;
    font-size: 0.8rem;
    color: var(--soft);
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  .quick {
    display: grid;
    grid-template-columns: 1fr;
    gap: 0.4rem;
    margin-top: auto;
  }
  .act {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 36px;
    padding: 0 0.55rem;
    font-size: 0.82rem;
    min-width: 0;
  }
  .act .t {
    flex: 1;
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .act .g {
    font: 0.6rem var(--mono);
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--faint);
  }
  .act.new {
    border-style: dashed;
  }
  .act.elsewhere {
    border-style: dotted;
  }
  .more {
    border-style: dashed;
  }
</style>
