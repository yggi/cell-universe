<script lang="ts">
  // A soundcheck (decision 097): a device's voice chosen, a range of notes (or its pads), where it is heard as the setup
  // routes it (an interface's input and the track its route enters) or as chosen here; the notes played and measured
  // one by one against the targets in Settings, the run said in words, and the notes kept as recordings and a crate. As
  // decision 158's probe is: its plan a `Fold` (a line of what will play, opened to change it), Play and Keep as `Steps`,
  // and what it found a `Fold`, its verdict and its gist on its line, its notes' table inside.
  import { keyOf, keysOf, NOTE_DEFAULTS, noteName, planProblem, runMs, type SetupPage } from '../core';
  import { devices } from './devices.svelte';
  import { hrefOf, route } from './route.svelte';
  import { session } from './session.svelte';
  import { setups } from './setups.svelte';
  import { namedTracks, soundcheck, voices } from './soundcheck.svelte';
  import ViewHead from './ViewHead.svelte';
  import PickList from './PickList.svelte';
  import Says from './Says.svelte';
  import Verdict from './Verdict.svelte';
  import { Fold, Steps, type Step } from '@yggi/cell-ui/ui';
  import { dbWord } from '@yggi/cell-ui/dsp';

  // the setup it runs in: the page open, if a setup, else what is plugged in now
  const setupPage = $derived.by(() => {
    const p = route.page ? session.library?.pages.get(route.page) : undefined;
    return p?.kind === 'setup' ? (p as SetupPage) : undefined;
  });
  const setup = $derived.by(() => {
    void [devices.found, devices.audio, session.library];
    return setupPage ?? setups.current();
  });
  const list = $derived.by(() => {
    void [devices.found, session.library];
    return voices();
  });
  let voiceId = $state('');
  const voice = $derived(list.find((v) => v.id === voiceId) ?? list[0]);
  const drums = $derived(voice?.role === 'drums');

  let lo = $state(noteName(NOTE_DEFAULTS.lo));
  let hi = $state(noteName(NOTE_DEFAULTS.hi));
  let every = $state<number>(NOTE_DEFAULTS.every);
  let velocity = $state<number>(NOTE_DEFAULTS.velocity);
  let holdMs = $state<number>(NOTE_DEFAULTS.holdMs);
  let tailMs = $state<number>(NOTE_DEFAULTS.tailMs);

  const keys = $derived.by(() => {
    if (drums) return (voice?.voice?.pads ?? []).map((p) => p.key);
    const a = keyOf(lo);
    const b = keyOf(hi);
    return a === undefined || b === undefined ? [] : keysOf(a, b, every);
  });
  const plan = $derived({ keys, velocity, holdMs, tailMs });
  const problem = $derived(planProblem(plan));

  // where it is heard: by the setup, or an interface chosen here
  const hearing = $derived(voice ? soundcheck.hearing(voice, setup) : undefined);
  const inputs = $derived.by(() => {
    void devices.audio;
    return devices.pages().filter((p) => devices.audioFor(p)?.input);
  });
  let inputName = $state('');
  const at = $derived(inputs.find((p) => p.name === inputName) ?? hearing?.device ?? inputs[0]);
  const tracks = $derived(at ? namedTracks(at.driver) : []);
  // '' as the setup routes it (or whole), '*' the whole input, else a track's name
  let track = $state('');

  const seconds = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`);
  const db = dbWord;
  let title = $state('');
  const keepTitle = $derived(title.trim() || (soundcheck.ran ? `${soundcheck.ran.voice.group} ${soundcheck.ran.voice.label}` : 'Sampled'));

  const heard = $derived(soundcheck.results.filter((r) => r.measure.heard).length);
  const planWords = $derived(
    [
      voice ? `${voice.group}: ${voice.label}` : '',
      drums ? `its ${keys.length} pads` : `${lo} to ${hi}, every ${every}`,
      `velocity ${velocity}`,
      `held ${holdMs} ms, ring ${tailMs} ms`,
    ]
      .filter(Boolean)
      .join(' · '),
  );
  const notes = (n: number) => `${n} note${n === 1 ? '' : 's'}`;
  const cannot = $derived(problem || (!at ? 'choose where it is heard' : !session.library ? 'no library is open' : ''));
  const runSteps = $derived<Step[]>([
    {
      id: 'play',
      label: 'Play',
      says: soundcheck.results.length ? `${soundcheck.results.length} played, ${heard} heard` : `${notes(keys.length)}, measured one by one`,
      state: soundcheck.results.length && !soundcheck.running ? 'done' : cannot ? 'later' : 'next',
      why: cannot || undefined,
    },
    {
      id: 'keep',
      label: 'Keep',
      says: soundcheck.kept ? `kept as ${soundcheck.kept}` : heard ? `${notes(heard)} as recordings and a crate` : 'the notes heard as recordings',
      state: soundcheck.kept ? 'done' : heard && !soundcheck.running ? 'next' : 'later',
      why: heard ? undefined : 'play them first',
    },
  ]);
  function step(id: string) {
    if (id === 'play') start();
    else void soundcheck.keep(keepTitle);
  }
  // the plan folds once a run has results, and what it found opens
  let planOpen = $state(!soundcheck.results.length);
  let foundOpen = $state(true);
  const verdict = $derived.by(() => {
    const vs = soundcheck.results.flatMap((r) => r.findings.map((f) => f.verdict));
    return soundcheck.running || !soundcheck.results.length ? undefined : vs.includes('warn') ? 'warn' : vs.includes('look') ? 'look' : 'clear';
  });
  const gist = $derived(
    soundcheck.summary
      ? [
          soundcheck.summary.says[0]?.says ?? 'every note heard, in tune, over a quiet floor',
          soundcheck.summary.says.length > 1 ? `${soundcheck.summary.says.length - 1} more` : '',
        ]
          .filter(Boolean)
          .join(' · ')
      : `${soundcheck.results.length} of ${soundcheck.at?.of ?? soundcheck.results.length} notes`,
  );

  function start() {
    planOpen = false;
    if (!voice || !at) return;
    const routed = at.name === hearing?.device.name && track === '';
    void soundcheck.run({
      voice,
      plan,
      device: at,
      ...(track && track !== '*' ? { track } : {}),
      ...(routed && hearing?.jack ? { jack: hearing.jack } : {}),
      ...(setupPage ? { setup: setupPage } : {}),
    });
  }
</script>

<ViewHead title="Soundcheck" about="A voice played note by note where the setup hears it: each note's level, tuning, silence and hum against the targets in Settings.">
  {#if setupPage}in <a href={hrefOf('setups', setupPage.name)}>{setupPage.title}</a>{:else}<span class="soft">what is plugged in now</span>{/if}
</ViewHead>

{#if !list.length}
  <p class="soft">No device with voices is plugged in on MIDI: plug one in and add it on the Devices view.</p>
{:else}
  <div class="run">
    <Fold title="Plan" label="Its plan" bind:open={planOpen}>
      {#snippet facts()}{planWords}{/snippet}
      {#snippet status()}<span class="soft small" title={problem || hearing?.says}>
          {#if problem}{problem}{:else}{seconds(runMs(plan))}{/if}{#if hearing}
            · {hearing.says}{:else if voice}
            · no route of the setup reaches an input from {voice.group}: choose where it is heard{/if}
        </span>{/snippet}
      <form class="plan cell-ui-row" onsubmit={(e) => (e.preventDefault(), start())}>
        <span class="as-label">
          Voice
          <PickList
            scope="voice"
            label="Voice"
            disabled={soundcheck.running}
            value={voice?.id}
            none="no voice"
            choices={list.map((v) => ({ value: v.id, title: `${v.group}: ${v.label}`, group: v.group, kind: 'voice' as const }))}
            onchoose={(v) => (voiceId = v)}
          />
        </span>
        {#if drums}
          <span class="soft">its {keys.length} pads, one by one</span>
        {:else}
          <label>From <input class="note" bind:value={lo} disabled={soundcheck.running} aria-invalid={keyOf(lo) === undefined} /></label>
          <label>to <input class="note" bind:value={hi} disabled={soundcheck.running} aria-invalid={keyOf(hi) === undefined} /></label>
          <label>every <input type="number" min="1" max="12" bind:value={every} disabled={soundcheck.running} /> semitones</label>
        {/if}
        <label>Velocity <input type="number" min="1" max="127" bind:value={velocity} disabled={soundcheck.running} /></label>
        <label>Held <input type="number" min="50" max="10000" step="50" bind:value={holdMs} disabled={soundcheck.running} /> ms</label>
        <label>Ring <input type="number" min="0" max="10000" step="50" bind:value={tailMs} disabled={soundcheck.running} /> ms</label>
      </form>
      <div class="plan cell-ui-row">
        <label>
          Heard on
          <select bind:value={inputName} disabled={soundcheck.running}>
            <option value="">{hearing ? `as routed: ${hearing.device.title}` : 'choose an input'}</option>
            {#each inputs as p (p.name)}<option value={p.name}>{p.title}</option>{/each}
          </select>
        </label>
        <label>
          Track
          <select bind:value={track} disabled={soundcheck.running}>
            <option value="">{hearing?.jack && at?.name === hearing.device.name ? `as routed (${hearing.jack})` : 'the whole input'}</option>
            <option value="*">the whole input</option>
            {#each tracks as t (t.name)}<option value={t.name}>{t.name}</option>{/each}
          </select>
        </label>
      </div>
    </Fold>

    <Steps label="Its steps" steps={runSteps} busy={soundcheck.running || session.busy} onstep={step}>
      {#snippet end()}
        {#if soundcheck.running}
          <button type="button" onclick={() => soundcheck.stop()}>Stop</button>
          {#if soundcheck.at}<span class="num">{noteName(soundcheck.at.key)} · {soundcheck.at.n} of {soundcheck.at.of}</span>{/if}
        {:else if heard}
          <label class="title">Kept as <input bind:value={title} placeholder={keepTitle} aria-label="The crate's title" /></label>
          <span class="soft small">each note heard a recording, and a crate of them</span>
        {:else}
          <span class="soft small">Each note is measured against the targets in Settings; the notes heard can then be kept as recordings.</span>
        {/if}
      {/snippet}
    </Steps>
    {#if soundcheck.error}<p class="warn" role="alert">{soundcheck.error}</p>{/if}

    {#if soundcheck.results.length}
      <section class="found" aria-label="What it found">
        <h2 class="label">{soundcheck.summary ? 'What it found' : 'What it hears, note by note'}</h2>
        <Fold title={soundcheck.ran?.voice.label ?? 'The run'} sub="on {soundcheck.ran?.heard}" bind:open={foundOpen}>
          {#snippet status()}{#if verdict}<Verdict {verdict} />{/if}{/snippet}
          {#snippet facts()}{gist}{/snippet}
          {#if soundcheck.summary}
            {#if soundcheck.summary.says.length}
              <Says lines={soundcheck.summary.says} />
            {:else}
              <p class="clear">Every note heard, in its window, in tune, over a quiet floor.</p>
            {/if}
          {/if}
          <table>
            <thead><tr><th>Note</th><th>Peak</th><th>Loudness</th><th>Cents</th><th>Silence</th><th>Hum</th><th>Found</th></tr></thead>
            <tbody>
              {#each soundcheck.results as r (r.key)}
                <tr>
                  <td>{noteName(r.key)}</td>
                  <td class="num">{db(r.measure.peakDb)}</td>
                  <td class="num">{db(r.measure.loudnessDb)}</td>
                  <td class="num">{r.measure.cents === undefined ? '—' : `${r.measure.cents > 0 ? '+' : ''}${r.measure.cents.toFixed(0)}`}</td>
                  <td class="num">{db(r.measure.floorDb)}</td>
                  <td class="num">{r.measure.hum ? `${r.measure.hum.hz} Hz +${r.measure.hum.db.toFixed(0)}` : '—'}</td>
                  <td>
                    {#each r.findings as f, i (i)}<span class="finding {f.verdict}">{f.says}</span>{:else}<span class="soft">—</span>{/each}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </Fold>
      </section>
    {/if}
  </div>
{/if}

<style>
  .run {
    display: grid;
    gap: var(--cell-ui-space-4);
    margin-top: var(--cell-ui-space-3);
  }
  .found {
    display: grid;
    gap: var(--cell-ui-space-3);
  }
  .plan {
    --lay-gap: var(--cell-ui-space-3) var(--cell-ui-space-5);
  }
  .title {
    display: flex;
    gap: var(--cell-ui-space-3);
    align-items: center;
  }
  .plan label,
  .plan .as-label {
    display: flex;
    gap: var(--cell-ui-space-3);
    align-items: center;
  }
  input[type='number'] {
    width: 5.5rem;
  }
  .note {
    width: 4rem;
  }
  h2 {
    margin: var(--cell-ui-space-3) 0 0;
  }
  .finding {
    display: block;
  }
  .warn {
    color: var(--warn);
  }
  .look {
    color: var(--look);
  }
  .clear {
    color: var(--ok);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.85rem;
  }
  th,
  td {
    text-align: left;
    padding: 0.3rem 0.5rem;
    border-bottom: 1px solid var(--line);
    vertical-align: top;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
