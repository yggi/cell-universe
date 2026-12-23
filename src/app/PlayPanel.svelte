<script lang="ts">
  // An instrument played from its page (decisions 123 and 125): what stands in the way, a line each with its verdict and
  // its fixes, and once every line holds, its keys (webmidi's), each note sent where the instrument plays, whatever is
  // held let go as the keys go away; and their auto-play, an audition on this instrument alone, its notes lit on the keys
  // as they sound, the keys widened to reach them. Moved by octaves where played by hand; a voice of drums its pads. The
  // audition stands on the stage every page that plays shares (decision 185 step 6): its transport, its lanes (the lead
  // and the accompaniment pinned to the voices chosen here), their processors and the mix.
  import { KEY_NAMES, isItem, isReady, scorePartsOf, stripOf, type AuditionStage, type LibraryPage, type Performance, type ScorePart } from '../core';
  import Stage from './stage/Stage.svelte';
  import { untrack } from 'svelte';
  import { playableOf } from './contrib/index';
  import { instrument } from './instrument.svelte';
  import { drafts } from './drafts.svelte';
  import { auditionOf, type Audition } from '../core/format/audition';
  import { hands } from './hands.svelte';
  import { devices } from './devices.svelte';
  import { Dot, Segmented } from '@yggi/cell-ui/ui';
  import { Keys, Pads } from '@yggi/cell-ui/widgets';
  import Icon from './Icon.svelte';
  import InstrumentPanel from './InstrumentPanel.svelte';
  import UseInPlay from './stage/UseInPlay.svelte';
  import { PickButton } from '../ui/pick';
  import { listPick, pageChoice } from './pick.svelte';
  import { isCellsInstrument } from './instrument.svelte';
  import { session } from './session.svelte';
  import { setups } from './setups.svelte';

  let { page }: { page: LibraryPage } = $props();

  const playable = $derived(playableOf(page));
  const ready = $derived(!!playable && isReady(playable.lines));
  const keys = $derived(ready ? playable?.keys : undefined);
  const list = $derived(instrument.list(page));
  const chosen = $derived(instrument.chosen(page));
  const playing = $derived(instrument.playing(page));
  const drums = $derived(instrument.drums(page));
  const backing = $derived(instrument.accompaniment(page));
  const backingList = $derived(instrument.backingList(page));
  // the scores it plays over and is accompanied by, picked in the window (decision 191 step 4)
  const overPick = $derived(
    listPick(
      'over',
      'A score it plays over',
      list.map((a) => pageChoice(a, 'score')),
    ),
  );
  const backingPick = $derived(
    listPick(
      'backing',
      'A score that accompanies it',
      backingList.map((a) => pageChoice(a, 'score')),
    ),
  );
  const backingVoices = $derived(instrument.backingVoices(page));
  const inSetup = $derived((void session.library, setups.loadedPage()));
  let keeping = $state(false);
  async function keep(withSetup: boolean) {
    keeping = true;
    try {
      await instrument.keep(page, withSetup ? inSetup : undefined);
    } finally {
      keeping = false;
    }
  }
  // what its page keeps of its audition, read into this visit as it first opens (decision 190 step 4)
  $effect(() => instrument.open(page));
  // its audition's draft (decision 201): what its page keeps and what this visit hears, each change kept or reverted on its own
  $effect(() => {
    const at = `${page.name}#its audition`;
    const p = page;
    const saved = auditionOf(p.meta) ?? {};
    const now = instrument.auditionNow(p);
    if (!instrument.changed(p)) return void drafts.say(at, undefined);
    drafts.say(at, {
      page: p.name,
      title: p.title,
      kind: 'its audition',
      saved,
      now,
      label: (c) => `Its audition: ${c.path.join(' ')}`,
      set: (x) => instrument.setAudition(p, x as Audition),
      write: (x) => void instrument.keepAudition(p, x as Audition),
    });
  });
  $effect(() => {
    const at = `${page.name}#its audition`;
    return () => drafts.close(at);
  });
  const kept = $derived(JSON.stringify(page.meta.audition ?? null));
  // its audition as the stage starts it, anew as what it is heard over changes (not as a knob turns: those are retuned),
  // as its page keeps another, or as it is taken back to what it keeps
  let seed = $state.raw<{ readonly stage: AuditionStage; readonly title: string; readonly at: string } | null>(null);
  $effect(() => {
    const at = JSON.stringify([
      page.name,
      ready,
      playable?.voice?.id,
      chosen?.name,
      backing?.voice.id,
      backing?.score?.name,
      instrument.playsAlong(page),
      kept,
      instrument.reverts[page.name] ?? 0,
    ]);
    if (!ready) return void (seed = null);
    let gone = false;
    void instrument
      .seedOf(page)
      .then((s) => !gone && (seed = 'why' in s ? null : { ...s, at }))
      .catch((e: unknown) => !gone && (problem = e instanceof Error ? e.message : String(e)));
    return () => (gone = true);
  });
  let stage = $state<ReturnType<typeof Stage> | undefined>();
  let staged = $state.raw<Performance | undefined>();
  /** The lead's first part and the accompaniment's, whose Input cells choose what each plays: the lead pinned to this instrument. */
  const leadIds = $derived(seed ? Object.keys(seed.stage.pinned).filter((id) => seed!.stage.pinned[id] === playable?.voice?.id) : []);
  const stageParts = $derived(seed ? scorePartsOf(seed.stage.file).map((p) => p.id) : []);
  // (the lead's chooser in the first column where the lead has none on the stage: a score it can't lay beside the other)
  const firstLead = $derived(leadIds.find((id) => stageParts.includes(id)) ?? stageParts[0]);
  const firstBacking = $derived(stageParts.find((id) => !leadIds.includes(id)));
  /** The lead's level, as its strip has it: the front panel's level knob. */
  const level = $derived(staged && seed ? (stripOf(staged, leadIds[0] ?? '')?.level ?? 1) : 1);
  // its level turned in the stage's mix row, as any part's (the owner's ask, 2026-12-22): kept as its audition's
  $effect(() => {
    const l = level;
    if (staged && seed && untrack(() => instrument.levels[page.name] ?? 1) !== l) untrack(() => instrument.setLevel(page, l));
  });
  /** Its page as an instrument of cells, whose knobs the front panel shows (its face, decision 190). */
  const cellsPage = $derived(isItem(page) && isCellsInstrument(page) ? page : undefined);
  $effect(() => {
    const s = seed;
    const p = staged;
    const st = stage;
    instrument.stage(page, s && p && st ? { file: s.stage.file, performance: p, lead: s.stage.lead, hear: () => st.hear() } : undefined);
  });
  $effect(() => {
    const name = page;
    return () => instrument.stage(name, undefined);
  });
  // (its knobs turned on its page: its lead's lanes keep them, heard already)
  $effect(() => {
    const v = playable?.voice;
    const k = v ? instrument.knobsFor(page, v) : undefined;
    const st = stage;
    untrack(() => st?.retune(k));
  });
  /** Its keys from the C at or below the lowest note it plays or auto-plays, to the C at or above the highest. */
  const span = $derived.by(() => {
    const k = keys;
    if (!k) return undefined;
    const s = instrument.span(page);
    const low = k.low;
    const high = k.high;
    return { low: Math.min(low, s ? s.low - (s.low % 12) : low), high: Math.max(high, s ? s.high + ((12 - (s.high % 12)) % 12) : high) };
  });
  /** Octaves its keys are moved by, from where its playable puts them: within MIDI's notes (the keyboard's switcher). */
  let octave = $state(0);
  $effect(() => {
    void page.name;
    octave = 0;
  });

  // the notes auto-play sounds, lit as the readhead passes them
  let lit = $state<ReadonlySet<number>>(new Set());
  $effect(() => {
    if (!playing) return void (lit = new Set());
    let frame = requestAnimationFrame(function tick() {
      const now = instrument.sounding(page);
      if (now.size !== lit.size || [...now].some((n) => !lit.has(n))) lit = now;
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  });
  const byHand = $derived(hands.playing(page.name));
  const TONE = { clear: 'ok', look: 'look', warn: 'warn' } as const;

  /** The notes held now, by where they were sent: each let go where it went. */
  const held = new Map<number, (data: readonly number[]) => void>();
  let fixing = $state('');
  let problem = $state('');

  function strike(note: number, velocity: number) {
    const send = keys?.send;
    if (!send) return;
    held.set(note, send);
    send([0x90, note, Math.max(1, Math.min(127, velocity))]);
  }
  function unstrike(note: number) {
    held.get(note)?.([0x80, note, 0]);
    held.delete(note);
  }
  const letGo = () => [...held.keys()].forEach(unstrike);
  $effect(() => {
    void keys;
    return letGo;
  });
  // a keyboard's or a device's pads, heard on any MIDI input, play an instrument of cells as its keys do (#158): only
  // listened to, nothing sent
  $effect(() => {
    const midi = devices.midi;
    if (!midi || !keys?.send || !playable?.voice?.cells) return;
    return midi.tap((m) => {
      if (m.dir !== 'rx') return;
      const [status = 0, note = 0, velocity = 0] = m.data;
      const kind = status & 0xf0;
      if (kind === 0x90 && velocity > 0) strike(note, velocity);
      else if (kind === 0x80 || kind === 0x90) unstrike(note);
    });
  });
  // (keys played by hand on cells' shell: its shell closed as the page goes)
  $effect(() => {
    const name = page.name;
    return () => hands.close(name);
  });

  async function fix(id: string) {
    if (!playable || fixing) return;
    fixing = id;
    problem = '';
    try {
      await playable.fix(id);
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    } finally {
      fixing = '';
    }
  }
</script>

{#if playable}
  <section class="play" aria-label="Play it">
    {#if playable.choices && (playable.choices.list || playable.choices.options.length > 6)}
      <!-- many to choose from (this computer's keys, every voice): a list -->
      <select class="among" aria-label={playable.choices.label} value={playable.choices.value} onchange={(e) => playable.choices?.choose(e.currentTarget.value)}>
        {#each playable.choices.options as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
      </select>
    {:else if playable.choices && playable.choices.options.length > 1}
      <Segmented small label={playable.choices.label} options={playable.choices.options} value={playable.choices.value} onchange={(v) => playable.choices?.choose(v)} />
    {/if}
    {#if !ready || playable.lines.length}
      <ul class="lines">
        {#each playable.lines as l, i (i)}
          <li class={l.verdict}>
            <Dot tone={TONE[l.verdict]} title={l.verdict} />
            <span>{l.says}</span>
            {#each l.fixes ?? [] as f (f.id)}
              <button type="button" class={l.verdict === 'clear' ? 'ghost' : ''} disabled={!!fixing} onclick={() => fix(f.id)}>{f.label}</button>
            {/each}
          </li>
        {/each}
      </ul>
    {/if}
    {#snippet inputOf(p: ScorePart)}
      <!-- a ministage's input chosen in its row (decision 190 step 3): the lead's score, "with" an accompaniment, the accompaniment's -->
      {#if firstLead === p.id}
        <span class="pick" role="group" aria-label="Auto-play">
          {#if list.length}
            <PickButton
              chosen={overPick.titleOf(chosen?.name, 'Choose a score')}
              label="Auto-play over"
              class="ghost small"
              scope={overPick.scope}
              search={overPick.search}
              onpick={(r) => instrument.pick(page, overPick.valueOf(r))}
            />
          {:else}
            <span class="soft small">
              nothing to play: add the seed, or tag a score {#if drums}<code>drums</code>{:else}<code>audition</code>{/if}
            </span>
          {/if}
          {#if !backing && backingVoices.length}
            <!-- an accompaniment as a quick choice: drums under a melody, a melody over drums, on another voice -->
            <button
              type="button"
              class="ghost small"
              aria-label={drums ? 'Add a melody' : 'Add drums'}
              title="Another voice playing along with it: {drums ? 'a melody' : 'drums'}"
              onclick={() => instrument.accompany(page, (backingVoices.find((t) => t.kind === 'cells') ?? backingVoices[0])!.id)}
            >
              <Icon name="plus" size="0.9em" />with {drums ? 'a melody' : 'drums'}
            </button>
          {/if}
        </span>
      {/if}
      {#if backing && p.id === firstBacking}
        <span class="pick" role="group" aria-label="Accompaniment">
          {#if backingList.length}
            <PickButton
              chosen={backingPick.titleOf(backing.score?.name, 'Choose a score')}
              label="Accompaniment plays"
              class="ghost small"
              scope={backingPick.scope}
              search={backingPick.search}
              onpick={(r) => instrument.backWith(page, backingPick.valueOf(r))}
            />
          {:else}
            <span class="soft small">
              nothing to accompany with: tag a score {#if drums}<code>audition</code>{:else}<code>drums</code>{/if}
            </span>
          {/if}
          <button
            type="button"
            class="ghost small"
            aria-pressed={instrument.playsAlong(page)}
            title="Play along: the accompaniment alone, the lead shown on the keys for your hands"
            disabled={!backing.score}
            onclick={() => instrument.setAlong(page, !instrument.playsAlong(page))}
          >
            Play along
          </button>
          <button type="button" class="ghost icon" aria-label="No accompaniment" title="Take the accompaniment off" onclick={() => instrument.accompany(page, undefined)}>
            <Icon name="close" />
          </button>
        </span>
      {:else if firstLead !== p.id}<span class="soft small">{p.notes} notes</span>{/if}
    {/snippet}
    {#if ready && playable.voice && !seed}
      <!-- nothing staged to audition it over yet: what would give it one -->
      <p class="pick" role="group" aria-label="Auto-play">
        <span class="soft small">
          Nothing to play it over yet: add the seed (in the palette, Ctrl K), or tag a score {#if drums}<code>drums</code>{:else}<code>audition</code>{/if}.
        </span>
      </p>
    {/if}
    {#if seed && ready}
      {#key seed.at}
        <Stage
          bind:this={stage}
          bind:performance={staged}
          file={seed.stage.file}
          key={instrument.key(page)}
          title={seed.title}
          seed={seed.stage.performance}
          pinned={seed.stage.pinned}
          keys={false}
          own={playable?.voice?.id}
          onsave={() => instrument.keepAudition(page)}
          saveLabel="Keep as its audition"
          changed={instrument.changed(page)}
          onrevert={() => instrument.revertAudition(page)}
          mini
          input={inputOf}
          onpin={(_, to) => instrument.accompany(page, to)}
        />
      {/key}
    {/if}
    {#if cellsPage}
      <!-- the front panel (decision 190): the subject's face, between the stage and the keys; its level in the stage's mix row -->
      <section class="front-panel" aria-label="Front panel">
        <div class="module">
          <span class="module-name"><Icon name="instrument" size="1em" />{playable?.voice?.label ?? page.title}</span>
          <div class="module-face">
            {#if cellsPage}<InstrumentPanel page={cellsPage} />{/if}
          </div>
        </div>
      </section>
    {/if}
    <!-- its keys under its stage, playing its instrument (decision 185: the surface under everything) -->
    {#if keys?.pads}
      <Pads
        pads={keys.pads.map((p) => ({ note: p.key, label: p.label, ...(p.name ? { name: p.name } : {}) }))}
        label={keys.label}
        sounding={lit}
        onnote={(e) => (e.on ? strike(e.note, e.velocity) : unstrike(e.note))}
      />
    {:else if keys && span}
      <div class="keys" title={keys.send ? undefined : 'Its keys show what auto-play sounds; played by hand next (cell-universe#202).'}>
        <Keys
          low={span.low}
          high={span.high}
          bind:shift={octave}
          switcher={!!keys.send}
          height="5rem"
          label={keys.label}
          sounding={byHand ? new Set([...lit, ...hands.held]) : lit}
          onnote={(e) => (e.on ? strike(e.note, e.velocity) : unstrike(e.note))}
        />
      </div>
      {#if byHand && hands.waited !== null}<p class="soft small" data-waited={hands.waited}>
          Played by hand on cells’ live player: a key heard {Math.round(hands.waited * 1000)} ms after it is struck.
        </p>{/if}
      {#if byHand && hands.latched.length}<p class="soft small" data-latched={hands.latched.join(' ')}>
          Latched: {hands.latched.map((n) => `${KEY_NAMES[n % 12]}${Math.floor(n / 12) - 1}`).join(' ')} plays on till a new chord is struck.
        </p>{/if}
      {#if hands.problem}<p class="warn">{hands.problem}</p>{/if}
    {/if}
    {#if ready && chosen}
      <!-- what plays on it now kept (decision 184, #350 step 8): a play of its own, and in the setup the app runs on -->
      <p class="keep" role="group" aria-label="Keep this audition">
        <!-- a new play from the ministage, or it put into a play that exists (decision 190 step 5): built out on the play's own page -->
        <button type="button" class="ghost" disabled={keeping} title="A play of its own, made from this audition, opened with its full stage" onclick={() => keep(false)}>
          <Icon name="plus" size="0.9em" />New play
        </button>
        {#if inSetup}<button
            type="button"
            class="ghost"
            disabled={keeping}
            title="Kept as a play with {inSetup.title}, and this computer's keys into it among {inSetup.title}'s parts"
            onclick={() => keep(true)}
          >
            <Icon name="plus" size="0.9em" />Keep in {inSetup.title}
          </button>{/if}
        {#if playable?.voice}<UseInPlay
            subject={{ kind: 'instrument', to: playable.voice.id, ...(instrument.knobsFor(page, playable.voice) ? { knobs: instrument.knobsFor(page, playable.voice) } : {}) }}
          />{/if}
      </p>
    {/if}
    {#if problem || instrument.problem}<p class="warn">{problem || instrument.problem}</p>{/if}
  </section>
{/if}

<style>
  .keep {
    display: flex;
    flex-wrap: wrap;
    gap: var(--cell-ui-space-3);
    align-items: center;
    margin: 0;
  }
  .play {
    display: flex;
    flex-direction: column;
    gap: var(--cell-ui-space-4);
  }
  .lines {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--cell-ui-space-3);
  }
  .lines li {
    display: flex;
    flex-wrap: wrap;
    gap: var(--cell-ui-space-3);
    align-items: center;
  }
  .lines li.clear {
    color: var(--soft);
  }
  .among {
    align-self: flex-start;
    max-width: 100%;
  }
  .pick {
    display: inline-flex;
    flex-wrap: wrap;
    gap: var(--cell-ui-space-2);
    align-items: center;
    min-width: 0;
  }
  .pick :global(.pick-button) {
    max-width: 100%;
  }
  .front-panel {
    display: flex;
    flex-wrap: wrap;
    gap: var(--cell-ui-space-3);
    padding: var(--cell-ui-space-3);
    border: 1px solid var(--line);
    border-radius: var(--cell-ui-radius);
    background: var(--panel);
  }
  .module {
    display: flex;
    flex-direction: column;
    gap: var(--cell-ui-space-2);
    padding: var(--cell-ui-space-3) var(--cell-ui-space-4);
    border: 1px solid var(--line);
    border-top: 2px solid var(--accent);
    border-radius: var(--cell-ui-radius);
    background: var(--raise);
  }
  .module-name {
    display: inline-flex;
    gap: var(--cell-ui-space-2);
    align-items: center;
    font-weight: 600;
  }
  .module-face {
    display: flex;
    flex-wrap: wrap;
    gap: var(--cell-ui-space-4);
    align-items: center;
  }
  .soft {
    color: var(--soft);
  }
  .keys {
    max-width: 40rem;
  }
  .warn {
    color: var(--warn);
    margin: 0;
  }
</style>
