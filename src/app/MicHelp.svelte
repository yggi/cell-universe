<script lang="ts">
  // Why the microphone was refused and how to allow it (#30, #31): the refusal as the browser told it, then the steps
  // for this system and browser, then the others folded, since the steps are where the person is, not where we guess.
  import type { Refusal } from '../web/recorder/refused';

  let { refusal, host }: { refusal: Refusal; host: string } = $props();

  type Where = 'android' | 'ios' | 'mac' | 'windows' | 'linux';
  type Browser = 'chrome' | 'firefox' | 'safari' | 'edge';

  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const where: Where = /Android/i.test(ua) ? 'android' : /iPhone|iPad|iPod/i.test(ua) ? 'ios' : /Mac/i.test(ua) ? 'mac' : /Windows/i.test(ua) ? 'windows' : 'linux';
  const browser: Browser = /Edg\//.test(ua)
    ? 'edge'
    : /Firefox\//.test(ua)
      ? 'firefox'
      : /Chrome\//.test(ua) || /CriOS/.test(ua)
        ? 'chrome'
        : /Safari\//.test(ua)
          ? 'safari'
          : 'chrome';
  const BROWSER = { chrome: 'Chrome', firefox: 'Firefox', safari: 'Safari', edge: 'Edge' } as const;

  const WHY: Record<Refusal, string> = $derived({
    system: "The system hasn't given the browser the microphone, so the browser can't ask: the refusal is the system's, before any site.",
    site: `The browser has the microphone blocked for ${host}, so it doesn't ask. The setting is the whole host's: every app served from ${host} shares it, and so does the installed app, so a block made in one counts here too. Chrome also blocks a site by itself for a while after its question was closed three times.`,
    dismissed: "The browser's question was closed without an answer.",
  });

  /** The steps for a refusal on a system with a browser. */
  function steps(r: Refusal, w: Where, b: Browser): string[] {
    const name = BROWSER[b];
    if (r === 'dismissed')
      return ['Press Open the input again.', `Choose Allow when ${name} asks.`, 'If it no longer asks, it has blocked the site: follow the steps for a blocked site below.'];
    if (r === 'system') {
      if (w === 'android')
        return [
          `Open Android's Settings, then Apps, then ${name}.`,
          'Open Permissions, then Microphone, and choose Allow only while using the app (or Ask every time).',
          'Come back and press Open the input. The installed app runs in Chrome, so this allows it too.',
        ];
      if (w === 'ios') return [`Open the Settings app, scroll to ${name}.`, 'Turn Microphone on.', 'Come back and press Open the input.'];
      if (w === 'mac')
        return [
          'Open System Settings, then Privacy & Security, then Microphone.',
          `Turn ${name} on; macOS may ask to quit and reopen it.`,
          'Reopen this page and press Open the input.',
        ];
      if (w === 'windows')
        return [
          'Open Settings, then Privacy & security, then Microphone.',
          'Turn on Microphone access, and Let desktop apps access your microphone.',
          `Reopen ${name} and press Open the input.`,
        ];
      return [`Check that the sound server (PipeWire or PulseAudio) has an input, and that ${name}'s sandbox (a Flatpak or Snap) may use it.`, 'Press Open the input again.'];
    }
    if (b === 'firefox') return ['Press the crossed-out microphone in the address bar.', 'Clear the block on the microphone.', 'Press Open the input and choose Allow.'];
    if (b === 'safari' && w !== 'ios') return [`In Safari's menu, open Settings for ${host}.`, 'Set Microphone to Allow (or Ask).', 'Press Open the input again.'];
    if (w === 'ios') return ['Press aA in the address bar, then Website Settings.', 'Set Microphone to Allow (or Ask).', 'Press Open the input again.'];
    if (w === 'android')
      return [
        `In ${name}, open the ⋮ menu, then Settings, then Site settings, then Microphone.`,
        `Under Blocked, choose ${host} and set it to Allow.`,
        'Come back and press Open the input. In the installed app, the same setting holds.',
      ];
    return [
      `Press the icon left of the address (a slider or a lock), then Site settings, or open ${name}'s Settings, Privacy and security, Site settings, Microphone.`,
      `Set ${host} to Allow.`,
      'Reload the page and press Open the input.',
    ];
  }

  const others = $derived(
    (['android', 'ios', 'mac', 'windows'] as const).filter((w) => w !== where).map((w) => ({ w, list: steps(refusal, w, w === 'ios' ? 'safari' : 'chrome') })),
  );
  const PLACE: Record<Where, string> = { android: 'Android', ios: 'iPhone and iPad', mac: 'macOS', windows: 'Windows', linux: 'Linux' };
</script>

<div class="help" role="note">
  <p class="why">{WHY[refusal]}</p>
  <p class="label">On {PLACE[where]}, in {BROWSER[browser]}</p>
  <ol>
    {#each steps(refusal, where, browser) as s, i (i)}<li>{s}</li>{/each}
  </ol>
  {#if refusal !== 'dismissed'}
    <details>
      <summary>On another system</summary>
      {#each others as o (o.w)}
        <p class="label">{PLACE[o.w]}</p>
        <ol>
          {#each o.list as s, i (i)}<li>{s}</li>{/each}
        </ol>
      {/each}
    </details>
  {/if}
</div>

<style>
  .help {
    border-left: 3px solid var(--warn);
    background: var(--warn-soft);
    padding: 0.5rem 0.75rem;
    margin: 0.5rem 0;
  }
  .why {
    margin: 0 0 0.5rem;
  }
  .label {
    margin: 0.5rem 0 0.25rem;
    font-size: 0.85em;
    color: var(--soft);
  }
  ol {
    margin: 0;
    padding-left: 1.25rem;
  }
  li {
    margin: 0.15rem 0;
  }
  summary {
    cursor: pointer;
    margin-top: 0.5rem;
    color: var(--soft);
  }
</style>
