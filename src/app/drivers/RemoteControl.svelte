<script lang="ts">
  // A device's remote control (decision 020): its driver's panel (core's `RemoteControl`, data), played in webmidi's PanelView
  // and sent to the device's output as it is touched, notes, control changes and program changes (devices.play). A message
  // whose impact is past the person's free ones waits for a yes first, once a visit, and the person may stop being asked;
  // one past what they allow isn't sent (decisions 022 and 073). It follows the device
  // too: what the device's input sends moves the controls bound to it (a knob turned there turns here), the blocks below
  // included while they are closed, and nothing heard is sent back. Each part's MIDI channel is a setting here, the
  // vendor's default until changed, kept in this browser per device. A remote control that declares its face as the
  // device stands (`RemoteControl.face`, decision 047) is drawn so, each of its parts a runtime kept here; a driver may
  // give the face its screen line (`Screen`). The face is drawn whole in the room it has, scaled down to fit (decision
  // 134), and full screen on a tap: the whole screen its own, scaled to fit it, nothing scrolled, Escape or Close back.
  import { PanelRuntime } from '@yggi/webmidi/panels';
  import { PanelView } from '@yggi/webmidi/ui/panels';
  import { untrack, type Component } from 'svelte';
  import type { ScreenProps } from './face';
  import DeviceFace from './DeviceFace.svelte';
  import DeviceIcon from '../item/DeviceIcon.svelte';
  import KeepPreset from './KeepPreset.svelte';
  import Popover from '../../ui/Popover.svelte';
  import Fit from '../../ui/Fit.svelte';
  import Icon from '../Icon.svelte';
  import { channelsOf, driverOf, IMPACT_WORDS, mixerBlock, type DevicePage, type Impact, type RemoteControl } from '../../core';
  import { programs as programLoads } from '../programs.svelte';
  import { states } from '../states.svelte';
  import { verdictFor } from '../impacts.svelte';
  import { notify } from '../notify.svelte';
  import { devices } from '../devices.svelte';
  import { keepUnasked, unasked } from '../kept';
  import { channelsSet, keepChannels } from './channels';

  let { page, control, Screen }: { page: DevicePage; control: RemoteControl; Screen?: Component<ScreenProps> } = $props();

  let picked = $derived(channelsSet(page));
  /** Full screen (decision 134): the face alone in a modal dialog, the inline one not drawn meanwhile. */
  let full = $state<HTMLDialogElement>();
  let whole = $state(false);
  const fullScreen = () => {
    whole = true;
    full?.showModal();
  };
  const channels = $derived(channelsOf(control, picked));
  const laid = $derived(control.face?.(channels));
  const parts = $derived(laid?.parts);
  const panel = $derived(control.panel(channels));
  // and its mix as a block of its own, where its driver declares one (decision 142): a strip a track, its level and its pan
  const mixer = $derived.by(() => {
    const d = driverOf(page.driver);
    return d ? mixerBlock(d, channels) : undefined;
  });
  const more = $derived([...(control.more?.(channels) ?? []), ...(mixer ? [mixer] : [])]);
  // a folded block is drawn only once opened, and stays drawn after: closing it again leaves its notes to release as any
  let opened = $state<Record<string, boolean>>({});
  // the runtimes are kept here, so a block not yet drawn follows the device as the face does
  const face = $derived(new PanelRuntime(parts ? { id: '', name: '', children: [] } : panel));
  const faceParts = $derived(Object.fromEntries(Object.entries(parts ?? {}).map(([k, p]) => [k, new PanelRuntime(p)])));
  const blocks = $derived(Object.fromEntries(more.map((m) => [m.id, new PanelRuntime(m.panel)])));
  const runtimes = $derived([face, ...Object.values(faceParts), ...Object.values(blocks)]);
  /** The last program change heard or sent on each channel, until the next read: what was sent before is no longer what plays. */
  let programs = $state<Record<number, number>>({});
  // its programs, every driver's one way (decision 153): the one each loaded as its state knows it, another loaded with its warning
  const selects = $derived(programLoads.of(page));
  const known = $derived(states.of(page));
  // Asking first (decisions 022 and 073): each message's impact judged by the person's allowance; one past the free ones
  // waits for a yes, said yes to this visit, or never to be asked again (kept in this browser); one past the asked ones
  // isn't sent, and says so.
  let quiet = $state(unasked());
  let allowed = $state<Record<string, boolean>>({});
  /** What waits for an answer: the question, and the last message of each kind touched meanwhile (a knob's last value). */
  let pending = $state<{ ask: { id: string; impact: Impact; says: string }; messages: Record<string, readonly number[]> } | null>(null);
  const kindOf = (d: readonly number[]) => `${d[0]}:${d.length === 3 ? d[1] : ''}`;
  const out = (data: readonly number[], asked = false) => {
    if (devices.play(page, data, undefined, 'person', asked) && (data[0]! & 0xf0) === 0xc0) {
      const channel = (data[0]! & 0x0f) + 1;
      programs = { ...programs, [channel]: data[1]! };
    }
  };
  let refusedSaid = '';
  const send = (data: readonly number[]) => {
    const { impact, classes } = devices.impactOf(page, data);
    const verdict = verdictFor('person', impact);
    if (verdict === 'do') return out(data);
    if (verdict === 'never') {
      // said once for each kind of impact, not for each step of a knob
      if (refusedSaid !== impact) notify(`Not sent: ${IMPACT_WORDS[impact].label.toLowerCase()} is past what Settings → Acting on devices allows you here.`, 'warn');
      refusedSaid = impact;
      return;
    }
    const said = classes.filter((c) => c.impact === impact);
    const id = said.map((c) => c.id).join(' ') || `impact:${impact}`;
    if (allowed[id] || quiet.includes(id)) return out(data, true);
    if (pending && pending.ask.id !== id) return;
    const says = said.map((c) => c.says).join(' ') || `This ${IMPACT_WORDS[impact].says}.`;
    pending = { ask: { id, impact, says }, messages: { ...(pending?.messages ?? {}), [kindOf(data)]: [...data] } };
  };
  function answer(yes: boolean, always = false): void {
    if (!pending) return;
    const { ask, messages } = pending;
    pending = null;
    if (!yes) return;
    allowed = { ...allowed, [ask.id]: true };
    if (always) {
      quiet = [...new Set([...quiet, ask.id])];
      keepUnasked(quiet);
    }
    Object.values(messages).forEach((m) => out(m, true));
  }
  function askAgain(): void {
    quiet = [];
    allowed = {};
    keepUnasked([]);
  }
  const quietHere = $derived(quiet.length);
  $effect(() => {
    const all = runtimes;
    const stop = devices.listen(page, (data) => {
      for (const r of all) r.receive(data);
      if ((data[0] ?? 0) >> 4 === 0xc && data.length > 1) {
        const channel = (data[0]! & 0x0f) + 1;
        programs = { ...programs, [channel]: data[1]! };
      }
    });
    return () => {
      stop();
      for (const r of all) r.silence().forEach(send);
    };
  });
  /** Reading what the device holds (decision 021): when the remote control opens, after the device changes program, or asked. */
  let recalling = $state(false);
  let recalled = $state('');
  async function recall(): Promise<void> {
    if (!control.recall || recalling) return;
    recalling = true;
    const got = await devices.recall(page, control, channels);
    recalling = false;
    if (typeof got === 'string') {
      recalled = got;
      return;
    }
    for (const r of runtimes) for (const m of got.messages) r.receive(m);
    // known as read, so a preset kept now keeps what the device holds (decision 145)
    states.read(page, got.messages);
    programs = {};
    recalled = got.problems.length ? got.problems.join('; ') : `read from the device at ${new Date().toLocaleTimeString()}`;
  }
  $effect(() => {
    void face;
    untrack(() => void recall());
  });
  // a program change heard: the device loaded a patch, read once it has settled
  let settle: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    if (!control.recall || !Object.keys(programs).length) return;
    clearTimeout(settle);
    settle = setTimeout(() => untrack(() => void recall()), 300);
    return () => clearTimeout(settle);
  });
  const heard = (channel: number) =>
    programs[channel] === undefined ? '' : `program ${programs[channel]! + 1} was loaded on channel ${channel}: these show what was last sent or heard until the device is read`;

  function set(part: string, channel: number): void {
    picked = { ...channels, [part]: channel };
    keepChannels(page, picked);
  }
  const range = (lo: number, hi: number) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
</script>

{#snippet ask(waiting: NonNullable<typeof pending>)}
  <div class="ask" role="alertdialog" aria-labelledby="ask-says" aria-live="assertive">
    <p id="ask-says"><strong>{IMPACT_WORDS[waiting.ask.impact].label}.</strong> {waiting.ask.says}</p>
    <div class="answers">
      <button type="button" class="primary" onclick={() => answer(true)}>Send</button>
      <button type="button" onclick={() => answer(true, true)}>Send, and don’t ask again</button>
      <button type="button" onclick={() => answer(false)}>Don’t send</button>
    </div>
  </div>
{/snippet}

<section class="remote" aria-label="Remote">
  <header>
    <h4 class="label">Remote</h4>
    {#if control.recall}
      <div class="recall">
        <button type="button" disabled={recalling} onclick={() => void recall()}>{recalling ? 'Reading…' : 'Read from the device'}</button>
        {#if recalled}<span class="note">{recalled}</span>{/if}
      </div>
    {/if}
    <Popover label="Channels and programs" width="18rem" title="Each part's MIDI channel, and the program it loads">
      {#snippet button()}<Icon name="settings" size="0.9em" /> Channels{/snippet}
      <div class="settings">
        <div class="channels">
          {#each control.parts as part (part.id)}
            <label title="Its default, {part.channel}: {part.seen}">
              <span class="label">{part.label} ch</span>
              <select class="num" value={channels[part.id]} onchange={(e) => set(part.id, Number(e.currentTarget.value))}>
                {#each range(...part.channels) as c (c)}<option value={c}>{c}</option>{/each}
              </select>
            </label>
          {/each}
        </div>
        {#if selects.length}
          <div class="programs">
            {#each selects as p (p.id)}
              <label title="{p.says} {p.seen}">
                <span class="label">{p.label}</span>
                <select
                  class="num"
                  value={known.values[p.id] === undefined ? '' : String(known.values[p.id]!.value)}
                  onchange={(e) => e.currentTarget.value !== '' && void programLoads.load(page, p, Number(e.currentTarget.value))}
                >
                  <option value="" disabled>—</option>
                  {#each p.values as v (v.value)}<option value={String(v.value)}>{v.label}</option>{/each}
                </select>
              </label>
            {/each}
          </div>
        {/if}
      </div>
    </Popover>
    <KeepPreset {page} />
    {#if laid}<button type="button" class="ghost" title="The face full screen" onclick={fullScreen}><Icon name="expand" size="0.9em" /> Full screen</button>{/if}
  </header>
  {#if pending && !whole}{@render ask(pending)}{/if}
  {#if quietHere}
    <p class="quiet">
      {quietHere === 1 ? 'One question' : `${quietHere} questions`} before a change the device keeps or loses won’t be asked here.
      <button type="button" onclick={askAgain}>Ask again</button>
    </p>
  {/if}
  {#if laid}
    {#if !whole}<Fit min={0.55}><DeviceFace {page} face={laid} {channels} runtimes={faceParts} onsend={send} {Screen} /></Fit>{/if}
    <dialog class="whole" bind:this={full} aria-label="{page.title}, full screen" onclose={() => (whole = false)}>
      {#if whole}
        <header>
          <span class="label">{page.title}</span>
          <button type="button" class="ghost" onclick={() => full?.close()}><Icon name="close" size="0.9em" /> Close</button>
        </header>
        {#if pending}{@render ask(pending)}{/if}
        <Fit min={0.1} max={2.5} middle><DeviceFace {page} face={laid} {channels} runtimes={faceParts} onsend={send} {Screen} /></Fit>
      {/if}
    </dialog>
  {:else}
    <!-- no face of its own (the generic driver's): its look above its panel, lit as it plays (cell-universe#113) -->
    <div class="look"><DeviceIcon driver={driverOf(page.driver)} {page} found={devices.foundFor(page)} online={!!devices.foundFor(page)} height={72} /></div>
    <PanelView runtime={face} bar={false} onsend={send} />
  {/if}
  {#each more as m (m.id)}
    <details class="more" ontoggle={(e) => e.currentTarget.open && (opened = { ...opened, [m.id]: true })}>
      <summary>
        <span class="label">{m.label}</span><span class="note">{m.note}</span>{#if heard(Number(m.panel.channel ?? 0))}<span class="heard">
            {heard(Number(m.panel.channel ?? 0))}
          </span>{/if}
      </summary>
      {#if opened[m.id] && blocks[m.id]}<PanelView runtime={blocks[m.id]} bar={false} onsend={send} />{/if}
    </details>
  {/each}
</section>

<style>
  .look {
    display: flex;
    justify-content: center;
    padding: 0.3rem 0 0.6rem;
  }
  .remote {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    flex: 1;
    min-height: 0;
    /* webmidi's panels drawn in the app's tokens, so they follow its theme switch rather than the system's */
    --wm-text: var(--text);
    --wm-muted: var(--soft);
    --wm-faint: var(--faint);
    --wm-off: var(--line-strong);
    --wm-line: var(--line-strong);
    --wm-panel: var(--bg);
    --wm-panel-2: var(--raise);
    --wm-accent: var(--accent);
    --wm-live: var(--accent);
    --wm-warn: var(--warn);
    --wm-surface: var(--bg);
    --wm-font: var(--sans);
    --wm-font-label: var(--sans);
    --wm-font-num: var(--mono);
    /* the app's 4 px corners (--radius) on webmidi's widgets: 0.4 of theirs (webmidi's decision 015) */
    --wm-radius: 0.4;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem 1rem;
    align-items: center;
    justify-content: space-between;
  }
  h4 {
    margin: 0;
  }
  .recall {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.7rem;
    align-items: center;
  }
  .recall .note {
    color: var(--soft);
  }
  .ask {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.7rem 0.8rem;
    border: 1px solid var(--warn);
    border-radius: var(--radius);
    background: color-mix(in oklab, var(--warn) 12%, var(--bg));
  }
  .ask p {
    margin: 0;
  }
  .answers,
  .programs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.9rem;
    align-items: center;
  }
  .programs label {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  .quiet {
    margin: 0;
    color: var(--soft);
  }
  .settings {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .channels {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.9rem;
  }
  .channels label {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  select {
    min-width: 4rem;
  }
  .more {
    border-top: 1px solid var(--line);
  }
  /* the face full screen (decision 134): the whole viewport, nothing in it scrolls, the face scaled to what is left */
  .whole {
    width: 100vw;
    height: 100dvh;
    max-width: none;
    max-height: none;
    margin: 0;
    padding: 0.6rem 0.8rem 0.8rem;
    border: 0;
    background: var(--bg);
    color: var(--text);
    overflow: hidden;
    overscroll-behavior: contain;
  }
  .whole[open] {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .whole::backdrop {
    background: var(--bg);
  }
  .more summary {
    display: flex;
    flex-wrap: wrap;
    gap: 0.2rem 0.8rem;
    align-items: baseline;
    min-height: 44px;
    padding: 0.6rem 0;
    cursor: pointer;
  }
  .more summary .heard {
    flex-basis: 100%;
    color: var(--warn);
  }
  .more summary .note {
    color: var(--soft);
    font-size: 0.85rem;
  }
  .more[open] summary {
    margin-bottom: 0.4rem;
  }
  /* 44 px touch targets (decision 016): a control a unit wide (a switch 0.8 of it), a white key its own width */
  @media (pointer: coarse) {
    .remote {
      --wm-panel-unit: 56px;
      --wm-key-width: 44px;
    }
  }
</style>
