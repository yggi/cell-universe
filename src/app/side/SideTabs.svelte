<script lang="ts">
  // The right pane's tabs (decision 076), each one of the bar's icons: the context, the audio (lit while something plays,
  // a red light and its clock while it records in the background, decision 088), the MIDI (its light solid while its
  // devices answer, grey with none, red while the log records, how many in its title) and the system, grey while all is
  // well and coloured only when it isn't (decision 089, amending 085): red with a problem or an error not yet read, amber
  // with a warning to look at. The tab showing stands on the hairline. In the bar they are icons over the pane; in a
  // drawer, with their names.
  import { background, clock } from '../background.svelte';
  import { devices } from '../devices.svelte';
  import Count from '../../ui/Count.svelte';
  import Hairline from '../../ui/Hairline.svelte';
  import Icon from '../Icon.svelte';
  import type { IconName } from '../icons';
  import { midiLog } from '../midilog.svelte';
  import { notices } from '../notify.svelte';
  import { playback } from '../playback.svelte';
  import { session } from '../session.svelte';
  import { lamps } from '../contrib';
  import { seenLamps } from '../lamps.svelte';
  import { sidebar, TAB_NAMES, TABS, type Tab } from '../sidebar.svelte';

  let { named = false }: { named?: boolean } = $props();
  const ICONS: Record<Tab, IconName> = { context: 'info', audio: 'speaker', midi: 'midi', system: 'settings' };
  const online = $derived(devices.found.length);
  // how things stand, as the lamps say it (decision 089): red where one warns, amber where one asks to be looked at
  const asking = $derived(lamps().filter((l) => l.state === 'warn' || (l.state === 'look' && !seenLamps.seen(l))));
  const problems = $derived(session.shownProblems.length + (devices.error ? 1 : 0));
  const health = $derived(asking.some((l) => l.state === 'warn') ? 'bad' : asking.length ? 'warned' : 'well');
  const HEALTH = { bad: 'problems', warned: 'something to look at', well: 'all well' } as const;
  const said = (t: Tab): string => {
    if (t === 'midi') return devices.midi ? `MIDI, ${online} online${midiLog.recording ? ', recording' : ''}` : 'MIDI, not connected';
    if (t === 'system')
      return `System, ${health === 'bad' && problems ? `${problems} problem${problems === 1 ? '' : 's'}` : HEALTH[health]}${notices.unread ? `, ${notices.unread} new` : ''}`;
    if (t === 'audio' && background.running) return `Audio, recording ${clock(background.seconds)}`;
    if (t === 'audio' && playback.now) return `Audio, playing ${playback.now.title}`;
    return TAB_NAMES[t];
  };
</script>

<div class="tabs" class:named role="group" aria-label="Side pane">
  {#each TABS as t (t)}
    <button
      type="button"
      class="ghost tab"
      class:live={t === 'audio' && !!playback.now}
      class:bad={t === 'system' && health === 'bad'}
      class:warned={t === 'system' && health === 'warned'}
      aria-label={said(t)}
      aria-pressed={sidebar.showing(t)}
      aria-controls="side-pane"
      title={said(t)}
      onclick={() => sidebar.toggle(t)}
    >
      <Icon name={ICONS[t]} />
      {#if sidebar.showing(t)}<Hairline />{/if}
      {#if named}<span class="name">{TAB_NAMES[t]}</span>{/if}
      {#if t === 'audio' && background.running}
        <span class="led rec"></span>
      {:else if t === 'midi'}
        <span class="led" class:on={online > 0} class:idle={!!devices.midi && !online} class:rec={!!midiLog.recording}></span>
      {:else if t === 'system'}
        <span class="led {health}" class:busy={session.busy}></span>
        {#if problems && !named}<span class="badge"><Count n={problems} max={9} /></span>{/if}
      {/if}
    </button>
  {/each}
</div>

<style>
  .tabs {
    display: flex;
    align-items: stretch;
    align-self: stretch;
    flex: none;
  }
  .tab {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    min-width: 40px;
    padding: 0 0.55rem;
    font-size: 1rem;
    border-radius: 0;
  }
  /* the tab showing joins the pane below it, on the hairline */
  .tab[aria-pressed='true'] {
    border-color: transparent;
    color: var(--text);
    background: var(--bg);
  }
  .live {
    color: var(--text);
  }
  .named {
    border-bottom: 1px solid var(--line-strong);
    width: 100%;
  }
  .named .tab {
    flex: 1;
    min-height: var(--bar);
    font-size: 0.85rem;
  }
  .led {
    position: absolute;
    top: 7px;
    right: 6px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--faint);
  }
  .named .led {
    position: static;
  }
  .led.idle {
    background: var(--soft);
  }
  .led.on {
    background: var(--text);
  }
  .led.rec,
  .led.bad {
    background: var(--warn);
  }
  .led.warned {
    background: var(--look);
  }
  .led.well {
    display: none;
  }
  .led.busy {
    animation: pulse 1s ease-in-out infinite alternate;
  }
  @keyframes pulse {
    to {
      opacity: 0.35;
    }
  }
  .tab.bad:not([aria-pressed='true']) {
    color: var(--warn);
  }
  .tab.warned:not([aria-pressed='true']) {
    color: var(--look);
  }
  .badge {
    position: absolute;
    bottom: 3px;
    right: 1px;
    display: flex;
  }
  /* red, a problem's colour, and small enough to sit in the icon's corner */
  .badge :global(.cell-ui-count) {
    min-width: 14px;
    height: 14px;
    padding: 0 3px;
    background: var(--warn);
    color: var(--bg);
    font-size: 0.58rem;
    line-height: 14px;
  }
  @media (pointer: coarse) {
    .tab {
      min-width: 44px;
    }
  }
</style>
