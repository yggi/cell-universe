<script lang="ts">
  // An open page's head (decisions 072 and 130): the largest face of a page, after the pill and the card, one for every
  // page. Its picture small at its left where it has one (a device's look; a patch's device), its title and the actions for
  // it (the view's one head); then one line of what it is: heard from its button, its kind and facts (`facts.ts`, so the
  // page says of itself what its pill and its card say), a device's roles (decision 102: its driver's solid, the person's
  // word or the probe's dashed), its tags each its tag's view, and at the line's end how it stands: where a device is, or
  // whether an instrument plays now (decision 123; what stands in the way is its play panel's). On a phone the context pane is a drawer away.
  import { driverOf, isCircuitPatch, isReady, isSnapshot, ROLE_WORDS, type LibraryPage } from '../../core';
  import Chip from '../../ui/Chip.svelte';
  import Dot from '../../ui/Dot.svelte';
  import type { Tone } from '../../ui/tone';
  import { playableOf } from '../contrib';
  import { deviceProbe } from '../device-probe.svelte';
  import KindTag from '../KindTag.svelte';
  import { hrefOf } from '../route.svelte';
  import ViewHead from '../ViewHead.svelte';
  import { deviceAtAGlance } from './device';
  import DeviceIcon from './DeviceIcon.svelte';
  import { factsOf } from './facts';
  import PlayButton from './PlayButton.svelte';

  /** `picture`: false where the page draws its face large itself (a device's overview, its card). */
  let { page, picture = true }: { page: LibraryPage; picture?: boolean } = $props();
  const facts = $derived([...(isSnapshot(page) ? ['snapshot'] : []), ...factsOf(page, 6)]);
  const device = $derived(page.kind === 'device' ? page : null);
  const glance = $derived(device ? deviceAtAGlance(device) : null);
  const roles = $derived(device ? deviceProbe.roles(device) : []);
  /** The device it is drawn as: its own look, or a patch's device's. */
  const pictured = $derived(!picture ? undefined : device ? driverOf(device.driver) : isCircuitPatch(page) ? driverOf('circuit-tracks') : undefined);
  const playable = $derived(device ? undefined : playableOf(page));
  const status = $derived.by((): { tone: Tone; text: string } | undefined => {
    if (glance) return { tone: glance.online ? 'on' : 'off', text: glance.where };
    if (!playable) return undefined;
    if (isReady(playable.lines)) return { tone: 'on', text: playable.keys ? `plays: ${playable.keys.label}` : 'plays here' };
    // what stands in the way is the play panel's to say, with its fixes
    return { tone: playable.lines.some((l) => l.verdict === 'warn') ? 'warn' : 'look', text: 'not ready to play' };
  });
</script>

<div class="head" class:pictured={!!pictured}>
  {#if pictured}
    <div class="picture"><DeviceIcon driver={pictured} page={device ?? undefined} found={glance?.midi} online={glance ? glance.online : true} height={34} /></div>
  {/if}
  <ViewHead title={page.title} below>
    <span class="line">
      <PlayButton {page} />
      <KindTag {page} />{#each facts as f, i (i)}<span class="sep">·</span><span class="num">{f}</span>{/each}
      {#if roles.length}
        <span class="roles" aria-label="Its roles">
          {#each roles as r (r.role)}<Chip guess={r.from !== 'driver'} title="{ROLE_WORDS[r.role].says}: {r.why}">{ROLE_WORDS[r.role].label}</Chip>{/each}
        </span>
      {/if}
      {#each page.tags as t, i (i)}<a class="tag" href={hrefOf('tags', t)}>{t}</a>{/each}
      {#if status}<span class="status" title={status.text}><Dot tone={status.tone} />{status.text}</span>{/if}
    </span>
  </ViewHead>
</div>

<style>
  .head.pictured {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 0 0.8rem;
    align-items: start;
  }
  .picture {
    padding-top: 0.2rem;
  }
  .line {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem;
    width: 100%;
  }
  .sep {
    margin: 0 0.2rem;
    color: var(--line-strong);
  }
  .roles {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    margin-left: 0.3rem;
    font: 0.75rem var(--sans);
    letter-spacing: 0;
    text-transform: none;
  }
  .tag {
    margin-left: 0.3rem;
    font: 0.72rem var(--sans);
    letter-spacing: 0;
    text-transform: none;
    color: var(--soft);
    border: 1px solid var(--line);
    border-radius: 2px;
    padding: 0 0.35rem;
    text-decoration: none;
  }
  .tag:hover {
    color: var(--text);
    border-color: var(--line-strong);
  }
  .status {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    max-width: 24rem;
    font: 0.78rem var(--sans);
    letter-spacing: 0;
    text-transform: none;
    color: var(--text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
