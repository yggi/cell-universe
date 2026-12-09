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
  import type { Snippet } from 'svelte';
  import Icon from '../../src/app/Icon.svelte';
  import Chip from '../../src/ui/Chip.svelte';
  import Dot from '../../src/ui/Dot.svelte';
  import TabList from '../../src/ui/TabList.svelte';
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

<header class="head" class:faced={!!face}>
  {#if face}<div class="face">{@render face()}</div>{/if}
  <div class="title">
    <h1>{title}</h1>
    <span class="actions">
      {#each actions as a (a.label)}
        <button type="button" class:primary={a.primary}>
          {#if a.icon}<Icon name={a.icon} size="0.95em" />{/if}{a.label}
        </button>
      {/each}
      <button type="button" aria-label="More"><Icon name="more" /></button>
    </span>
  </div>
  <div class="line">
    <span class="kind">{kind}</span>
    {#each facts as f, i (i)}<span class="sep">·</span><span class="num fact">{f}</span>{/each}
    {#if chips.length}<span class="chips">
        {#each chips as c (c.label)}<Chip guess={c.guess} title={c.title}>{c.label}</Chip>{/each}
      </span>{/if}
    {#each tags as t (t)}<a class="tag" href="#tags">{t}</a>{/each}
    {#if status}<span class="status"><Dot tone={status.tone} />{status.text}</span>{/if}
  </div>
  {#if parts.length}
    <div class="parts"><TabList tabs={parts} bind:value={chosen} label="Its parts" /></div>
  {/if}
</header>

<style>
  .head {
    display: grid;
    grid-template-columns: 1fr;
    gap: 0.3rem 0.9rem;
  }
  .head.faced {
    grid-template-columns: auto 1fr;
  }
  .face {
    grid-row: span 2;
    align-self: center;
    display: grid;
    place-items: center;
  }
  .title {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    min-width: 0;
  }
  h1 {
    margin: 0;
    font-size: 1.35rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .actions {
    margin-left: auto;
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    justify-content: end;
  }
  .actions button {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem;
    font-size: 0.8rem;
    color: var(--soft);
    min-width: 0;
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
  .fact {
    font: 0.72rem var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .chips {
    display: inline-flex;
    gap: 0.25rem;
    margin-left: 0.4rem;
    flex-wrap: wrap;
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
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    color: var(--text);
  }
  .parts {
    grid-column: 1 / -1;
    margin-top: 0.3rem;
  }
</style>
