<script lang="ts">
  // Background recording in the audio tab (decisions 088 and 093, cell-universe#116): small, the inputs ticked, the
  // depth, Record and Stop, how long it has run, a meter for each channel and the room left; large on a tap, the sample
  // recorder's workbench (decision 092): each channel a lane of its last minute flowing left into its meter at the
  // right, in the flow's colours, one readout and one clip for them all (`LevelLanes`), the inputs and what a closed tab
  // left in tabs, the clock and the room at the foot's left and Record or Stop at its right. Each input's level is metered
  // in the tab while it records or is previewed, and each lane has the sample recorder's layout (decision 108): its
  // history, a scope of what comes in now and its meter at the right; Preview opens the inputs ticked to be seen first.
  import { RECORD_BOUNDS } from '../../core';
  import Expand from '../../ui/Expand.svelte';
  import Field from '../../ui/Field.svelte';
  import KeepButton from '../../ui/KeepButton.svelte';
  import KeyList from '../../ui/KeyList.svelte';
  import LevelLanes, { type Lane } from '../../ui/LevelLanes.svelte';
  import { dbOf, dbWord, reach, ZONES } from '../../ui/levels';
  import Dot from '../../ui/Dot.svelte';
  import Pill from '../../ui/Pill.svelte';
  import PlayButton from '../../ui/PlayButton.svelte';
  import Popover from '../../ui/Popover.svelte';
  import Tabs from '../../ui/Tabs.svelte';
  import Workbench from '../../ui/Workbench.svelte';
  import { background, clock, HISTORY_RATE } from '../background.svelte';
  import { BACKGROUND_COMMANDS, keysOf, listen, type BackgroundCommandId } from '../commands';
  import Icon from '../Icon.svelte';
  import { session } from '../session.svelte';

  let sheet = $state(false);
  let tab = $state('inputs');
  let clipped = $state<string[]>([]);
  const rec = $derived(background.running);
  /** The inputs open: recorded, or previewed. */
  const open = $derived(background.running ?? background.previewing);
  const low = $derived(background.room !== undefined && background.room < RECORD_BOUNDS.warnSeconds);
  const leftSize = $derived(background.left.reduce((n, l) => n + l.size, 0));
  const mb = (b: number) => `${(b / 1024 / 1024).toFixed(1)} MB`;
  const canStart = $derived(!!session.library && !background.starting && background.chosen.length > 0);
  const lanes = $derived<Lane[]>(
    (open?.inputs ?? []).flatMap((input, k) =>
      (background.history.rings[k] ?? []).map((ring, c) => ({
        label: `${open!.inputs.length > 1 ? `${input.label} · ` : ''}${laneName(input.tracks ?? [], c)}`,
        ring,
        end: background.history.ends[k] ?? 0,
        level: background.levels[k]?.[c] ?? 0,
        scope: { source: input.tap, channel: c },
      })),
    ),
  );
  /** An input's loudest channel now, dB. */
  const loudest = (k: number) => dbOf(Math.max(0, ...(background.levels[k] ?? [])));
  /** A channel by its track's name where that says more than its number. */
  function laneName(tracks: readonly { name: string; channels: readonly number[] }[], c: number) {
    const t = tracks.find((x) => x.channels.includes(c));
    return !t || t.name === String(c + 1) ? `${c + 1}` : t.channels.length > 1 ? `${t.name} ${c === t.channels[0] ? 'L' : 'R'}` : t.name;
  }
  const toggle = () => (rec ? void background.stop() : canStart && void background.start());
  function run(id: BackgroundCommandId) {
    if (id === 'record') return toggle();
    if (id === 'keep' && background.left.length && !rec) return void background.keepLeft();
  }
  $effect(() => (sheet ? listen('background', BACKGROUND_COMMANDS, run) : undefined));
  $effect(() => {
    if (!rec) clipped = [];
  });
</script>

{#snippet inputs()}
  <fieldset>
    <legend class="soft small">Record from</legend>
    {#each background.choices as c (c.id)}
      <label class="small">
        <input type="checkbox" checked={background.chosen.includes(c.id)} onchange={() => background.toggle(c.id)} />
        {c.label}
      </label>
    {/each}
  </fieldset>
{/snippet}

{#snippet format()}
  <select bind:value={background.format} aria-label="As">
    <option value="pcm24">24-bit</option>
    <option value="float32">32-bit float</option>
  </select>
{/snippet}

<!-- each input's channels on the lanes' scale and zones (`levels.ts`); in the sheet the lanes are the meters, so its name alone -->
{#snippet meters(bars = true)}
  {#each open?.inputs ?? [] as input, k (k)}
    {@const top = loudest(k)}
    <div class="input">
      <span class="input-head">
        <span class="soft small name" title={input.label}>
          {input.label} · {input.channels} channel{input.channels === 1 ? '' : 's'}{input.tracks ? ` · ${input.tracks.length} track${input.tracks.length === 1 ? '' : 's'}` : ''}
        </span>
        <output class="db num" class:look={top >= ZONES.look} class:clip={top >= ZONES.hot} title="{input.label}'s loudest channel now">{dbWord(top)}</output>
      </span>
      {#if bars}
        <div class="meters" class:rows={input.channels <= 4} role="img" aria-label="{input.label}'s levels, {dbWord(top)} dB at most">
          {#each background.levels[k] ?? [] as level, c (c)}
            {@const db = dbOf(level)}
            <span class="meter" class:look={db >= ZONES.look} class:clip={db >= ZONES.hot} title="Channel {c + 1}">
              <span style:--share="{Math.round(reach(db) * 100)}%"></span>
            </span>
          {/each}
        </div>
      {/if}
    </div>
  {/each}
{/snippet}

{#snippet previewButton()}
  <button
    class="ghost"
    aria-pressed={!!background.previewing}
    disabled={!background.previewing && (background.starting || !background.chosen.length)}
    onclick={() => void background.preview()}
    title={background.previewing ? 'Close the inputs: nothing was recorded' : 'Open the inputs ticked to see their levels first: nothing is written'}
  >
    {background.previewing ? 'Stop preview' : 'Preview'}
  </button>
{/snippet}

{#snippet left()}
  {#if background.left.length && !rec}
    <p class="small">A closed tab left {background.left.length} track{background.left.length === 1 ? '' : 's'} ({mb(leftSize)}), not yet kept.</p>
    <p class="row cell-ui-row nowrap">
      <button onclick={() => void background.keepLeft()}>Keep</button>
      <button class="ghost" onclick={() => void background.dropLeft()}>Drop</button>
    </p>
  {/if}
{/snippet}

<Expand bind:open={sheet} label="In the background" fill expand={() => 'See the lanes large'}>
  {#snippet peek()}
    <div class="peek">
      {#if open}
        {@render meters()}
      {:else}
        <p class="soft small">Up to {RECORD_BOUNDS.hours} hours from several inputs at once, whatever you open meanwhile; each channel a lane here.</p>
      {/if}
    </div>
  {/snippet}
  {#snippet head()}
    <Pill tone={rec ? 'warn' : 'quiet'}>{rec ? `Recording ${clock(background.seconds)}` : 'Not recording'}</Pill>
  {/snippet}

  {#if rec}
    <p class="now cell-ui-row nowrap">
      <Dot tone="warn" />
      <strong class="num">{clock(background.seconds)}</strong>
      <span class="soft small" data-grow>· {rec.inputs.length === 1 ? rec.inputs[0]!.label : `${rec.inputs.length} inputs`}</span>
      <PlayButton kind="record" playing stopLabel="Stop and keep" title="Stop, and keep its tracks in the library" onplay={toggle} onstop={() => void background.stop()} />
    </p>
    {#if background.room !== undefined}
      <p class="small" class:warn={low}>{low ? 'Room for only' : 'Room for'} {clock(background.room)} more.</p>
    {/if}
  {:else}
    {@render inputs()}
    <p class="row cell-ui-row nowrap">
      <label class="small">As {@render format()}</label>
      {@render previewButton()}
      <PlayButton kind="record" playing={false} disabled={!canStart} onplay={() => void background.start()} onstop={toggle} />
    </p>
  {/if}
  {#if background.said}<p class="small">{background.said}</p>{/if}
  {@render left()}

  {#snippet large()}
    <div class="bg-sheet">
      <Workbench live={rec ? 'recording' : 'rest'} label="The background recorder">
        {#snippet tools()}
          <span class="soft small">
            {open
              ? `${lanes.length} lane${lanes.length === 1 ? '' : 's'} from ${open.inputs.length} input${open.inputs.length === 1 ? '' : 's'}${rec ? '' : ', previewed: nothing written'}`
              : 'Tick the inputs, then Preview or Record'}
          </span>
          <span data-grow></span>
          <Popover label="Keys" class="ghost icon" title="Keys">
            {#snippet button()}<Icon name="keyboard" />{/snippet}
            <KeyList keys={keysOf(BACKGROUND_COMMANDS)}>It keeps recording whatever you open meanwhile.</KeyList>
          </Popover>
        {/snippet}
        {#snippet stage()}
          {#if open}
            <LevelLanes {lanes} perSecond={HISTORY_RATE} bind:clipped label="Each channel's last minute, flowing left into what comes in now and its meter" />
          {:else}
            <div class="blank">
              <p class="soft">Each channel of each input ticked becomes a lane here: its last minute flowing left into a scope of now and its meter.</p>
              <p>{@render previewButton()}</p>
            </div>
          {/if}
        {/snippet}
        {#snippet panel()}
          <Tabs
            label="The background recorder's panels"
            bind:value={tab}
            height="var(--pane)"
            tabs={[
              { id: 'inputs', label: 'Inputs' },
              { id: 'left', label: 'Left', count: background.left.length },
            ]}
          >
            {#snippet children(t)}
              {#if t === 'inputs'}
                {#if rec}
                  {@render meters(false)}
                {:else}
                  {#if background.previewing}{@render meters(false)}{/if}
                  <div class="params cell-ui-grid">
                    {@render inputs()}
                    <Field name="As">{@render format()}</Field>
                  </div>
                {/if}
              {:else}
                {@render left()}
                {#if !background.left.length || rec}<p class="soft small">Nothing left by a closed tab.</p>{/if}
              {/if}
            {/snippet}
          </Tabs>
        {/snippet}
        {#if background.said}<p class="small">{background.said}</p>{/if}
        {#snippet transport()}
          <strong class="num">{clock(background.seconds)}</strong>
          {#if background.room !== undefined}<span class="small" class:warn={low}>{low ? 'room for only' : 'room for'} {clock(background.room)}</span>{/if}
          {#if clipped.length}<span class="small warn">clipped: {clipped.join(', ')}</span>{/if}
        {/snippet}
        {#snippet actions()}
          {#if !rec}{@render previewButton()}{/if}
          {#if background.left.length && !rec}
            <KeepButton onclick={() => void background.keepLeft()} title="Keep (K) what a closed tab left">Keep {background.left.length}</KeepButton>
          {/if}
          <PlayButton
            kind="record"
            playing={!!rec}
            disabled={!rec && !canStart}
            stopLabel="Stop recording"
            title="Record (R) the inputs ticked, or stop and keep"
            onplay={toggle}
            onstop={toggle}
          />
        {/snippet}
      </Workbench>
    </div>
  {/snippet}
</Expand>

<style>
  .peek {
    min-height: 3rem;
    padding: 0.3rem;
  }
  .peek p {
    margin: 0;
  }
  .bg-sheet {
    --pane: 9rem;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .blank {
    height: 100%;
    display: grid;
    place-content: center;
    text-align: center;
    padding: 1rem;
  }
  .params {
    --lay-gap: var(--cell-ui-space-3) var(--cell-ui-space-5);
  }
  .now,
  .row {
    margin: 0 0 0.5rem;
  }
  .bg-sheet :global(.cell-ui-play) {
    font-weight: 600;
    min-width: 7rem;
  }
  fieldset {
    border: 0;
    margin: 0 0 0.5rem;
    padding: 0;
    display: grid;
    gap: 0.2rem;
  }
  legend {
    padding: 0;
    margin-bottom: 0.2rem;
  }
  .input {
    margin: 0 0 0.5rem;
  }
  .input-head {
    display: flex;
    gap: 0.4rem;
    align-items: baseline;
    min-width: 0;
  }
  .input-head .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .db {
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--ok);
  }
  .db.look {
    color: var(--look);
  }
  .db.clip {
    color: var(--warn);
  }
  .meters {
    display: flex;
    gap: 2px;
    height: 2.5rem;
    margin-top: 0.2rem;
  }
  .meter {
    flex: 1;
    max-width: 1rem;
    display: flex;
    align-items: flex-end;
    background: var(--line);
  }
  .meter > span {
    width: 100%;
    height: var(--share);
    background: var(--ok);
  }
  /* a few channels each a bar across, as long as it is loud */
  .meters.rows {
    flex-direction: column;
    height: auto;
    gap: 3px;
  }
  .rows .meter {
    max-width: none;
    height: 0.4rem;
    align-items: stretch;
  }
  .rows .meter > span {
    height: auto;
    width: var(--share);
  }
  .meter.look > span {
    background: var(--look);
  }
  .meter.clip > span {
    background: var(--warn);
  }
  .warn {
    color: var(--warn);
  }
</style>
