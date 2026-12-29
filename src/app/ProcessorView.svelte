<script lang="ts">
  // An event processor's page (decision 049): its engine and its parameters as the page sets them over the engine's
  // defaults; a score of the library run through it, the result drawn and played as a score is; saved as a score of its
  // own, its `source` the processor. One written in cells (decision 059) runs its block in cells' worker, and an engine's
  // page the piece its parameters write (decision 066). Every one in cells is played by hand too (#272),
  // an instrument of cells chosen and the keys held its `&held` or `&in`, and runs over a score, its harmony as either.
  // The score it runs over stands on the stage (decision 185 step 6): each pitched part's lane through it, on the voice
  // that suits the part, the roll drawing what comes out.
  import {
    auditionOf,
    auditionYaml,
    eventEngineOf,
    eventFace,
    groupOfPage,
    groupPage,
    linkTo,
    madeScorePages,
    parametersOf,
    readMidi,
    scorePartsOf,
    withKey,
    writeMidi,
    type EventGroup,
    type ItemPage,
    type MidiFile,
    type Performance,
    type YamlValue,
    type ScorePart,
  } from '../core';
  import type { FeatureValues } from '../core/format/play';
  import { withEvents } from '../core/perform/rig';
  import { defaultPerformance } from './perform.svelte';
  import { fileOf } from './page-file';
  import { editPage } from './pages.svelte';
  import Face from './stage/Face.svelte';
  import { sha256 } from '../web/codec';
  import { processorInput } from '../core/cells/events';
  import { throughPiece } from '../core/cells/hands';
  import { instrumentOf, instrumentText } from '../core/cells/through';
  import { cellsTargets, defaultInput, isCellsProcessor, midiOf, processed, scores } from './auditions.svelte';
  import { cells } from './cells.svelte';
  import { hands } from './hands.svelte';
  import TargetPicker from './TargetPicker.svelte';
  import { pageNamed } from './remotes.svelte';
  import { route } from './route.svelte';
  import { keep } from './changes.svelte';
  import { now, session } from './session.svelte';
  import ScoreView from './ScoreView.svelte';
  import UseInPlay from './stage/UseInPlay.svelte';
  import { PickButton } from '../ui/pick';
  import { listPick, pageChoice } from './pick.svelte';
  import Icon from './Icon.svelte';
  import GroupFace from './stage/GroupFace.svelte';

  let { page }: { page: ItemPage } = $props();

  const engine = $derived(eventEngineOf(page.engine));
  /** Its parameters turned here and not yet kept on its page: a knob's while a hand is on it. */
  let turned = $state<{ readonly for: string; readonly values: Record<string, YamlValue> }>({ for: '', values: {} });
  const values = $derived(engine ? { ...parametersOf(engine, page.meta), ...(turned.for === page.name ? turned.values : {}) } : {});
  const face = $derived(engine ? eventFace(engine, values) : undefined);
  const inCells = $derived(isCellsProcessor(page));
  const inputs = $derived(scores());
  // what it runs over, picked in the window (decision 191 step 4)
  const overPick = $derived(
    listPick(
      'over',
      'A score it runs over',
      inputs.map((x) => pageChoice(x, 'score')),
    ),
  );
  let chosen = $state<{ readonly for: string; readonly over: string } | undefined>();
  // what it runs over: chosen here, else what its page keeps as its audition (decision 190 step 4), else the first score
  const input = $derived((chosen?.for === page.name ? chosen.over : undefined) ?? auditionOf(page.meta)?.over ?? defaultInput()?.name);
  /** A score chosen to run it over, kept on its page as its audition's `over` at once, as its parameters are (an Undo). */
  function runOver(name: string) {
    if (!name) return;
    chosen = { for: page.name, over: name };
    const was = auditionOf(page.meta);
    if (was?.over === name) return;
    const yaml = auditionYaml({ ...was, over: name });
    void editPage('Keeping what it runs over…', page, (t) => withKey(t, 'audition', yaml), `${page.title} runs over ${pageNamed(name)?.title ?? name} as it opens.`);
  }
  let result = $state.raw<{ for: string; file: MidiFile; bytes: Uint8Array } | null>(null);
  /** The score it runs over, as the stage plays it: its bytes, and each pitched part through this processor. */
  let over = $state.raw<{ for: string; bytes: Uint8Array; seed: Performance } | null>(null);
  /** The part whose Input cell chooses the score (its first voiced). */
  const firstPart = $derived(over?.seed.voicings[0]?.part);
  /** What it is set to on the stage below, not kept on its page: what it plays there is what is drawn, counted and saved. */
  let setTo = $state.raw<{ for: string; values: FeatureValues } | undefined>();
  let problem = $state('');
  /** A processor in cells: what it plays over and the fragment its keys go through, read off its text. */
  let read = $state.raw<{ for: string; over: 'score' | 'notes' | 'keys' | undefined; fragment: string | undefined; voiced: boolean; scoreOnly: boolean } | null>(null);
  const keys = $derived(inCells && read?.for === page.name && read.over === 'keys');
  /** Whether its keys can play through it (#272): its own piece over `&in` or `&held` with a voice to play on, or a fragment. */
  const playable = $derived(inCells && read?.for === page.name && !!read.over && (read.voiced || !!read.fragment));
  const pitched = $derived(playable ? cellsTargets().filter((t) => t.role === 'pitched') : []);

  $effect(() => {
    const p = page;
    let gone = false;
    if (!isCellsProcessor(p)) return;
    void cells.textOf(p).then((md) => {
      if (gone) return;
      const text = instrumentText(md);
      read = {
        for: p.name,
        over: text === undefined ? undefined : processorInput(text),
        fragment: instrumentOf(md),
        voiced: text !== undefined && throughPiece(text, '') !== null,
        // (one over a score's notes, or a chord struck at each change of a harmony: a score's, never the keys')
        scoreOnly: text !== undefined && (processorInput(text) === 'notes' || / on=&in\b/.test(text)),
      };
    });
    return () => (gone = true);
  });

  /** Whether its stage stands below: then its keys play through it there, on the voice chosen in its Voices row. */
  const staged = $derived(!!(result && over && over.for === result.for));
  /** An instrument of cells played by hand through this processor, with no stage here: chosen there, and gone to. */
  function playOn(instrument: string) {
    if (!playable) return;
    hands.choose(instrument, page.name);
    route.go('instruments', instrument);
  }

  $effect(() => {
    const name = input;
    const p = page;
    let gone = false;
    problem = '';
    if (!name) return;
    const from = pageNamed(name);
    if (!from || from.kind !== 'score') return;
    void fileOf(from as ItemPage).then((bytes) => {
      const m = readMidi(bytes);
      if (gone || 'problem' in m) return;
      const parts = scorePartsOf(m);
      const seed = parts.filter((x) => !x.drums).reduce((q, x) => withEvents(q, x.id, [p.name]), defaultPerformance(parts));
      over = { for: `${p.name} ${name}`, bytes, seed };
    });
    const here = setTo?.for === `${p.name} ${name}` ? setTo.values : undefined;
    // (a knob turned: once it rests)
    void new Promise((r) => setTimeout(r, here ? 250 : 0))
      .then(() => (gone ? undefined : midiOf(from as ItemPage).then((m) => processed(p, m, here))))
      .then((file) => {
        if (gone || !file) return;
        const bytes = writeMidi({ ppq: file.ppq, name: p.title, micros: file.tempos[0]?.micros, meter: file.meters[0], notes: file.notes, end: file.end });
        result = { for: `${p.name} ${name}`, file, bytes };
      })
      .catch((e: unknown) => !gone && (problem = e instanceof Error ? e.message : String(e)));
    return () => (gone = true);
  });

  // its parameters as its face sets them (the one stage, step 1): kept on its page as its `parameters`, with an Undo; a
  // knob's once the hand lets go, a choice, a flag or its steps at once; the score run through it again as kept
  function turn(name: string, value: YamlValue) {
    turned = { for: page.name, values: { ...(turned.for === page.name ? turned.values : {}), [name]: value } };
  }
  /** How long a knob turned by keys rests before it is kept, in ms. */
  const REST_MS = 700;
  let resting: ReturnType<typeof setTimeout> | undefined;
  const keepSoon = (name: string) => {
    clearTimeout(resting);
    resting = setTimeout(() => keepParameters(sayOf(name)), REST_MS);
  };
  $effect(() => () => clearTimeout(resting));
  function keepParameters(said: string) {
    clearTimeout(resting);
    const e = engine;
    const p = page;
    if (!e || turned.for !== p.name || !Object.keys(turned.values).length) return;
    const all = { ...parametersOf(e, p.meta), ...turned.values };
    // (only what differs from the engine's defaults is written, so a page keeps its own values and no more)
    const own = Object.fromEntries(e.parameters.flatMap((x) => (JSON.stringify(all[x.name]) === JSON.stringify(x.default) ? [] : [[x.name, all[x.name]!]])));
    void editPage('Saving…', p, (t) => withKey(t, 'parameters', Object.keys(own).length ? own : undefined), `${p.title}: ${said}.`).finally(() => {
      if (turned.for === p.name) turned = { for: '', values: {} };
    });
  }
  // a group's page (decision 193): its split, its parts and its Merge changed on its face, kept once the hand rests
  let held = $state.raw<{ readonly for: string; readonly group: EventGroup } | undefined>();
  const group = $derived(engine?.id !== 'arrange' ? undefined : held?.for === page.name ? held.group : groupOfPage(page.meta));
  let groupResting: ReturnType<typeof setTimeout> | undefined;
  /** The keys the score it runs over plays, for its keyboard. */
  const played = $derived.by((): readonly [number, number] => {
    const keys = result?.file.notes.map((n) => n.key) ?? [];
    return keys.length ? [Math.min(...keys), Math.max(...keys)] : [48, 71];
  });
  function setGroup(g: EventGroup) {
    const p = page;
    held = { for: p.name, group: g };
    clearTimeout(groupResting);
    groupResting = setTimeout(() => {
      const own = groupPage(g);
      void editPage(
        'Saving…',
        p,
        (t) => {
          let text = t;
          for (const [k, v] of Object.entries(own)) {
            const next = withKey(text, k, v);
            if ('problem' in next) return next;
            text = next.text;
          }
          return { text };
        },
        `${p.title}: its parts changed.`,
      ).finally(() => {
        if (held?.group === g) held = undefined;
      });
    }, REST_MS);
  }
  const sayOf = (name: string): string => {
    const p = face?.params.find((x) => x.name === name);
    return p ? `${p.label} ${typeof p.value === 'boolean' ? (p.value ? 'on' : 'off') : String(p.value)}` : name;
  };

  function save() {
    const r = result;
    const from = input ? pageNamed(input) : undefined;
    if (!r || !from) return;
    void session.task('Saving the result…', async () => {
      const made = await madeScorePages({
        dir: 'scores',
        title: `${page.title} over ${from.title}`,
        bytes: r.bytes,
        sha256,
        source: linkTo(page.name),
        about: `[[${from.name}]] run through [[${page.name}]].`,
        taken: session.taken,
        added: now(),
      });
      if ('problem' in made) throw new Error(made.problem);
      await keep({ say: `Saved ${made.name}.`, write: made.files });
      route.go('scores', made.name);
    });
  }
</script>

{#if engine || inCells}
  <section class="processor">
    {#if inCells}
      {#if keys}
        <p class="soft">
          Written in cells over the keys held, <code>&amp;held</code>: an instrument of cells played by hand plays through it. Cross it between a keyboard and an instrument in a
          setup's patch, or play it here on one of yours. Over a score, the score's chords are the keys held.
        </p>
      {:else}
        <p class="soft">
          Written in cells: its piece plays over a stand-in <code>&amp;in</code>, and the score chosen takes its place, run in cells' worker. Played by hand on an instrument of
          yours, the keys held are its <code>&amp;in</code>.
        </p>
      {/if}
      {#if read?.for === page.name && read.scoreOnly}<p class="soft">It plays over a score, not over the keys held: run a score through it below.</p>
      {:else if read?.for === page.name && read.over && !playable}<p class="warn">
          Its piece has no voice to play its notes on (a line like <code>&amp;lead s=saw loop=C4</code>), nor a fragment to pass the keys through.
        </p>{/if}
      <!-- with its stage below, played by hand there: its keys through it, on the voice its Voices row chooses -->
      {#if !staged && pitched.length}
        <TargetPicker targets={pitched} label="Play it on" withOutput={false} onchoose={(t) => playOn(t.id)} />
      {:else if !staged && playable}
        <p class="soft">No instrument of cells to play it on: add one, or add the seed (in the palette, Ctrl K).</p>
      {/if}
    {:else if engine}
      <p class="soft">
        {engine.label}: {engine.about}
        {#if group}Put in a play it is a group of that play’s own, its parts changed there from then on.{:else if engine.piece}It plays as the cells piece its parameters write, in
          cells' worker; <em>Write it in cells</em> makes that piece a page to change.{:else}It runs here, note for note: over a score as over the keys, and in a setup's chain
          between them and an instrument or a device.{/if}
      </p>
      {#if group}
        <GroupFace {group} label={page.title} range={played} onchange={setGroup} />
      {:else if face}
        <Face
          {face}
          label={page.title}
          onchange={(name, v) => {
            turn(name, v);
            // (a knob is kept once the hand lets go, or turned by keys once they rest; a choice or a flag at once)
            if (face.params.find((x) => x.name === name)?.domain.kind !== 'range') keepParameters(sayOf(name));
            else keepSoon(name);
          }}
          onlift={(name) => keepParameters(sayOf(name))}
          onsteps={(steps, accents) => {
            turn('steps', steps);
            turn('accents', accents);
            keepParameters('its steps changed');
          }}
        />
      {/if}
    {/if}
    {#snippet overButton()}
      <PickButton
        chosen={overPick.titleOf(input, 'Choose a score')}
        label="Over"
        class="ghost small"
        scope={overPick.scope}
        search={overPick.search}
        onpick={(r) => runOver(overPick.valueOf(r))}
      />
    {/snippet}
    {#snippet overIn(p: ScorePart)}
      <!-- what plays into it, chosen in its ministage's Input row (decision 190 step 3) -->
      {#if p.id === firstPart}{@render overButton()}{:else}<span class="soft small">{p.notes} notes</span>{/if}
    {/snippet}
    <div class="controls">
      {#if !staged}<span class="over-label">Over {@render overButton()}</span>{/if}
      <button type="button" disabled={!result || !!session.busy} onclick={save}><Icon name="plus" />Save as a score</button>
      <UseInPlay subject={{ kind: 'events', name: page.name }} />
    </div>
    {#if !inputs.length}<p class="soft">No score to run it over: import a MIDI file, or add the seed (in the palette, Ctrl K).</p>{/if}
    {#if problem}<p class="warn">{problem}</p>{/if}
    {#if staged && result && over}
      {#key result.for}<ScoreView
          bytes={over.bytes}
          heard={result.bytes}
          seed={over.seed}
          subject={page.name}
          mini
          input={overIn}
          onset={(values) => (setTo = values && result ? { for: result.for, values } : undefined)}
          title={`${page.title}, over ${pageNamed(result.for.slice(page.name.length + 1))?.title ?? 'a score'}`}
          key={`processor:${page.name}`}
        />{/key}
    {/if}
  </section>
{/if}

<style>
  .processor {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .soft {
    color: var(--soft);
    margin: 0;
  }
  .warn {
    color: var(--warn);
    margin: 0;
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    align-items: center;
  }
  .over-label {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
</style>
