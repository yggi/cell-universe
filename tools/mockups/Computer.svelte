<script lang="ts">
  // The proposed page of this computer (decision 150): the device page every device has (decision 147's Overview, Use,
  // Edit and Manage, their sub-pages from its driver), for the computer the app runs on, at its own address since it is
  // no library page. What the right pane's MIDI and audio tabs, the Record view, Settings' This browser and the Drivers
  // view hold of the computer today gathers here; the pane keeps its glances, each linking to its sub-page. Its facts are
  // core's (`LOCAL_DRIVER`, `LOCAL_LAYERS`, `hostFacts`, `HOST_WORDS`, `outputRouting`); the browser read, the setup, the
  // interfaces, the voices and the takes are illustrative.
  import { Keys } from '@yggi/webmidi/ui/panels';
  import { HOST_APIS, HOST_WORDS, LOCAL_DRIVER, LOCAL_LAYERS, outputRouting, rolesOf, ROLE_WORDS, toolsOf, unmet, type Host } from '../../src/core';
  import DeviceIcon from '../../src/app/item/DeviceIcon.svelte';
  import Icon from '../../src/app/Icon.svelte';
  import Dot from '../../src/ui/Dot.svelte';
  import Meter from '../../src/ui/Meter.svelte';
  import Segmented from '../../src/ui/Segmented.svelte';
  import TabList from '../../src/ui/TabList.svelte';
  import Table from '../../src/ui/Table.svelte';
  import Head from './Head.svelte';

  type View = 'overview' | 'keys' | 'run' | 'record' | 'audio' | 'device';
  let { view }: { view: View } = $props();

  // this browser as `src/web/local/host.ts` might read it on the owner's laptop (illustrative)
  const host: Host = {
    browser: 'Chrome 143',
    platform: 'Linux',
    touch: false,
    apis: { midi: true, 'audio-in': true, 'audio-out-choice': true, folder: true, usb: true, serial: true, hid: false },
  };
  const roles = rolesOf(LOCAL_DRIVER);
  const routing = outputRouting(host, { outputs: 3, unnamed: false }, []);

  const TIER: Record<View, 'overview' | 'control' | 'edit' | 'manage'> = {
    overview: 'overview',
    keys: 'control',
    run: 'control',
    record: 'control',
    audio: 'edit',
    device: 'manage',
  };
  const SUBS = {
    overview: [],
    control: [
      { id: 'keys', label: 'Keys' },
      { id: 'run', label: 'Run' },
      { id: 'record', label: 'Record' },
    ],
    edit: [
      { id: 'general', label: 'General' },
      { id: 'midi', label: 'MIDI' },
      { id: 'audio', label: 'Audio' },
    ],
    manage: [
      { id: 'device', label: 'Device' },
      { id: 'log', label: 'MIDI log' },
    ],
  } as const;
  let sub = $state('');
  $effect.pre(() => {
    sub = view;
  });

  // the voices this computer plays itself (its engines, decision 149 step 3), then the devices' as today's targets list them
  const VOICES = [
    { group: 'This computer · cells', items: ['Saw bass', 'FM piano', 'Glass pad', 'Kit: 808'] },
    { group: 'This computer · browser', items: ['Synth'] },
    { group: 'Circuit Tracks', items: ['Synth 1', 'Synth 2', 'Drums'] },
  ];
  let voice = $state('Saw bass');
  let pass = $state<'play' | 'pass'>('play');

  // its inputs as the audio tab lists them, each with its channels and what the browser allowed (illustrative)
  const INPUTS = [
    { name: 'Scarlett 2i2 USB', channels: 2, own: true, level: 0.42, allowed: true },
    { name: 'LiveTrak L6max', channels: 14, own: false, level: 0.18, allowed: true },
    { name: 'Built-in microphone', channels: 1, own: true, level: 0.05, allowed: false },
  ];
  type Input = (typeof INPUTS)[number];
  const INPUT_COLUMNS = [
    { id: 'name', label: 'Input' },
    { id: 'channels', label: 'Channels', align: 'end' as const, width: '6rem' },
    { id: 'whose', label: 'Whose', width: '10rem' },
    { id: 'level', label: 'Level', width: '12rem' },
  ];

  const TAKES = [
    { title: 'take 12 · Scarlett 1–2', when: '9:02', length: '0:41' },
    { title: 'take 11 · L6max, 14 tracks', when: 'yesterday', length: '12:05' },
  ];

  const FOLLOWERS = [
    { title: 'Circuit Tracks', offset: '+4 ms', heard: true },
    { title: 'EP-133', offset: '0 ms', heard: false },
  ];

  const apiRows = HOST_APIS.map((a) => ({ id: a, ...HOST_WORDS[a], has: host.apis[a] }));
  type ApiRow = (typeof apiRows)[number];
  const API_COLUMNS = [
    { id: 'label', label: 'API', width: '13rem' },
    { id: 'for', label: 'What it is for here' },
    { id: 'has', label: 'Here', width: '5rem' },
  ];
  const layerRows = LOCAL_LAYERS.map((l) => ({ id: l.id, what: l.capability?.what ?? '', needs: unmet(l.capability?.needs, host) }));
  type LayerRow = (typeof layerRows)[number];
  const LAYER_COLUMNS = [
    { id: 'id', label: 'Layer', width: '9rem' },
    { id: 'what', label: 'What it does' },
    { id: 'needs', label: 'Here', width: '9rem' },
  ];

  const CARDS = [
    {
      role: 'sequencer',
      acts: [
        { label: 'Run', at: 'Use › Run', built: 'elsewhere' },
        { label: 'Patch', at: 'Edit › MIDI', built: 'elsewhere' },
      ],
    },
    {
      role: 'recorder',
      acts: [
        { label: 'Record', at: 'Use › Record', built: 'elsewhere' },
        { label: 'Takes', at: 'Edit › Recordings', built: 'new' },
      ],
    },
    {
      role: 'synthesizer',
      acts: [
        { label: 'Keys', at: 'Use › Keys', built: 'elsewhere' },
        { label: 'Its voices', at: 'Use › Keys', built: 'new' },
      ],
    },
    {
      role: 'interface',
      acts: [
        { label: 'Output', at: 'Edit › Audio', built: 'elsewhere' },
        { label: 'Inputs', at: 'Edit › Audio', built: 'elsewhere' },
      ],
    },
  ] as const;
</script>

{#snippet face()}<DeviceIcon driver={LOCAL_DRIVER} online height={34} />{/snippet}

{#snippet cell(r: Input, c: { id: string })}
  {#if c.id === 'name'}<span class="row"><Dot tone={r.allowed ? 'on' : 'off'} />{r.name}</span>
  {:else if c.id === 'channels'}{r.channels}
  {:else if c.id === 'whose'}<span class="soft">{r.own ? 'its own (a port of it)' : 'a device’s, over USB'}</span>
  {:else}{#if r.allowed}<Meter value={r.level} label="{r.name} level" thin />{:else}<button type="button">Allow…</button>{/if}{/if}
{/snippet}

{#snippet apiCell(r: ApiRow, c: { id: string })}
  {#if c.id === 'label'}{r.label}{:else if c.id === 'for'}<span class="soft">{r.for}</span>{:else}<Dot tone={r.has ? 'on' : 'off'} /> {r.has ? 'yes' : 'no'}{/if}
{/snippet}

{#snippet layerCell(r: LayerRow, c: { id: string })}
  {#if c.id === 'id'}<code>{r.id}</code>{:else if c.id === 'what'}{r.what}{:else if r.needs.length}<span class="warn">needs {r.needs.join(', ')}</span>{:else}<Dot tone="on" /> yes{/if}
{/snippet}

<div class="page">
  <Head
    title="This computer"
    kind="DEV"
    {face}
    facts={[host.browser, host.platform, `${LOCAL_LAYERS.length} layers`]}
    chips={roles.map((r) => ({ label: r.role, guess: r.from !== 'driver', title: r.why }))}
    status={{ tone: 'on', text: 'always here' }}
    actions={[{ label: 'Run', icon: 'play', primary: true }]}
    parts={[
      { id: 'overview', label: 'Overview' },
      { id: 'control', label: 'Use', count: 3 },
      { id: 'edit', label: 'Edit', count: 3 },
      { id: 'manage', label: 'Manage', count: 2 },
    ]}
    part={TIER[view]}
  />
  {#if TIER[view] !== 'overview'}
    <div class="subs"><TabList tabs={SUBS[TIER[view]]} bind:value={sub} label="Its sub-pages" /></div>
  {/if}

  {#if view === 'overview'}
    <section class="cards">
      {#each CARDS as c (c.role)}
        <article class="card">
          <header>
            <h2>{ROLE_WORDS[c.role]?.label ?? c.role}</h2>
            {#if !roles.some((r) => r.role === c.role)}<span class="new small">no driver fact yet</span>{/if}
          </header>
          {#each c.acts as a (a.label)}
            <button type="button" class="act {a.built}"><span>{a.label}</span><span class="soft small">{a.at}</span></button>
          {/each}
        </article>
      {/each}
      <article class="card">
        <header><h2>How it stands</h2></header>
        <p class="row"><Dot tone="on" /> Leads the clock of “Studio, evening” at 120 BPM, 2 following</p>
        <p class="row"><Dot tone="on" /> Plays on Scarlett 2i2 USB, chosen here</p>
        <p class="row"><Dot tone="look" /> Built-in microphone not allowed yet</p>
      </article>
    </section>
    <p class="soft small">
      Its tools as its driver will declare them: {toolsOf(LOCAL_DRIVER).length
        ? toolsOf(LOCAL_DRIVER)
            .map((t) => t.label)
            .join(', ')
        : 'none yet (keys, run, record to come, each a layer’s)'}.
    </p>
  {:else if view === 'keys'}
    <section class="split">
      <div class="box">
        <p class="label">Plays</p>
        {#each VOICES as g (g.group)}
          <p class="soft small">{g.group}</p>
          <div class="chips">
            {#each g.items as v (v)}<button type="button" class:on={voice === v} class:elsewhere={!g.group.startsWith('This computer')} onclick={() => (voice = v)}>
                {v}
              </button>{/each}
          </div>
        {/each}
      </div>
      <div class="box grow">
        <div class="row between">
          <span class="row"><Icon name="midi" /> <b>{voice}</b> <span class="soft">· octave 3–5 · velocity 100</span></span>
          <Segmented
            small
            label="What the keys do"
            value={pass}
            options={[
              { value: 'play', label: 'Play it' },
              { value: 'pass', label: 'Pass on as the patch says' },
            ]}
            onchange={(v) => (pass = v)}
          />
        </div>
        <div class="keys"><Keys low={48} high={84} label="This computer's keys" onstrike={() => undefined} onunstrike={() => undefined} /></div>
        <p class="soft small">As today’s keys in the MIDI tab and the patch’s Keys row (decision 106), with the voice chosen here; its engines’ voices first.</p>
      </div>
    </section>
  {:else if view === 'run'}
    <section class="split">
      <div class="box dashed grow">
        <p class="label">As today’s clock deck (the MIDI tab)</p>
        <p class="row big"><b>120.0</b> BPM <span class="soft">· bar 17 · beat 3</span></p>
        <div class="row">
          <button type="button" class="primary"><Icon name="play" /> Start</button><button type="button">Continue</button><button type="button">Stop</button><button type="button">
            Tap
          </button>
        </div>
        <p class="soft small">Who leads: <b>this computer</b> · or a device it follows, heard back (decision 106)</p>
      </div>
      <div class="box grow">
        <p class="label">Following it</p>
        {#each FOLLOWERS as f (f.title)}
          <p class="row"><Dot tone={f.heard ? 'on' : 'look'} /> {f.title} <span class="soft small">offset {f.offset}{f.heard ? '' : ', not heard back yet'}</span></p>
        {/each}
        <p class="soft small">From its clock layer: it sends on USB while it leads, never passes one on.</p>
      </div>
    </section>
  {:else if view === 'record'}
    <section class="split">
      <div class="box dashed grow">
        <p class="label">As today’s Record view: the sample recorder over its rolling buffer</p>
        <div class="ring"></div>
        <div class="row"><button type="button" class="primary"><Icon name="record" /> Arm</button><button type="button">Record</button><button type="button">Keep</button></div>
      </div>
      <div class="box">
        <p class="label">In the background</p>
        <p class="row"><Dot tone="off" /> Not recording · up to 4 inputs at once, 3 h</p>
        <button type="button">Record in the background…</button>
        <p class="label">Its takes</p>
        {#each TAKES as t (t.title)}<p class="row new-row">{t.title} <span class="soft small">{t.when} · {t.length}</span></p>{/each}
      </div>
    </section>
    <Table label="Its inputs" columns={INPUT_COLUMNS} rows={INPUTS} key={(r) => r.name} {cell} />
  {:else if view === 'audio'}
    <section class="split">
      <div class="box dotted grow">
        <p class="label">Its output (as today’s, in the audio tab)</p>
        <p class="row"><Icon name="speaker" /> <b>Scarlett 2i2 USB</b> <span class="soft">· chosen here · level −6 dB</span></p>
        <p class="soft small">Who chooses: {routing.by === 'app' ? 'the app, from the outputs this browser lists' : routing.words.join(' ')}</p>
      </div>
      <div class="box grow">
        <p class="label">Its own interfaces, its ports (decision 078)</p>
        <p class="row"><Dot tone="on" /> Scarlett 2i2 USB <span class="soft small">inputs 1–2 · outputs 1–2</span></p>
        <p class="row"><Dot tone="on" /> Built-in speaker and microphone</p>
        <p class="soft small">Routes in the setup it runs that end at them, with their checks (147’s Edit › Audio).</p>
      </div>
    </section>
    <Table label="Its inputs" columns={INPUT_COLUMNS} rows={INPUTS} key={(r) => r.name} {cell} />
  {:else if view === 'device'}
    <Table label="What this browser offers" columns={API_COLUMNS} rows={apiRows} key={(r) => r.id} cell={apiCell} />
    <Table label="Its layers (decision 149)" columns={LAYER_COLUMNS} rows={layerRows} key={(r) => r.id} cell={layerCell} />
    <section class="split">
      <div class="box dotted grow">
        <p class="label">The library here (as today’s Settings › Storage)</p>
        <p class="row"><Dot tone="on" /> In this browser, mirrored to a folder</p>
      </div>
      <div class="box dotted grow">
        <p class="label">This build (as today’s system tab)</p>
        <p class="soft small">format 7 · the app’s commit</p>
      </div>
    </section>
  {/if}
</div>

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .subs {
    margin-top: -0.5rem;
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    gap: 0.7rem;
  }
  .card,
  .box {
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 0.7rem 0.8rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .card header {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
  }
  h2 {
    font-size: 0.95rem;
    margin: 0;
  }
  .act {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  .act.elsewhere,
  .dotted,
  .chips .elsewhere {
    border-style: dotted;
  }
  .act.new,
  .dashed,
  .new-row {
    border: 1px dashed var(--soft);
  }
  .new {
    border: 1px dashed var(--soft);
    border-radius: 3px;
    padding: 0 0.3rem;
  }
  .split {
    display: flex;
    gap: 0.8rem;
    align-items: stretch;
    flex-wrap: wrap;
  }
  .grow {
    flex: 1 1 22rem;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    margin: 0;
  }
  .between {
    justify-content: space-between;
    flex-wrap: wrap;
  }
  .big {
    font-size: 1.4rem;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .chips .on {
    outline: 2px solid var(--accent, currentColor);
  }
  .keys {
    --wm-keys-height: 6rem;
  }
  .ring {
    height: 6rem;
    border-radius: 4px;
    background: repeating-linear-gradient(90deg, var(--line) 0 2px, transparent 2px 7px);
  }
  .label {
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--soft);
    margin: 0;
  }
  .soft {
    color: var(--soft);
  }
  .small {
    font-size: 0.8rem;
  }
  .warn {
    color: var(--warn, #c66);
  }
  p {
    margin: 0;
  }
</style>
