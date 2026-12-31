<script lang="ts">
  // An open page's head (decisions 072 and 130): the largest face of a page, after the pill and the card, one for every
  // page. Its picture small at its left where it has one (a device's look; a patch's device), its title and the actions for
  // it (the view's one head); then what it is: heard from its button, its kind and facts (`facts.ts`, so the page says
  // of itself what its pill and its card say), a device's roles (decision 102: its driver's solid, the person's word or
  // the probe's dashed), its tags each its tag's view, and how it stands: where a device is, or whether an instrument
  // plays now (decision 123; what stands in the way is its play panel's). One row (decision 134), what doesn't fit of
  // what it is faded out, all of it in the context pane; on a phone the context pane is a drawer away.
  import { driverFor, driverOf, isCircuitPatch, isReady, isSnapshot, ROLE_WORDS, type LibraryPage } from '../../core';
  import { Chip, Dot, Facts, type Tone } from '@yggi/cell-ui/ui';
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
  const pictured = $derived(!picture ? undefined : device ? driverFor(device) : isCircuitPatch(page) ? driverOf('circuit-tracks') : undefined);
  const playable = $derived(device ? undefined : playableOf(page));
  const status = $derived.by((): { tone: Tone; text: string } | undefined => {
    if (glance) return { tone: glance.online ? 'on' : 'off', text: glance.where };
    if (!playable) return undefined;
    if (isReady(playable.lines)) return { tone: 'on', text: playable.keys ? `plays: ${playable.keys.label}` : 'plays here' };
    // what stands in the way is the play panel's to say, with its fixes
    return { tone: playable.lines.some((l) => l.verdict === 'warn') ? 'warn' : 'look', text: 'not ready to play' };
  });
</script>

{#snippet drawn()}
  {#if pictured}<DeviceIcon driver={pictured} page={device ?? undefined} found={glance?.midi} online={glance ? glance.online : true} height={26} />{/if}
{/snippet}

<ViewHead title={page.title} compact picture={pictured ? drawn : undefined}>
  <span class="line">
    <!-- (a score's page plays on its stage, its transport playing it as it is now and its changes bar as saved: no
         second Play here to tell apart, the owner's ask of 2026-12-23; the tree's Play still hears it as saved) -->
    {#if page.kind !== 'score'}<PlayButton {page} />{/if}
    <KindTag {page} />{#if facts.length}<span class="sep">·</span><Facts dots num facts={facts.map((text) => ({ text }))} />{/if}
    {#if roles.length}
      <span class="roles" aria-label="Its roles">
        {#each roles as r (r.role)}<Chip guess={r.from !== 'driver'} title="{ROLE_WORDS[r.role].says}: {r.why}">{ROLE_WORDS[r.role].label}</Chip>{/each}
      </span>
    {/if}
    {#each page.tags as t, i (i)}<a class="tag" href={hrefOf('tags', t)}>{t}</a>{/each}
  </span>
  {#snippet end()}
    {#if status}<span class="status" title={status.text}><Dot tone={status.tone} /><span class="said">{status.text}</span></span>{/if}
  {/snippet}
</ViewHead>

<style>
  .line {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }
  .sep {
    margin: 0 0.2rem;
    color: var(--line-strong);
  }
  .roles {
    display: inline-flex;
    gap: 0.25rem;
    margin-left: 0.3rem;
    font: 0.72rem var(--sans);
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
  /* where the head runs out of room (decision 134), how it stands is its dot, its words its title */
  @container cell-ui-head (max-width: 46rem) {
    .said {
      display: none;
    }
  }
  .status {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    max-width: 100%;
    font: 0.78rem var(--sans);
    color: var(--text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
