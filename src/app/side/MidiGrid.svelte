<script lang="ts">
  // The MIDI tab's overview (decision 096): a row for each device on MIDI, drawn as its icon, and a column each for its
  // clock, its run, the channels it is heard and spoken on, its notes and its last control change, each in (what
  // it sends) and out (what this app sends it), lit as it passes and fading as it ages. It only listens.
  import { hostLeads, endTitle, noteName, positionText, type DevicePage, type Found, type WayTally } from '../../core';
  import { clocks } from '../clock.svelte';
  import { patchbay } from '../patch.svelte';
  import { pitchHex } from '@yggi/cell-ui/dsp';
  import { devices } from '../devices.svelte';
  import DeviceIcon from '../item/DeviceIcon.svelte';
  import { deviceAtAGlance } from '../item/device';
  import { channelOf, controlNamed, messageNamed } from '../names.svelte';
  import { hrefOf } from '../route.svelte';
  import { session } from '../session.svelte';
  import { traffic } from '../traffic.svelte';
  import { Meter } from '@yggi/cell-ui/ui';

  /** Lit this long after it passed; warm until `WARM_MS`, then cold. */
  const HOT_MS = 300;
  const WARM_MS = 5000;

  $effect(() => traffic.watch());

  let adding = $state('');
  async function add(f: Found) {
    adding = f.name;
    try {
      const audio = devices.companion(f);
      await devices.add({ midi: f, ...(audio ? { audio } : {}) });
    } finally {
      adding = '';
    }
  }

  const heat = (at: number | undefined): 'never' | 'hot' | 'warm' | 'cold' => {
    if (at === undefined) return 'never';
    const age = traffic.now - at;
    return age < HOT_MS ? 'hot' : age < WARM_MS ? 'warm' : 'cold';
  };
  const ago = (at: number | undefined): string => {
    if (at === undefined) return 'never';
    const s = Math.max(0, (traffic.now - at) / 1000);
    return s < 1 ? 'just now' : s < 60 ? `${Math.round(s)} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`;
  };
  /** The last control change as the device names it: its name, and its value where that has one. */
  const ccName = (page: DevicePage | undefined, cc: NonNullable<WayTally['cc']>): string | undefined => {
    if (!page) return undefined;
    const said = messageNamed(page, [0xb0 | (cc.channel - 1), cc.number, cc.value]);
    const name = said?.parameter.when ? said.name : (controlNamed(page, { channel: cc.channel, kind: 'cc', number: cc.number })?.name ?? said?.name);
    return name && `${name}${said?.words === undefined ? '' : ` = ${said.words}`}`;
  };
  /** A channel of a device, by its part where one is on it. */
  const chOf = (page: DevicePage | undefined, n: number) => (page ? channelOf(page.name, n) : `ch ${n}`);
  const titleOf = (name: string) => endTitle(name, (n) => session.library?.pages.get(n)?.title, true);
  interface Part {
    readonly words: string;
    readonly tone: 'normal' | 'quiet' | 'look' | 'warn';
    readonly title: string;
  }
  /**
   * A device's part in the clock and the patch the app runs on (decision 095), checked against what passes: a leader not
   * heard wants a look; a follower the run sends no clock to while it runs warns, as the setup graph's "no clock reaches it".
   */
  function partsOf(page: DevicePage | undefined, t: { rx: WayTally; tx: WayTally }): Part[] {
    if (!page) return [];
    const out: Part[] = [];
    const c = clocks.chosen;
    const sounding = (at: number | undefined) => heat(at) === 'hot' || heat(at) === 'warm';
    if (c?.leader === page.name)
      out.push(
        sounding(t.rx.clockAt)
          ? { words: 'leads', tone: 'normal', title: 'It leads the app’s clock, and its clock is heard' }
          : { words: 'leads', tone: 'look', title: 'It leads the app’s clock, and no clock is heard from it: let it send one' },
      );
    else if (hostLeads(c) && c.followers.includes(page.name)) {
      const runs = clocks.runs();
      out.push(
        !runs
          ? { words: 'follows', tone: 'quiet', title: 'It follows this computer’s clock, which is stopped' }
          : sounding(t.tx.clockAt)
            ? { words: 'follows', tone: 'normal', title: 'It follows this computer’s clock, which runs' }
            : { words: 'waits', tone: 'warn', title: 'This computer’s clock runs and none reaches it' },
      );
    }
    const from = patchbay.chosen.filter((r) => r.from === page.name);
    const to = patchbay.chosen.filter((r) => r.to === page.name);
    if (from.length || to.length) {
      out.push({
        words: `patch ${from.length ? '→' : ''}${to.length ? '←' : ''}`,
        tone: 'normal',
        title: [
          ...from.map((r) => `Its playing passed on to ${titleOf(r.to)}, ${channelOf(r.to, r.channel)}`),
          ...to.map((r) => `Passed ${titleOf(r.from)}’s playing, ${channelOf(r.to, r.channel)}`),
        ].join('\n'),
      });
    }
    return out;
  }
  const rows = $derived(devices.found.map((f) => ({ f, page: devices.pageFor(f) })));
</script>

{#if rows.length}
  <div class="grid" role="table" aria-label="What passes on each device's MIDI, in and out">
    <div class="head" role="row">
      <span role="columnheader" class="dir"><span class="sr">Way</span></span>
      <span role="columnheader" title="Its clock's tempo, pulsing on the beat">Clock</span>
      <span role="columnheader" title="Its run: Start, Continue or Stop, and where it is">Run</span>
      <span role="columnheader" title="The 16 channels, lit as they pass">Ch</span>
      <span role="columnheader" title="The last note, and how many are held">Note</span>
      <span role="columnheader" title="The last control change">CC</span>
    </div>
    {#each rows as { f, page } ((f.output ?? f.input)!.id)}
      {@const d = deviceAtAGlance(page, { midi: f })}
      {@const t = traffic.of(f)}
      <div class="device" role="rowgroup">
        <div class="who" role="row">
          <span role="rowheader" class="name">
            <DeviceIcon driver={d.driver} {page} found={f} online reading={d.reading} height={22} />
            <span class="titles">
              {#if page}<a class="t" href={hrefOf('devices', page.name)}>{d.title}</a>{:else}<span class="t">{d.title}</span>{/if}
              <span class="port num" title={d.ports.map((p) => `${p.role}: ${p.label} (${p.ways})`).join('\n')}>{d.where}</span>
            </span>
            {#each partsOf(page, t) as part (part.words)}<span class="part {part.tone}" title={part.title}>{part.words}</span>{/each}
            {#if !page}<button class="ghost add" disabled={adding === f.name || !session.library} onclick={() => void add(f)}>Add</button>{/if}
          </span>
        </div>
        {#each [{ dir: 'rx', w: t.rx, can: !!f.input }, { dir: 'tx', w: t.tx, can: !!f.output }] as const as { dir, w, can } (dir)}
          {@const any = heat(w.at)}
          <div class="way {dir}" class:none={!can} role="row">
            <span
              role="cell"
              class="dir {any}"
              title={dir === 'rx' ? `In: what it sends. ${w.count} messages, the last ${ago(w.at)}` : `Out: what this app sends it. ${w.count} messages, the last ${ago(w.at)}`}
            >
              <i></i>{dir === 'rx' ? 'in' : 'out'}
            </span>
            {#if !can}
              <span role="cell" class="nil wide">{dir === 'rx' ? 'no input' : 'no output'}</span>
            {:else}
              {@const ck = w.clock}
              {@const clockHeat = heat(w.clockAt)}
              <span role="cell" class="clock {clockHeat}" title={w.clockAt !== undefined ? `Clock, the last tick ${ago(w.clockAt)}` : 'No clock'}>
                {#if ck?.bpm !== undefined}
                  <i class="beat" class:run={clockHeat === 'hot'} style:--beat="{60 / ck.bpm}s"></i><span class="num">{ck.bpm.toFixed(1)}</span>
                {:else if clockHeat === 'hot'}<i class="beat"></i><span class="soft">…</span>
                {:else}<span class="nil">–</span>{/if}
              </span>
              {@const running = ck ? ck.running : w.run?.what !== undefined && w.run.what !== 'stop'}
              <span
                role="cell"
                class="go {heat(w.run?.at)}"
                title={w.run ? `${w.run.what === 'stop' ? 'Stop' : w.run.what === 'start' ? 'Start' : 'Continue'} ${ago(w.run.at)}` : 'No Start or Stop'}
              >
                {#if w.run || ck?.position !== undefined}
                  <span class="sym" class:running>{running ? '▶' : '■'}</span>
                  {#if ck?.position !== undefined}<span class="num">{positionText(ck.position)}</span>{/if}
                {:else}<span class="nil">–</span>{/if}
              </span>
              <span
                role="cell"
                class="channels"
                title={w.channels.flatMap((c, i) => (c === undefined ? [] : [`${chOf(page, i + 1)}: ${ago(c)}`])).join('\n') || 'No channel message'}
              >
                {#each w.channels as c, i (i)}<b class={heat(c)}></b>{/each}
              </span>
              <span
                role="cell"
                class="note {heat(w.note?.at)}"
                title={w.note
                  ? `${noteName(w.note.number)} (${w.note.number}) at ${w.note.velocity} on ${chOf(page, w.note.channel)}, ${ago(w.note.at)}; ${w.held} held`
                  : 'No note'}
              >
                {#if w.note}
                  <i style:background={pitchHex(60 + (w.note.number % 12))}></i><span class="num">{noteName(w.note.number)}</span>{#if w.held}<span class="held num">
                      ×{w.held}
                    </span>{/if}
                {:else}<span class="nil">–</span>{/if}
              </span>
              {@const named = w.cc && ccName(page, w.cc)}
              <span
                role="cell"
                class="cc {heat(w.cc?.at)}"
                title={w.cc ? `${named ? `${named}: ` : ''}CC ${w.cc.number} = ${w.cc.value} on ${chOf(page, w.cc.channel)}, ${ago(w.cc.at)}` : 'No control change'}
              >
                {#if w.cc}
                  <span class="num ccn">{w.cc.number}</span><span class="bar"><Meter thin value={w.cc.value / 127} label="CC {w.cc.number}'s value" /></span>
                {:else}<span class="nil">–</span>{/if}
              </span>
            {/if}
          </div>
        {/each}
      </div>
    {/each}
  </div>
{:else}
  <p class="soft small">{devices.midi ? 'No device on MIDI. Plug one in; it shows here as it comes.' : 'Connect MIDI to see the devices on it.'}</p>
{/if}

<style>
  .grid {
    --cols: 2rem minmax(2.6rem, 1fr) minmax(3rem, 1.15fr) 2.5rem minmax(2.6rem, 1fr) minmax(2.3rem, 0.9fr);
    display: flex;
    flex-direction: column;
    font-size: 0.72rem;
    margin: 0 0 0.5rem;
  }
  .head,
  .way {
    display: grid;
    grid-template-columns: var(--cols);
    column-gap: 0.35rem;
    align-items: center;
  }
  .head {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: 0 0 0.2rem;
    background: var(--panel);
    border-bottom: 1px solid var(--line);
    font: 700 0.6rem var(--sans);
    letter-spacing: 0.09em;
    text-transform: uppercase;
    color: var(--faint);
  }
  .head span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .device {
    padding: 0.35rem 0 0.3rem;
    border-bottom: 1px solid var(--line);
  }
  .device:last-child {
    border-bottom: 0;
  }
  .name {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
    margin-bottom: 0.2rem;
  }
  .titles {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
    line-height: 1.2;
  }
  .t {
    font: 600 0.8rem var(--sans);
    color: var(--text);
    text-decoration: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  a.t:hover {
    text-decoration: underline;
  }
  .port {
    font: 0.66rem var(--mono);
    color: var(--faint);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .part {
    flex: none;
    padding: 0 0.4rem;
    border: 1px solid var(--line-strong);
    border-radius: 999px;
    font: 600 0.62rem/1.5 var(--sans);
    letter-spacing: 0.04em;
    color: var(--soft);
    white-space: nowrap;
  }
  .part.quiet {
    border-color: var(--line);
    color: var(--faint);
  }
  .part.look {
    border-color: var(--look);
    color: var(--look);
  }
  .part.warn {
    border-color: var(--warn);
    color: var(--warn);
  }
  .add {
    flex: none;
    min-height: 22px;
    font-size: 0.75rem;
  }
  .way {
    min-height: 1.3rem;
    font-family: var(--mono);
  }
  .way > span {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    transition: color 400ms var(--ease);
  }
  .way.none {
    opacity: 0.55;
  }
  .wide {
    grid-column: 2 / -1;
    font-family: var(--sans);
  }
  .dir {
    font: 700 0.6rem var(--sans);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--faint);
  }
  .dir i,
  .note i,
  .beat {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }
  .dir i {
    background: var(--line-strong);
    transition: background 300ms var(--ease);
  }
  .dir.warm {
    color: var(--soft);
  }
  .dir.hot i {
    background: var(--accent);
    box-shadow: 0 0 6px var(--accent);
    transition: none;
  }
  .rx .dir.hot i {
    background: var(--text);
    box-shadow: 0 0 6px var(--text);
  }
  .dir.hot {
    color: var(--text);
  }
  /* a value's heat: bright as it passes, plain a while, soft once old */
  .hot {
    color: var(--text);
  }
  .warm {
    color: var(--soft);
  }
  .cold {
    color: var(--faint);
  }
  .nil {
    color: var(--line-strong);
  }
  .soft {
    color: var(--soft);
  }
  .beat {
    background: currentColor;
    opacity: 0.35;
  }
  .beat.run {
    background: var(--accent);
    animation: beat var(--beat, 0.5s) steps(1, end) infinite;
  }
  @keyframes beat {
    0% {
      opacity: 1;
      box-shadow: 0 0 6px var(--accent);
    }
    18% {
      opacity: 0.25;
      box-shadow: none;
    }
  }
  .sym {
    font-size: 0.62rem;
    color: var(--faint);
  }
  .sym.running {
    color: var(--accent);
  }
  .way > .channels {
    display: grid;
    grid-template-columns: repeat(8, 4px);
    grid-template-rows: repeat(2, 4px);
    gap: 1px;
  }
  .channels b {
    height: 4px;
    border-radius: 1px;
    background: var(--line-strong);
    transition: background 600ms var(--ease);
  }
  .channels b.cold {
    background: color-mix(in srgb, var(--soft) 35%, transparent);
  }
  .channels b.warm {
    background: var(--soft);
  }
  .channels b.hot {
    background: var(--accent);
    transition: none;
  }
  .note i {
    border-radius: 2px;
  }
  .note.cold i {
    opacity: 0.4;
  }
  .held {
    color: var(--accent);
    font-size: 0.64rem;
  }
  .ccn {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bar {
    flex: 1 0 0.9rem;
    max-width: 2rem;
  }
  .cc.hot .bar :global(.fill) {
    background: var(--accent);
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .small {
    font-size: 0.8rem;
  }
  @media (prefers-reduced-motion: reduce) {
    .beat.run {
      animation: none;
      opacity: 1;
    }
  }
</style>
