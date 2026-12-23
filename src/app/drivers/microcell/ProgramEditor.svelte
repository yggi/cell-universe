<script lang="ts">
  // A microcell engine's program edited live (cell-universe#301), as the Circuit Tracks' patch editor is: an engine
  // chosen, its preset controls a tab for each of their groups (`programPanel`), each change sent as NRPN on the engine's
  // channel of the configuration port. It starts from what the unit holds, read when it opens, or from a factory preset
  // read and set (asked once, with an Undo); what it is set to is kept as a preset page, and a kept one loaded back after
  // what it overwrites was read (decisions 004 and 145). Nothing is stored on the unit.
  import { PanelRuntime } from '@yggi/webmidi/panels';
  import { PanelView } from '@yggi/webmidi/ui/panels';
  import { untrack } from 'svelte';
  import { presetOfState, programControls, programPanel, type DevicePage } from '../../../core';
  import { drafts } from '../../drafts.svelte';
  import { devices } from '../../devices.svelte';
  import { notify } from '../../notify.svelte';
  import PickList from '../../PickList.svelte';
  import { pageChoice } from '../../pick.svelte';
  import { route } from '../../route.svelte';
  import { states, parametersOf } from '../../states.svelte';
  import { channelsSet } from '../channels';
  import { keepPreset, knownOn } from '../presets';
  import { loadPreset, manifestOf, presetsFor, readProgram, startFromFactory } from './program.svelte';

  let { page }: { page: DevicePage } = $props();
  const manifest = $derived(manifestOf(page));
  const engines = $derived(manifest?.engines ?? []);
  let chosen = $state<string | undefined>(undefined);
  const engine = $derived(engines.find((e) => e.id === chosen) ?? engines[0]);
  const channels = $derived(channelsSet(page));
  const panel = $derived(manifest && engine ? programPanel(manifest, engine.id, channels[engine.id] ?? 1) : undefined);
  const runtime = $derived(panel ? new PanelRuntime(panel) : undefined);
  const online = $derived(!!devices.foundFor(page));
  const kept = $derived(engine ? presetsFor(page, engine.id) : []);
  const count = $derived(manifest && engine ? programControls(manifest, engine.id).length : 0);
  const known = $derived.by(() => {
    void states.of(page);
    return engine ? knownOn(page, [engine.id]) : 0;
  });
  /** An engine's values as known now: what it was read holding, and every change sent since. */
  const valuesNow = (id: string) => presetOfState(states.of(page), parametersOf(page), [id]);
  /** What it held as it was last read, loaded or kept, by engine: what its edits are listed against. */
  let base = $state.raw<Readonly<Record<string, Record<string, number>>>>({});
  const settle = () => {
    if (engine) base = { ...base, [engine.id]: valuesNow(engine.id) };
  };
  // its edits since, listed with every page's open changes (decision 201): kept as a preset or reverted here alone, since
  // the list sends nothing to a device (the owner's choice, #466)
  $effect(() => {
    void states.of(page);
    const p = page;
    const e = engine;
    if (!e) return;
    const at = `${p.name}#${e.id} program`;
    const saved = base[e.id];
    const now = valuesNow(e.id);
    if (!saved || JSON.stringify(saved) === JSON.stringify(now)) return void drafts.say(at, undefined);
    drafts.say(at, {
      page: p.name,
      title: p.title,
      kind: `${e.label}’s program, on the unit`,
      saved,
      now,
      label: (c) => `${e.label}: ${parametersOf(p).find((x) => x.id === String(c.path[0]))?.name ?? String(c.path[0])}`,
    });
    return () => drafts.close(at);
  });
  let busy = $state('');
  let said = $state('');
  let title = $state('');
  let refused = $state(false);

  const send = (data: readonly number[]) => {
    refused = !devices.play(page, data) && online;
  };
  /** What the unit holds read, and the panel set to it. */
  async function read(): Promise<void> {
    if (busy || !online) return;
    busy = 'Reading…';
    const got = await readProgram(page);
    busy = '';
    if (typeof got === 'string') {
      said = got;
      return;
    }
    for (const m of got) runtime?.receive(m);
    settle();
    said = `read from the device at ${new Date().toLocaleTimeString()}`;
  }
  // read on opening and on an engine chosen, as its panel is new
  $effect(() => {
    void runtime;
    untrack(() => void read());
  });
  // what it plays heard (a knob turned on the unit, or the Remote) moves the panel too
  $effect(() => {
    const r = runtime;
    return r ? devices.listen(page, (data) => r.receive(data)) : undefined;
  });
  async function factory(slot: number): Promise<void> {
    if (!engine || busy) return;
    busy = 'Setting…';
    const out = await startFromFactory(page, engine.id, slot);
    busy = '';
    said = out;
    await read();
  }
  async function load(name: string): Promise<void> {
    const preset = kept.find((p) => p.name === name);
    if (!preset || busy) return;
    busy = 'Loading…';
    const out = await loadPreset(page, preset);
    busy = '';
    if (!out.startsWith('Loaded')) notify(out, 'warn');
    await read();
  }
  function keep(): void {
    if (!engine) return;
    void keepPreset(page, [engine.id], title || `${page.title} ${engine.label}`).then((at) => {
      if (!at) return;
      settle();
      title = '';
      route.go('processors', at);
    });
  }
  const parameters = $derived(parametersOf(page));
</script>

<section class="program" aria-label="Program editor">
  {#if !manifest || !engine || !panel || !runtime}
    <p class="soft">{page.title} has no engine with preset controls.</p>
  {:else}
    <header>
      <div class="engines" role="tablist" aria-label="Engines">
        {#each engines as e (e.id)}
          <button type="button" role="tab" aria-selected={e.id === engine.id} class:on={e.id === engine.id} onclick={() => (chosen = e.id)}>{e.label}</button>
        {/each}
      </div>
      <button type="button" disabled={!online || !!busy} onclick={() => void read()}>{busy || 'Read from the device'}</button>
      {#if said}<span class="soft small">{said}</span>{/if}
    </header>
    {#if !online}<p class="soft small">Plug in {page.title} to edit its program: what is shown is its defaults.</p>{/if}
    <div class="row">
      <label class="small">
        Start from
        <select
          aria-label="Start from a factory preset"
          disabled={!online || !!busy}
          value=""
          onchange={(e) => {
            const v = e.currentTarget.value;
            e.currentTarget.value = '';
            if (v !== '') void factory(Number(v));
          }}
        >
          <option value="" disabled>a factory preset…</option>
          {#each engine.factory as name, i (i)}<option value={String(i)}>{name}</option>{/each}
        </select>
      </label>
      {#if kept.length}
        <span class="as-label small">
          Load
          <PickList
            scope="kept-preset"
            label="Load a kept preset"
            disabled={!online || !!busy}
            value=""
            none="a kept preset…"
            choices={kept.map((p) => pageChoice(p))}
            onchoose={(v) => v && void load(v)}
          />
        </span>
      {/if}
      <form class="keep" onsubmit={(e) => (e.preventDefault(), keep())}>
        <input bind:value={title} placeholder="{page.title} {engine.label}" aria-label="The preset's name" />
        <button class="primary" disabled={!known || !parameters.length} title="{known} of its {count} controls known">Keep as preset</button>
      </form>
    </div>
    {#if refused}<p class="warn small">Not sent: a change here is past what Settings → Acting on devices allows without asking; the Remote asks.</p>{/if}
    {#key runtime}<PanelView {runtime} bar={false} onsend={send} />{/key}
  {/if}
</section>

<style>
  .program {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  header,
  .row,
  .engines,
  .keep {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.8rem;
    align-items: center;
  }
  .engines button.on {
    border-color: var(--accent);
    color: var(--accent);
  }
  .keep {
    margin-left: auto;
  }
  label,
  .as-label {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  p {
    margin: 0;
  }
  .small {
    font-size: 0.85rem;
  }
  .warn {
    color: var(--warn);
  }
</style>
