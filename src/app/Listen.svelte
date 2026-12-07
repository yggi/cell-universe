<script lang="ts">
  // What you hear, in the shell's bar (decision 067): a speaker that says where sound goes, lit while something plays;
  // opened, the output everything the app plays goes to, chosen, and a picture of what is heard (a level, a scope, a
  // spectrum, a waterfall, a tuner) from the app's output or from a device's audio input, where a device's own sound
  // comes back. Closed, nothing is listened to.
  import { LevelMeter, Scope, Spectrum, Tuner, Waterfall } from '@yggi/cell-ui/widgets';
  import { listen, listenable, VIEWS, type ListenView } from './listen.svelte';
  import { output } from './output.svelte';
  import OutputPicker from './OutputPicker.svelte';
  import { pictures } from './pictures.svelte';
  import { playback } from './playback.svelte';
  import Icon from './Icon.svelte';

  let open = $state(false);
  let root = $state<HTMLElement>();
  const NAMES: Record<ListenView, string> = { level: 'Level', scope: 'Scope', spectrum: 'Spectrum', waterfall: 'Waterfall', tuner: 'Tuner' };
  const where = $derived(output.label || "the system's default");
  const sources = $derived(listenable());

  function flip() {
    open = !open;
    if (open) void listen.open(listen.guess());
    else listen.close();
  }
  function shut() {
    open = false;
    listen.close();
  }
</script>

<svelte:window onpointerdown={(e) => open && root && !root.contains(e.target as Node) && shut()} onkeydown={(e) => open && e.key === 'Escape' && shut()} />

<div class="listen" bind:this={root}>
  <button class="ghost icon" class:live={!!playback.now} aria-label="What you hear" aria-expanded={open} title="What you hear: {where}" onclick={flip}>
    <Icon name="speaker" />
  </button>
  {#if open}
    <div class="pop" role="dialog" aria-label="What you hear">
      <div class="head">
        <span class="title">What you hear</span>{#if playback.now}<span class="soft">{playback.now.title}{playback.now.through ? ` · ${playback.now.through}` : ''}</span>{/if}
      </div>
      <OutputPicker />
      {#if !output.choosable}<p class="soft small">This browser plays to the system's default output.</p>{/if}
      <div class="switch" role="radiogroup" aria-label="Seen from">
        <button type="button" role="radio" aria-checked={listen.source === ''} onclick={() => void listen.open('')}>The app's output</button>
        {#each sources as p (p.name)}
          <button
            type="button"
            role="radio"
            aria-checked={listen.source === p.name}
            title="{p.title}'s audio input, where its own sound comes back"
            onclick={() => void listen.open(p.name)}
          >
            {p.title}
          </button>
        {/each}
      </div>
      <div class="switch" role="radiogroup" aria-label="Picture">
        {#each VIEWS as v (v)}<button type="button" role="radio" aria-checked={listen.view === v} onclick={() => listen.setView(v)}>{NAMES[v]}</button>{/each}
      </div>
      <div class="picture">
        {#if listen.tap}
          {#key `${listen.source}:${listen.view}`}
            {#if listen.view === 'level'}<LevelMeter tap={listen.tap} look={pictures.tube} label="The level of what is heard" />
            {:else if listen.view === 'scope'}<Scope tap={listen.tap} look={pictures.tube} ms={20} label="What is heard, as a scope" />
            {:else if listen.view === 'spectrum'}<Spectrum tap={listen.tap} look={pictures.tube} pitch={pictures.byPitch} label="The spectrum of what is heard" />
            {:else if listen.view === 'waterfall'}<Waterfall
                tap={listen.tap}
                look={pictures.look}
                colour={pictures.byPitch ? 'pitch' : 'ramp'}
                seconds={6}
                label="The last 6 seconds of what is heard"
              />
            {:else}<Tuner tap={listen.tap} look={pictures.look} a4={pictures.a4} band={pictures.inTune} label="The tuning of what is heard" />{/if}
          {/key}
        {:else if !listen.problem}<p class="soft small">Opening…</p>{/if}
      </div>
      {#if listen.problem}<p class="warn small">{listen.problem}</p>{/if}
      {#if playback.now?.kind === 'notes' || playback.now?.kind === 'performance'}
        <p class="soft small">Notes sent to a device sound there; see them here from its audio input, where it comes back into the computer.</p>
      {/if}
    </div>
  {/if}
</div>

<style>
  .listen {
    position: relative;
    flex: none;
  }
  .live {
    color: var(--accent);
  }
  .pop {
    position: absolute;
    right: 0;
    top: calc(100% + 6px);
    z-index: 30;
    width: min(26rem, calc(100vw - 1.5rem));
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    padding: 0.8rem;
    background: var(--panel);
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
  }
  .head {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }
  .title {
    font-weight: 600;
  }
  .switch {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }
  .switch button {
    min-height: 1.8rem;
    padding: 0 0.5rem;
    font-size: 0.85rem;
  }
  .switch button[aria-checked='true'] {
    border-color: var(--accent);
    color: var(--accent);
  }
  .picture {
    height: 150px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .picture > :global(*) {
    width: 100%;
    height: 100%;
  }
  .soft {
    color: var(--soft);
  }
  .small {
    font-size: 0.8rem;
    margin: 0;
  }
  .warn {
    color: var(--warn);
  }
</style>
