<script lang="ts">
  import { notify } from './notify.svelte';
  // The MIDI log (decision 027): every message both ways, told in words and by the names the devices give their controls;
  // recorded as a trace; a control learned and named on its device's page; and a tap for a vendor's own tool.
  import ViewHead from './ViewHead.svelte';
  import { addressText, type Heard, type MessageKind } from '../core';
  import { devices } from './devices.svelte';
  import { dialogs } from './dialogs.svelte';
  import { keepRecording } from './keep-trace';
  import { controlNamed } from './names.svelte';
  import { midiLog, shown, type Entry, type LogFilter } from './midilog.svelte';
  import { session } from './session.svelte';
  import { tapScript, TAP_TOOLS } from './tap';
  import { PlayButton, Segmented } from '@yggi/cell-ui/ui';

  let filter = $state<LogFilter>({ dir: 'both', stream: false, port: '', kind: '', words: '' });
  const rows = $derived(midiLog.entries.filter((e) => shown(e, filter)));
  const ports = $derived([...new Set(midiLog.entries.map((e) => e.port))].sort());
  const kinds = $derived([...new Set(midiLog.entries.map((e) => e.d.kind))].sort() as MessageKind[]);

  let list = $state<HTMLDivElement>();
  let follow = $state(true);
  $effect(() => {
    void rows.length;
    if (follow && list) list.scrollTop = list.scrollHeight;
  });
  const scrolled = () => {
    if (list) follow = list.scrollHeight - list.scrollTop - list.clientHeight < 24;
  };

  const time = (ms: number) => `${(ms / 1000).toFixed(3)}`;
  const pageTitle = (name?: string) => (name ? (session.library?.pages.get(name)?.title ?? name) : '');

  /** A heard control named: its device by its port, then the name. */
  async function name(h: Heard) {
    const page = h.port ? midiLog.deviceOf(h.port) : undefined;
    if (!page) {
      await dialogs.ask({
        title: 'No device page for this port',
        body: `${h.port ?? 'This port'} is not a device in the library yet. Add it under Devices first: a name is kept on the device's page.`,
        confirm: 'OK',
        cancel: 'Close',
      });
      return;
    }
    const known = controlNamed(page, h);
    const given = await dialogs.text({
      title: `Name ${addressText(h)}`,
      body: `Kept on ${page.title}'s page (controls:), and shown in the log wherever it is heard. A name the driver gives is overridden here.`,
      label: 'Name',
      value: known ? known.name : '',
      placeholder: h.kind === 'note' ? 'Kick' : h.kind === 'bend' ? 'Pitch' : h.kind === 'pressure' ? 'Pressure' : 'Filter cutoff',
      confirm: 'Name it',
    });
    if (!given?.trim()) return;
    await midiLog.keep(page, {
      name: given.trim(),
      channel: h.channel,
      kind: h.kind,
      ...(h.number !== undefined ? { number: h.number } : {}),
      ...(known?.source === 'learned' && known.part ? { part: known.part } : {}),
      source: 'learned',
    });
  }

  let copied = $state(false);
  async function copyTap() {
    try {
      await navigator.clipboard.writeText(tapScript());
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      notify('The clipboard is closed to this page; select the script and copy it.', 'warn');
    }
  }

  /** What a named control's value means, where its namer says (a switch's `on`, a wave's `saw`): its message's last byte. */
  const meaning = (e: Entry) => {
    if (e.words !== undefined) return `= ${e.words}`;
    const values = e.control?.values;
    if (!values || e.control?.kind !== 'cc') return '';
    const last = parseInt(e.hex.trim().split(/\s+/).at(-1) ?? '', 16);
    return Number.isInteger(last) && values[last] ? `= ${values[last]}` : '';
  };

  /** Who named a control, in a word. */
  const SOURCE_WORDS: Readonly<Record<string, string>> = { driver: 'driver', learned: 'learned', template: 'template' };

  const labelOf = (e: Entry) => e.control?.name ?? (e.nrpn !== undefined ? `NRPN ${Math.floor(e.nrpn / 128)}:${e.nrpn % 128}` : '');
</script>

<ViewHead
  title="MIDI log"
  about="Every message over the wire, both ways: what the devices send, and what this app sends them. A control a driver documents, or you learned, shows by its name. It only listens."
>
  <span class="num">{midiLog.seen}</span> messages seen{#if midiLog.on}, listening{/if}
</ViewHead>

{#if !devices.midi}
  <div class="bar cell-ui-row">
    <button class="primary" onclick={() => devices.connect()}>Connect MIDI</button>
    {#if devices.error}<span class="warn small">{devices.error}</span>{/if}
  </div>
{:else}
  <div class="bar cell-ui-row">
    {#if midiLog.on}
      <button onclick={() => midiLog.stop()} disabled={!!midiLog.recording}>Stop listening</button>
      <button aria-pressed={midiLog.paused} onclick={() => (midiLog.paused = !midiLog.paused)}>{midiLog.paused ? 'Go on' : 'Pause'}</button>
    {:else}
      <button class="primary" onclick={() => midiLog.start()}>Listen</button>
    {/if}
    <button onclick={() => midiLog.clear()} disabled={!midiLog.entries.length}>Clear</button>
    <PlayButton
      kind="record"
      playing={!!midiLog.recording}
      label="Record a trace"
      stopLabel="Stop · {midiLog.recording?.count ?? 0}"
      disabled={!midiLog.recording && !session.library}
      onplay={() => midiLog.record()}
      onstop={() => void keepRecording()}
    />
    <button aria-pressed={midiLog.learning} onclick={() => midiLog.learn(!midiLog.learning)}>Learn controls</button>
  </div>

  {#if midiLog.learning}
    <section class="learn" aria-label="Learn">
      <div class="lhead">
        <p class="small">
          <strong>Learning.</strong> Turn a knob, press a pad, change a program on a device: each control shows once here, with the values it took. Name it to keep it.
        </p>
        <button class="ghost" onclick={() => midiLog.forgetHeard()} disabled={!midiLog.heard.length}>Forget heard</button>
      </div>
      {#if !midiLog.heard.length}
        <p class="soft small">Nothing heard yet.</p>
      {:else}
        <ul>
          {#each midiLog.heard as h (`${h.port}|${h.channel}:${h.kind}:${h.number}`)}
            {@const page = h.port ? midiLog.deviceOf(h.port) : undefined}
            {@const known = page ? controlNamed(page, h) : undefined}
            <li>
              {#if known}
                <!-- a control already known by name (its driver's, learned, or a template's): the name first, its address after -->
                <span class="known">
                  <b>{known.name}</b>{#if known.part}<span class="soft small"> · {known.part}</span>{/if}
                  <span class="tag small" class:learned={known.source === 'learned'}>{SOURCE_WORDS[known.source] ?? known.source}</span>
                </span>
              {/if}
              <span class="addr mono" class:soft={!!known}>{addressText(h)}</span>
              <span class="soft small">{page?.title ?? h.port ?? ''}</span>
              <span class="range small">
                <span class="num">{h.count}×</span>
                {#if h.kind !== 'program'}{h.low}–{h.high}, now {h.last}{#if known?.values?.[h.last]}
                    ({known.values[h.last]}){/if}{:else}program {h.last + 1}{/if}
              </span>
              <button onclick={() => name(h)} disabled={session.busy}>{known ? 'Rename…' : 'Name…'}</button>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/if}

  <div class="filters cell-ui-row">
    <Segmented
      label="Direction"
      bind:value={filter.dir}
      options={[
        { value: 'both', label: 'Both' },
        { value: 'rx', label: 'In' },
        { value: 'tx', label: 'Out' },
      ]}
    />
    <select bind:value={filter.port} aria-label="MIDI port">
      <option value="">Every MIDI port</option>
      {#each ports as p, i (i)}<option value={p}>{p}</option>{/each}
    </select>
    <select bind:value={filter.kind} aria-label="Kind">
      <option value="">Every kind</option>
      {#each kinds as k (k)}<option value={k}>{k}</option>{/each}
    </select>
    <label class="small"><input type="checkbox" bind:checked={filter.stream} /> Clock and active sensing</label>
    <input type="search" placeholder="Find" bind:value={filter.words} aria-label="Find in the log" />
  </div>

  <div class="log" bind:this={list} onscroll={scrolled} role="log" aria-label="Messages">
    {#if !rows.length}
      <p class="soft empty">{midiLog.on ? 'Nothing yet. Play a device, or send it something from its page.' : 'Listen to see what goes over the wire.'}</p>
    {:else}
      <table>
        <tbody>
          {#each rows as e (e.id)}
            <tr class={e.dir}>
              <td class="t num">{time(e.t)}</td>
              <td class="dir" title={e.dir === 'tx' ? 'Sent by this app' : 'Received'}>{e.dir === 'tx' ? '→' : '←'}</td>
              <td class="port">{e.device ? pageTitle(e.device) : e.port}</td>
              <td class="ch num">{e.d.channel ? `CH ${e.d.channel}` : ''}</td>
              <td class="what">{e.d.text}</td>
              <td class="name">
                {#if labelOf(e)}<span
                    class="tag"
                    class:learned={e.control?.source === 'learned'}
                    title={e.control ? `${e.control.source === 'learned' ? 'Learned' : e.control.source === 'template' ? 'What a template sends' : 'From the driver'}` : ''}
                  >
                    {labelOf(e)}
                  </span>{#if meaning(e)}<span class="soft">&nbsp;{meaning(e)}</span>{/if}{/if}
                {#if e.part}<span class="part">{e.part}</span>{/if}
              </td>
              <td class="hex mono" title={e.hex}>{e.hex}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>
  {#if !follow}<button class="ghost small jump" onclick={() => ((follow = true), list && (list.scrollTop = list.scrollHeight))}>↓ Latest</button>{/if}
{/if}

<details class="tapbox">
  <summary>Record a vendor's own tool</summary>
  <p class="small">
    A driver writes only what a vendor documents, or what a vendor's own tool was recorded doing (decision 004). The tap records the tool: paste it into the browser's console on
    the tool's page, do the thing once, then <code>midiTrace.save("what I did")</code>. Import the file it saves under Import, Traces.
  </p>
  <ul class="small">
    {#each TAP_TOOLS as t (t.tool)}<li><strong>{t.tool}</strong> · {t.device}: {t.unblocks}</li>{/each}
  </ul>
  <p class="small soft">It only listens: the tool's messages go out unchanged, and the tap sends nothing. <code>midiTrace.stop()</code> lets go; reloading the page does too.</p>
  <div class="bar cell-ui-row"><button onclick={copyTap}>{copied ? 'Copied' : 'Copy the tap'}</button></div>
  <pre class="script">{tapScript()}</pre>
</details>

<style>
  .bar {
    margin: 1rem 0 0.6rem;
  }
  .filters {
    margin: 0.4rem 0 0.6rem;
  }
  .filters input[type='search'] {
    flex: 0 1 14rem;
  }
  .filters label {
    display: inline-flex;
    gap: 0.3rem;
    align-items: center;
    color: var(--soft);
  }
  .learn {
    border: 1px solid var(--accent);
    background: var(--accent-soft);
    padding: 0.5rem 0.75rem;
    margin-bottom: 0.6rem;
  }
  .lhead {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    justify-content: space-between;
  }
  .lhead p {
    margin: 0.25rem 0;
  }
  .learn ul {
    list-style: none;
    margin: 0.4rem 0 0;
    padding: 0;
  }
  .learn li {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    flex-wrap: wrap;
    min-height: 36px;
    border-top: 1px solid var(--line);
  }
  .known {
    display: inline-flex;
    gap: 0.4rem;
    align-items: baseline;
  }
  .addr {
    font-weight: 600;
    min-width: 9rem;
  }
  .range {
    flex: 1;
    color: var(--soft);
  }
  .log {
    border: 1px solid var(--line);
    background: var(--panel);
    height: min(60vh, 36rem);
    overflow: auto;
    font-size: 0.8rem;
  }
  .empty {
    padding: 1rem;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  td {
    padding: 0.2rem 0.5rem;
    border-bottom: 1px solid var(--line);
    white-space: nowrap;
    vertical-align: middle;
  }
  tr.tx td.dir {
    color: var(--accent);
  }
  tr.rx td.dir {
    color: var(--k-static);
  }
  .t {
    color: var(--faint);
    text-align: right;
  }
  .port {
    max-width: 10rem;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--soft);
  }
  .ch {
    color: var(--soft);
  }
  .what {
    width: 100%;
  }
  .tag {
    border: 1px solid var(--line-strong);
    border-radius: 2px;
    padding: 0 0.35rem;
  }
  .tag.learned {
    border-color: var(--accent);
    color: var(--accent);
  }
  .part {
    color: var(--faint);
    margin-left: 0.35rem;
  }
  .hex {
    color: var(--faint);
    max-width: 14rem;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .jump {
    margin-top: 0.3rem;
  }
  .tapbox {
    margin-top: 1.5rem;
    border: 1px solid var(--line);
    padding: 0.5rem 0.75rem;
  }
  .tapbox summary {
    cursor: pointer;
    font-weight: 600;
  }
  .script {
    max-height: 14rem;
    overflow: auto;
    font-size: 0.72rem;
    background: var(--raise);
    padding: 0.5rem;
  }
  @media (max-width: 40rem) {
    .hex,
    .port {
      display: none;
    }
  }
</style>
