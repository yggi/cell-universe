<script lang="ts">
  // A device's bare pins on one page (decision 195): a row a pin as it stands now (how near a hand is, or how firmly it is
  // pressed, how it is read, what it plays and where), the one chosen set beside the table or learned there, and under them the channels, each
  // its instrument.
  import { Chip, Dot, Field, Meter, NumberField, Segmented, Table } from '@yggi/cell-ui/ui';
  import { untrack } from 'svelte';
  import { AS_CHANNEL_1, drumLabel, GM_DRUMS, KNOB_CC, knobRoute, learnEvery, noteName, pinsOf, programControlsOf, type DevicePage, type InputNow, type Pin } from '../../../core';
  import { devices } from '../../devices.svelte';
  import { manifestOf } from './program.svelte';
  import { pins } from './pins.svelte';
  import { slots, takesOf } from './slots.svelte';

  let { page }: { page: DevicePage } = $props();
  const manifest = $derived(manifestOf(page));
  const all = $derived(manifest ? pinsOf(manifest) : []);
  const online = $derived(!!devices.foundFor(page));
  const at = $derived(pins.of(page));
  const read = $derived(online && !!at.values);
  const named = (id: string) => manifest?.controls.find((c) => c.id === id);
  const value = (id: string) => {
    const c = named(id);
    return c ? pins.value(page, c) : 0;
  };

  $effect(() => {
    if (!online) return;
    return untrack(() => pins.watch(page));
  });
  // the instruments in its slots, for a channel to be given one
  $effect(() => {
    if (online) untrack(() => void slots.read(page));
  });

  let chosen = $state<string | null>(null);
  const pin = $derived(all.find((p) => p.source === chosen) ?? all[0]);
  // (nothing where it can't be read: how a pin last stood is no longer how it stands)
  const now = (p: Pin): InputNow | undefined => (online && !at.problem ? at.now?.inputs[p.input] : undefined);
  const playing = (channel: number) => at.playing?.get(channel);
  const ways = $derived(pin?.way.options ?? []);
  // (by itself first: its last)
  const wayOptions = $derived([...ways.slice(-1), ...ways.slice(0, -1)].map((label) => ({ value: String(ways.indexOf(label)), label, disabled: !read })));

  /** Whether a pin plays the drums of the kit on its channel: heard here, not where only the computer is played. */
  const drums = (p: Pin) => (value('pins.to') !== 1 && playing(pins.channelOf(page, p))?.drums) || [];
  const drumWord = (key: number) => (GM_DRUMS.some((d) => d.key === key) ? drumLabel(key) : noteName(key));
  function plays(p: Pin): string {
    const what = pins.value(page, p.plays);
    if (!what) return 'nothing';
    if (what === 2) return `CC ${pins.value(page, p.number)}`;
    const kit = drums(p);
    return kit.length ? drumWord(kit[(pins.value(page, p.drum) - 1) % kit.length]!) : noteName(pins.value(page, p.number));
  }
  const knobOf = (p: Pin) => knobRoute(at.routes ?? [], p);
  const knobWord = (p: Pin, knob: number) => playing(pins.channelOf(page, p))?.knobs[knob]?.name ?? `knob ${knob + 1}`;
  const share = (i: InputNow) => `${i.falls ? '−' : '+'}${i.range} %`;

  const COLUMNS = [
    { id: 'pin', label: 'Pin', width: '4.5rem' },
    { id: 'now', label: 'Now' },
    { id: 'found', label: 'Read by', width: '8rem' },
    { id: 'plays', label: 'Plays', width: '6.5rem' },
    { id: 'channel', label: 'Channel', width: '5.5rem' },
    { id: 'moves', label: 'Pressing also moves', width: '10rem' },
  ];

  // learning: the pin asked for until the device says it is at it, then what the last one came to
  let asked = $state<string | null>(null);
  const learning = $derived(at.now?.learning);
  const atIt = $derived(learning?.input === null || learning?.input === undefined ? undefined : all.find((p) => p.input === learning.input));
  const over = $derived(!atIt && !learning?.every && asked !== null && learning?.result !== 'none' ? learning?.result : undefined);
  const RESULTS = {
    found: 'Found: let go of it.',
    disturbed: 'Something moved meanwhile, so they stay as they were. Once more, hands off?',
    'nothing-felt': 'No touch was felt, so it stays as it was.',
    stopped: 'Stopped: it stays as it was.',
  } as const;
  // (all of them at once: where they rest, the base each start begins from)
  const every = $derived(manifest ? learnEvery(manifest) : null);
  const ALL = 'all';
  function learnAll() {
    if (every !== null && pins.setNamed(page, 'pins.learn', every)) asked = ALL;
  }
  function learn(p: Pin) {
    if (pins.setNamed(page, 'pins.learn', p.input + 1)) asked = p.source;
  }

  // the channels, each its instrument
  const given = $derived(manifest ? programControlsOf(manifest) : new Map());
  const channels = $derived(pins.channels(page));
  const PARTS = 4;
  let more = $state('');
  const free = $derived([...given.keys()].filter((n: number) => !channels.includes(n)).sort((a: number, b: number) => a - b));
  const programs = $derived([
    ...(manifest?.engines.find((e) => e.bank === takesOf(page)?.bank)?.factory ?? []).map((name, i) => ({ program: i, name })),
    ...(slots.of(page).slots ?? []).map((s) => ({ program: s.slot, name: s.name })),
  ]);
  const channelWord = (n: number) => {
    const name = (playing(n) ?? (channels.includes(n) ? undefined : playing(1)))?.name;
    return `channel ${n}${name ? ` · ${name}` : ''}`;
  };
</script>

<section class="pins" aria-label="Pins">
  {#if !online}<p class="soft">Plug in {page.title} to see its pins and set them.</p>{/if}
  {#if online && at.problem}<p class="warn">Not read: {at.problem}.</p>{/if}

  <div class="bar">
    <span class="soft">Pins play</span>
    <Segmented
      label="Where the pins go"
      value={String(value('pins.to'))}
      onchange={(v) => pins.setNamed(page, 'pins.to', Number(v))}
      options={[
        { value: '0', label: 'Its own sound', disabled: !read },
        { value: '1', label: 'USB MIDI', disabled: !read },
        { value: '2', label: 'Both', disabled: !read },
      ]}
    />
    {#if value('pins.to')}<span class="soft">It is a controller here too: its notes and pressure arrive as a keyboard’s do.</span>{/if}
    {#if every !== null}<button
        class="end"
        type="button"
        disabled={!read || !!learning?.every || !!atIt}
        title="Where every pin rests, nothing touched: do it once, and again when something else is wired to them"
        onclick={learnAll}
      >
        Learn all, untouched
      </button>{/if}
  </div>
  {#if learning?.every}
    <div class="every" role="status">
      <strong>Hands off every pin, and off what is wired to them</strong>
      <Meter progress value={learning.clear} label="How far it is" />
      <button type="button" onclick={() => pins.setNamed(page, 'pins.learn', 0)}>Stop</button>
    </div>
  {:else if over && asked === ALL}<p role="status">
      {over === 'found' ? 'Kept: that is where they rest, untouched.' : over === 'stopped' ? 'Stopped: they stay as they were.' : RESULTS[over]}
    </p>{/if}

  <div class="two">
    <Table columns={COLUMNS} rows={all} key={(p: Pin) => p.source} label="Its pins" selected={pin?.source ?? null} onselect={(k) => (chosen = k)}>
      {#snippet cell(p: Pin, c)}
        {@const i = now(p)}
        {#if c.id === 'pin'}<span class="pin"><Dot tone={i?.held ? 'live' : 'off'} />{p.source.slice(4)}</span>
        {:else if c.id === 'now'}<div class="now" class:held={i?.held} title={i?.held ? 'How firmly it is pressed' : 'How near a hand is'}>
            <Meter thin value={i?.value ?? 0} label="{p.label} now" text={i?.held ? 'pressed' : i?.value ? 'near' : undefined} />
          </div>
        {:else if c.id === 'found'}
          {#if i?.known || pins.value(page, p.way) < 3}<Chip>{(p.way.options?.[i?.way ?? pins.value(page, p.way)] ?? '').toLowerCase()}</Chip>
          {:else}<span class="soft pin">not yet</span>{/if}
        {:else if c.id === 'plays'}{plays(p)}
        {:else if c.id === 'channel'}<span class="num">{pins.channelOf(page, p)}</span>
        {:else}
          {@const to = knobOf(p)}
          {#if to}{knobWord(p, to.knob)}{:else}<span class="soft">{pins.value(page, p.plays) === 1 ? 'its loudness' : ''}</span>{/if}
        {/if}
      {/snippet}
    </Table>

    {#if pin}
      {@const i = now(pin)}
      <aside class="set" aria-label={(atIt ?? pin).label}>
        {#if atIt && learning}
          <h2>Learning {atIt.label.toLowerCase()}</h2>
          <ol>
            <li class:doing={learning.phase === 'hands-off'} class:soft={learning.phase !== 'hands-off'}>Hands off it, and off what is wired to it</li>
            <li class:doing={learning.phase === 'touch'} class:soft={learning.phase !== 'touch'}>Touch it as firmly as you will play it, and hold</li>
          </ol>
          <Meter value={learning.clear} label="How clearly a touch is felt" text={learning.clear ? 'felt' : 'nothing felt yet'} />
          <p class="soft">It is read all three ways; the one that feels the touch most clearly is kept.</p>
          <div class="acts"><button type="button" onclick={() => pins.setNamed(page, 'pins.learn', 0)}>Stop</button></div>
        {:else}
          {@const what = pins.value(page, pin.plays)}
          {@const channel = pins.channelOf(page, pin)}
          {@const kit = drums(pin)}
          {@const to = knobOf(pin)}
          {@const knobs = playing(channel)?.knobs ?? []}
          <header>
            <h2>{pin.label}</h2>
            <button type="button" disabled={!read} title="For a pin that found itself wrongly: hands off, then a touch" onclick={() => learn(pin)}>Learn it</button>
          </header>
          {#if over && asked === pin.source}<p role="status">{RESULTS[over]}</p>{/if}
          <Field name="Plays" group>
            <div class="acts">
              <Segmented
                small
                label="What it plays"
                value={String(what)}
                onchange={(v) => pins.set(page, pin.plays, Number(v))}
                options={[
                  { value: '1', label: 'Note', disabled: !read },
                  { value: '2', label: 'Controller', disabled: !read },
                  { value: '0', label: 'Nothing', disabled: !read },
                ]}
              />
              {#if what === 1 && kit.length}
                <select
                  aria-label="Its drum"
                  disabled={!read}
                  value={((pins.value(page, pin.drum) - 1) % kit.length) + 1}
                  onchange={(e) => pins.set(page, pin.drum, Number(e.currentTarget.value))}
                >
                  {#each kit as key, k (k)}<option value={k + 1}>{drumWord(key)}</option>{/each}
                </select>
              {:else if what === 1}
                <select aria-label="Its note" disabled={!read} value={pins.value(page, pin.number)} onchange={(e) => pins.set(page, pin.number, Number(e.currentTarget.value))}>
                  {#each { length: 128 } as _, k (k)}<option value={k}>{noteName(k)}</option>{/each}
                </select>
              {:else if what === 2}
                <NumberField label="Its CC" min={0} max={127} disabled={!read} value={pins.value(page, pin.number)} onchange={(v) => pins.set(page, pin.number, v)} />
              {/if}
              <select aria-label="Its channel" disabled={!read} value={channel} onchange={(e) => void pins.setChannel(page, pin, Number(e.currentTarget.value))}>
                {#each { length: 16 } as _, k (k)}<option value={k + 1}>{channelWord(k + 1)}</option>{/each}
              </select>
            </div>
            {#if what === 2 && knobs[pins.value(page, pin.number) - KNOB_CC]}<p class="soft">
                That is {knobs[pins.value(page, pin.number) - KNOB_CC]!.name}, of {playing(channel)?.name}.
              </p>{/if}
          </Field>
          <Field name="Pressing also moves" group>
            <select
              aria-label="What pressure moves"
              disabled={!read}
              value={to ? String(to.knob) : ''}
              onchange={(e) => void pins.setKnob(page, pin, e.currentTarget.value === '' ? null : Number(e.currentTarget.value))}
            >
              <option value="">{what === 1 ? 'only its loudness' : 'nothing'}</option>
              {#each knobs as k, n (n)}<option value={String(n)}>{k.name}, of {playing(channel)?.name}</option>{/each}
              {#if to && !knobs[to.knob]}<option value={String(to.knob)}>knob {to.knob + 1}, which this instrument lacks</option>{/if}
            </select>
          </Field>
          <Field name="Read by" group>
            <Segmented small label="How it is read" value={String(pins.value(page, pin.way))} onchange={(v) => pins.set(page, pin.way, Number(v))} options={wayOptions} />
          </Field>
          {#if i?.known}<p class="soft">Found by itself: {(ways[i.way ?? 0] ?? '').toLowerCase()}, up to {share(i)} when pressed hard.</p>
          {:else if i}<p class="soft">It finds its range by itself, from the first touch on.</p>{/if}
        {/if}
      </aside>
    {/if}
  </div>

  <section class="parts" aria-label="Channels">
    <h2>Channels</h2>
    <div class="four">
      {#each channels as n (n)}
        {@const c = given.get(n)!}
        <label>
          <span class="name">Channel {n}{n === 10 ? ' · drums' : ''}</span>
          <select aria-label="What channel {n} plays" disabled={!read} value={pins.value(page, c)} onchange={(e) => pins.set(page, c, Number(e.currentTarget.value))}>
            {#if n !== 1}<option value={AS_CHANNEL_1}>as channel 1</option>{/if}
            {#each programs as p (p.program)}<option value={p.program}>{p.name}</option>{/each}
          </select>
        </label>
      {/each}
      {#if channels.length < PARTS}
        <label>
          <span class="name soft">One more, of its own</span>
          <span class="acts">
            <select aria-label="Another channel" disabled={!read} bind:value={more}>
              <option value="">channel…</option>
              {#each free as n (n)}<option value={String(n)}>channel {n}</option>{/each}
            </select>
            <select
              aria-label="What it plays"
              disabled={!read || !more}
              value=""
              onchange={(e) => {
                const c = given.get(Number(more));
                if (c && e.currentTarget.value !== '' && pins.set(page, c, Number(e.currentTarget.value))) more = '';
              }}
            >
              <option value="">instrument…</option>
              {#each programs as p (p.program)}<option value={String(p.program)}>{p.name}</option>{/each}
            </select>
          </span>
        </label>
      {/if}
    </div>
    <p class="soft">{PARTS} at most; every other channel plays channel 1’s. The keys they hold are shared.</p>
  </section>
</section>

<style>
  .pins {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    container-type: inline-size;
  }
  h2 {
    margin: 0;
    font-size: 1rem;
  }
  p,
  ol {
    margin: 0;
  }
  ol {
    display: grid;
    gap: 0.3rem;
    padding-left: 1.2rem;
  }
  .doing {
    font-weight: 600;
  }
  .soft {
    color: var(--soft);
    font-size: 0.85rem;
  }
  .warn {
    color: var(--warn);
  }
  .bar,
  .acts,
  .name {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.6rem;
    align-items: center;
  }
  .pin {
    display: inline-flex;
    gap: 0.5rem;
    align-items: center;
    white-space: nowrap;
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
  @container (max-width: 56rem) {
    .two {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .now {
    min-width: 3.5rem;
  }
  .now.held {
    --cell-ui-soft: var(--accent);
  }
  .every {
    display: grid;
    grid-template-columns: auto minmax(6rem, 1fr) auto;
    gap: 0.6rem 1rem;
    align-items: center;
  }
  .set {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    padding: 0.9rem 1rem;
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  .set header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  select {
    max-width: 100%;
  }
  .parts {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .four {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
    gap: 0.8rem 1rem;
  }
  .four label {
    display: grid;
    gap: 0.35rem;
    align-content: start;
  }
</style>
