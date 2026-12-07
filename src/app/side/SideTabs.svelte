<script lang="ts">
  // The right pane's tabs (decision 076), each one of the bar's icons: the context, the audio (lit while something plays),
  // the MIDI (its light and how many devices are online, REC while the log records) and the system (how many notices came
  // since it was last read). In the bar they are icons over the pane; in a drawer, with their names.
  import { devices } from '../devices.svelte';
  import Icon from '../Icon.svelte';
  import type { IconName } from '../icons';
  import { midiLog } from '../midilog.svelte';
  import { notices } from '../notify.svelte';
  import { playback } from '../playback.svelte';
  import { session } from '../session.svelte';
  import { sidebar, TAB_NAMES, TABS, type Tab } from '../sidebar.svelte';

  let { named = false }: { named?: boolean } = $props();
  const ICONS: Record<Tab, IconName> = { context: 'info', audio: 'speaker', midi: 'midi', system: 'settings' };
  const online = $derived(devices.found.length);
  const said = (t: Tab): string => {
    if (t === 'midi') return devices.midi ? `MIDI, ${online} online${midiLog.recording ? ', recording' : ''}` : 'MIDI, not connected';
    if (t === 'system' && notices.unread) return `System, ${notices.unread} new`;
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
      aria-label={said(t)}
      aria-pressed={sidebar.showing(t)}
      aria-controls="side-pane"
      title={said(t)}
      onclick={() => sidebar.toggle(t)}
    >
      <Icon name={ICONS[t]} />
      {#if named}<span class="name">{TAB_NAMES[t]}</span>{/if}
      {#if t === 'midi'}
        <span class="led" class:on={online > 0} class:idle={!!devices.midi && !online} class:rec={!!midiLog.recording}></span>
        {#if online && !named}<span class="badge num">{online}</span>{/if}
      {:else if t === 'system'}
        {#if notices.unread}<span class="badge num">{notices.unread > 9 ? '9+' : notices.unread}</span>{:else if session.busy}<span class="led busy"></span>{/if}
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
    border-bottom: 2px solid transparent;
  }
  /* the tab showing joins the pane below it */
  .tab[aria-pressed='true'] {
    color: var(--accent);
    border-bottom-color: var(--accent);
    background: var(--bg);
  }
  .live {
    color: var(--accent);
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
    background: var(--ok);
    box-shadow: 0 0 5px var(--ok);
  }
  .led.rec,
  .led.busy {
    background: var(--warn);
    box-shadow: 0 0 5px var(--warn);
  }
  .badge {
    position: absolute;
    bottom: 3px;
    right: 1px;
    min-width: 14px;
    height: 14px;
    padding: 0 3px;
    border-radius: 7px;
    background: var(--accent);
    color: var(--bg);
    font: 800 0.58rem/14px var(--mono);
    text-align: center;
  }
  .named .badge {
    position: static;
  }
  @media (pointer: coarse) {
    .tab {
      min-width: 44px;
    }
  }
</style>
