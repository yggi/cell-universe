<script lang="ts" module>
  import type { IconName } from '../../src/app/icons';

  export interface HeadAction {
    readonly label: string;
    readonly icon?: IconName;
    readonly primary?: boolean;
  }
  export interface HeadPart {
    readonly id: string;
    readonly label: string;
    readonly count?: number | string;
  }
</script>

<script lang="ts">
  // The proposed page head, one for every page (instruments and devices alike): its picture small at the left (a
  // device's look, an instrument's device or its waveicon), its title and its actions on one line, then one line of what
  // it is (its kind, its facts, its roles or category, its tags) with how it stands at its end (plugged in, loaded, ready),
  // then its parts as tabs where it has parts. It replaces ViewHead + PageHead + SideNav + a patch's Readout table.
  // Drawn with the ui layer's head since decision 135, as the app's pages are.
  import type { Snippet } from 'svelte';
  import Icon from '../../src/app/Icon.svelte';
  import Chip from '../../src/ui/Chip.svelte';
  import Dot from '../../src/ui/Dot.svelte';
  import TabList from '../../src/ui/TabList.svelte';
  import Head from '../../src/ui/Head.svelte';
  import Facts from '../../src/ui/Facts.svelte';
  import type { Tone } from '../../src/ui/tone';

  let {
    title,
    kind,
    facts = [],
    chips = [],
    tags = [],
    status,
    actions = [],
    parts = [],
    part = '',
    face,
  }: {
    title: string;
    kind: string;
    facts?: readonly string[];
    /** Its roles (a device) or what it is (an instrument's category), each a chip. */
    chips?: readonly { label: string; guess?: boolean; title?: string }[];
    tags?: readonly string[];
    status?: { tone: Tone; text: string } | undefined;
    actions?: readonly HeadAction[];
    parts?: readonly HeadPart[];
    part?: string;
    face?: Snippet;
  } = $props();
  let chosen = $state('');
  $effect.pre(() => {
    chosen = part;
  });
</script>

{#snippet picture()}{@render face?.()}{/snippet}
{#snippet acts()}
  <span class="actions">
    {#each actions as a (a.label)}
      <button type="button" class:primary={a.primary} aria-label={a.label} title={a.label}>
        {#if a.icon}<Icon name={a.icon} size="0.95em" />{/if}<span class="name">{a.label}</span>
      </button>
    {/each}
    <button type="button" aria-label="More"><Icon name="more" /></button>
  </span>
{/snippet}
{#snippet standing()}
  {#if status}<span class="status"><Dot tone={status.tone} />{status.text}</span>{/if}
{/snippet}

<div class="head">
  <Head {title} compact picture={face ? picture : undefined} end={standing} actions={acts}>
    <span class="kind">{kind}</span>
    {#if facts.length}<span class="sep">·</span><Facts dots num facts={facts.map((text) => ({ text }))} />{/if}
    {#if chips.length}<span class="chips">
        {#each chips as c (c.label)}<Chip guess={c.guess} title={c.title}>{c.label}</Chip>{/each}
      </span>{/if}
    {#each tags as t (t)}<a class="tag" href="#tags">{t}</a>{/each}
  </Head>
  {#if parts.length}
    <div class="parts"><TabList tabs={parts} bind:value={chosen} label="Its parts" /></div>
  {/if}
</div>

<style>
  .actions {
    display: flex;
    gap: 0.4rem;
  }
  .actions button {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
  @container cell-ui-head (max-width: 56rem) {
    .actions button:not(.primary) .name {
      display: none;
    }
  }
  .kind {
    font: 600 0.68rem var(--mono);
    letter-spacing: 0.06em;
    border: 1px solid var(--k-hold);
    color: var(--k-hold);
    border-radius: 2px;
    padding: 0 0.3rem;
  }
  .sep {
    color: var(--line-strong);
  }
  .chips {
    display: inline-flex;
    gap: 0.25rem;
    margin-left: 0.4rem;
  }
  .tag {
    font-size: 0.72rem;
    color: var(--soft);
    border: 1px solid var(--line);
    border-radius: 2px;
    padding: 0 0.35rem;
    text-decoration: none;
  }
  .status {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    color: var(--text);
    font-size: 0.8rem;
  }
</style>
