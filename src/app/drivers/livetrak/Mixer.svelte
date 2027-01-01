<script lang="ts">
  // A LiveTrak's mixer on its device's page (decisions 055 and 056): its strips as heard, each unknown until it moves on
  // the mixer or is set here; a control set here sends its control change as far as the person's allowance goes (decision
  // 067: a parameter, at once by default; asked here where the allowance says); the heard values kept as a preset page,
  // all of them or some strips; a scene on the mixer recalled by its program change.
  import {
    givenBy,
    isMixerPreset,
    mixerOfPreset,
    presetDevice,
    LIVETRAK_MIXER,
    freeName,
    freeTitle,
    MIXER_PRESET_TAG,
    presetLayer,
    slug,
    writePage,
    type DevicePage,
    type LibraryPage,
    type MixerPart,
    type Impact,
    IMPACT_WORDS,
    mostOf,
  } from '../../../core';
  import { verdictFor } from '../../impacts.svelte';
  import { notify } from '../../notify.svelte';
  import { devices } from '../../devices.svelte';
  import { keepChannels } from '../channels';
  import { route } from '../../route.svelte';
  import { now, session } from '../../session.svelte';
  import { keep as keepChange } from '../../changes.svelte';
  import { mapOf, mixerChannel, mixers } from './mixer.svelte';
  import Strips from './Strips.svelte';

  let { page }: { page: DevicePage } = $props();
  let channel = $state(1);
  $effect.pre(() => {
    channel = mixerChannel(page);
  });
  const online = $derived(!!devices.foundFor(page));
  const map = $derived(mapOf(page));
  const mix = $derived(mixers.of(page));
  const heard = $derived(Object.keys(mix.values).length);

  // a control moved here: sent, held while the person is asked where their allowance says so (once a visit), or refused
  let pending = $state<Record<string, number> | null>(null);
  let pendingImpact = $state<Impact>('parameter');
  let askedHere = $state(false);
  function set(id: string, value: number) {
    if (pending) {
      pending = { ...pending, [id]: value };
      return;
    }
    const impact = mostOf(map.setMessages({ [id]: value }, channel).map((m) => devices.impactOf(page, m).impact));
    const verdict = verdictFor('person', impact);
    if (verdict === 'never') return notify(`Not sent: ${IMPACT_WORDS[impact].label.toLowerCase()} is past what Settings → Acting on devices allows you here.`, 'warn');
    if (verdict === 'ask' && !askedHere) {
      pendingImpact = impact;
      pending = { [id]: value };
      return;
    }
    mixers.send(page, { [id]: value }, channel, verdict === 'ask');
  }
  function answer(yes: boolean) {
    const values = pending;
    pending = null;
    if (!yes || !values) return;
    askedHere = true;
    mixers.send(page, values, channel, true);
  }
  const asking = $derived(pending ? Object.keys(pending).map((id) => map.control(id)?.name ?? id) : []);

  // keeping what is heard as a preset: the strips chosen, and the mixer's own
  const PARTS: readonly { id: MixerPart; label: string }[] = $derived([
    ...map.strips.map((n) => ({ id: `ch-${n}` as MixerPart, label: `CH ${n}` })),
    { id: 'mixer', label: 'Effect' },
  ]);
  // svelte-ignore state_referenced_locally
  let parts = $state<MixerPart[]>(PARTS.map((p) => p.id));
  let title = $state('');
  const keeping = $derived(map.presetOf(mix, parts));
  const keepCount = $derived(Object.keys(keeping).length);
  // the presets in the library for its model, this device's first: each opened, or sent
  const mine = (p: LibraryPage) => presetDevice(p) === page.name;
  const presets = $derived(
    [...(session.library?.pages.values() ?? [])]
      .filter((p) => isMixerPreset(p) && mixerOfPreset(p, (n) => session.library?.pages.get(n)) === map)
      .sort((a, b) => Number(mine(b)) - Number(mine(a)) || a.title.localeCompare(b.title)),
  );

  function keep() {
    const name = freeTitle(title.trim() || `${page.title} preset`, 'processors/', session.library?.pages.values() ?? []);
    void session.task('Keeping a preset…', async () => {
      const taken = (n: string) => !!session.library?.pages.has(n);
      const at = freeName(`processors/${slug(name, 'preset')}`, taken);
      await keepChange({
        say: `Kept ${keepCount} controls as ${name}.`,
        creates: [`${at}.md`],
        write: [
          {
            path: `${at}.md`,
            data: writePage({
              frontmatter: session.layered
                ? presetLayer({ title: name, added: now(), tags: [MIXER_PRESET_TAG, page.driver], device: page.name, values: keeping })
                : map.presetFrontmatter(name, now(), keeping, page.name),
              body: `\nWhat ${page.title}'s mixer was heard set to.\n`,
            }),
          },
        ],
      });
      title = '';
      route.go('processors', at);
    });
  }
</script>

<section class="mixer" aria-label="{page.title}'s mixer">
  <p class="head">
    <span class="soft small">
      {#if !online}Not plugged in: what was heard this visit stands below.
      {:else if !heard}Listening: move a fader or a knob on it and it shows here; the mixer can't be asked where they stand.
      {:else}Heard {heard} of {map.controls.length} controls; the rest show once moved.{/if}
    </span>
    {#if mix.scene !== undefined}<span class="scene">Scene {map.scenes[mix.scene]?.label ?? mix.scene + 1}</span>{/if}
    <label class="small">
      Channel <select
        bind:value={channel}
        onchange={() => {
          keepChannels(page, { [LIVETRAK_MIXER.id]: channel });
          mixers.forget(page);
        }}
        aria-label="The MIDI channel set in L6 Editor"
      >
        {#each Array.from({ length: 16 }, (_, i) => i + 1) as c (c)}<option value={c}>{c}</option>{/each}
      </select>
    </label>
  </p>

  {#if pending}
    <div class="ask" role="alertdialog" aria-labelledby="mixer-ask" aria-live="assertive">
      <p id="mixer-ask">
        <strong>{IMPACT_WORDS[pendingImpact].label}.</strong>
        {asking.join(', ')}: it {IMPACT_WORDS[pendingImpact].says}. Your allowance asks first (Settings → Acting on devices); a yes holds for this visit.
      </p>
      <div class="answers cell-ui-row">
        <button type="button" class="primary" onclick={() => answer(true)}>Send</button>
        <button type="button" onclick={() => answer(false)}>Don’t send</button>
      </div>
    </div>
  {/if}

  <Strips {map} values={mix.values} onset={online ? set : undefined} />

  {#if online}
    <div class="scenes cell-ui-row">
      <span class="small soft">Recall a scene on the mixer:</span>
      {#each map.scenes as s (s.label)}
        <button
          type="button"
          class="ghost"
          title={s.stated ? `Program Change ${s.program}` : `Program Change ${s.program}: the next after C; Zoom's chart states only A–C (0–2)${s.seen ? `, ${s.seen}` : ''}`}
          onclick={() => mixers.recall(page, s.program, s.label)}
        >
          {s.label}
        </button>
      {/each}
    </div>
  {/if}

  <form class="keep cell-ui-row" onsubmit={(e) => (e.preventDefault(), keep())}>
    <span class="small soft">Keep what is heard as a preset:</span>
    {#each PARTS as p (p.id)}
      <label class="small"><input type="checkbox" value={p.id} bind:group={parts} />{p.label}</label>
    {/each}
    <input bind:value={title} placeholder="its name" aria-label="The preset's name" />
    <button class="primary" disabled={!keepCount}>Keep {keepCount} control{keepCount === 1 ? '' : 's'}</button>
  </form>

  {#if presets.length}
    <ul class="presets" aria-label="Mixer presets">
      {#each presets as p (p.name)}
        {@const values = map.presetValues(givenBy(p.meta, page.name))}
        <li>
          <button type="button" class="link" onclick={() => route.go('processors', p.name)}>{p.title}</button>
          <span class="soft small">{Object.keys(values).length} controls</span>
          {#if online}<button type="button" class="ghost" aria-label="Send {p.title}" onclick={() => mixers.apply(page, values, p.title)}>Send</button>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .head {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    flex-wrap: wrap;
    margin: 0 0 0.75rem;
  }
  .head label {
    margin-left: auto;
  }
  .scene {
    font-family: var(--mono);
    font-size: var(--fs-xs);
    padding: 0.1rem 0.4rem;
    border: 1px solid var(--line-strong);
    border-radius: 4px;
  }
  .ask {
    margin: 0 0 0.75rem;
    padding: 0.6rem 0.75rem;
    border: 1px solid var(--warn);
    border-radius: 6px;
  }
  .ask p {
    margin: 0 0 0.5rem;
  }
  .scenes,
  .keep {
    margin-top: 0.75rem;
  }
  .keep label {
    display: inline-flex;
    gap: 0.2rem;
    align-items: center;
  }
  .keep input:not([type='checkbox']) {
    width: 10rem;
  }
  .presets {
    list-style: none;
    margin: 0.75rem 0 0;
    padding: 0;
    border-top: 1px solid var(--line);
  }
  .presets li {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    min-height: 36px;
    border-bottom: 1px solid var(--line);
  }
  .presets .small {
    margin-right: auto;
  }
  .link {
    background: none;
    border: none;
    padding: 0;
    color: var(--accent);
    cursor: pointer;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
