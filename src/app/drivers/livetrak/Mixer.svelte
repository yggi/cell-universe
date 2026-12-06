<script lang="ts">
  // The L6max's mixer on its device's page (decisions 055 and 056): its strips as heard, each unknown until it moves on
  // the mixer or is set here; a control set here sends its control change, asked first when it was never heard, since
  // what it is now can't be set back; the heard values kept as a preset page, all of them or some strips; a scene on
  // the mixer recalled by its program change, asked first.
  import {
    L6MAX_CONTROLS,
    L6MAX_ENGINE,
    L6MAX_MIXER,
    L6MAX_SCENES,
    controlById,
    freeName,
    presetFrontmatter,
    presetOf,
    presetValues,
    slug,
    writePage,
    type DevicePage,
    type ItemPage,
    type MixerPart,
  } from '../../../core';
  import { devices } from '../../devices.svelte';
  import { keepChannels } from '../channels';
  import { route } from '../../route.svelte';
  import { now, session } from '../../session.svelte';
  import { keep as keepChange } from '../../changes.svelte';
  import { mixerChannel, mixers } from './mixer.svelte';
  import Strips from './Strips.svelte';

  let { page }: { page: DevicePage } = $props();
  let channel = $state(1);
  $effect.pre(() => {
    channel = mixerChannel(page);
  });
  const online = $derived(!!devices.foundFor(page));
  $effect(() => (online ? mixers.follow(page, channel) : undefined));
  const mix = $derived(mixers.of(page));
  const heard = $derived(Object.keys(mix.values).length);

  // a control moved here: sent, or held while the person is asked about an unheard one
  let pending = $state<Record<string, number> | null>(null);
  function set(id: string, value: number) {
    const unheard = mix.values[id] === undefined;
    if (pending || (unheard && !mixers.mayOverwrite(page))) {
      pending = { ...(pending ?? {}), [id]: value };
      return;
    }
    mixers.send(page, { [id]: value }, channel);
  }
  function answer(yes: boolean, always = false) {
    const values = pending;
    pending = null;
    if (!yes || !values) return;
    mixers.allow(page, always);
    mixers.send(page, values, channel);
  }
  const asking = $derived(pending ? Object.keys(pending).map((id) => controlById(id)?.name ?? id) : []);

  // keeping what is heard as a preset: the strips chosen, and the mixer's own
  const PARTS: readonly { id: MixerPart; label: string }[] = [
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ id: `ch-${n}` as MixerPart, label: `CH ${n}` })),
    { id: 'mixer', label: 'Effect' },
  ];
  let parts = $state<MixerPart[]>(PARTS.map((p) => p.id));
  let title = $state('');
  const keeping = $derived(presetOf(mix, parts));
  const keepCount = $derived(Object.keys(keeping).length);
  // the presets in the library, this device's first: each opened, or sent
  const mine = (p: ItemPage) => !!p.source && 'page' in p.source && p.source.page === page.name;
  const presets = $derived(
    [...(session.library?.pages.values() ?? [])]
      .filter((p): p is ItemPage => p.kind === 'processor' && (p as ItemPage).engine === L6MAX_ENGINE)
      .sort((a, b) => Number(mine(b)) - Number(mine(a)) || a.title.localeCompare(b.title)),
  );

  function keep() {
    const name = title.trim() || `${page.title} preset`;
    void session.task('Keeping a preset…', async () => {
      const taken = (n: string) => !!session.library?.pages.has(n);
      const at = freeName(`processors/${slug(name, 'preset')}`, taken);
      await keepChange({
        say: `Kept ${keepCount} controls as ${name}.`,
        write: [
          { path: `${at}.md`, data: writePage({ frontmatter: presetFrontmatter(name, now(), keeping, page.name), body: `\nWhat ${page.title}'s mixer was heard set to.\n` }) },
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
      {:else if !heard}Listening: move a fader or a knob on the L6max and it shows here; the mixer can't be asked where they stand.
      {:else}Heard {heard} of {L6MAX_CONTROLS.length} controls; the rest show once moved.{/if}
    </span>
    {#if mix.scene !== undefined}<span class="scene">Scene {L6MAX_SCENES[mix.scene]?.label ?? mix.scene + 1}</span>{/if}
    <label class="small">
      Channel <select
        bind:value={channel}
        onchange={() => {
          keepChannels(page, { [L6MAX_MIXER.id]: channel });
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
        {asking.join(', ')}
        {asking.length === 1 ? "hasn't" : "haven't"} been heard from the mixer: what {asking.length === 1 ? 'it is' : 'they are'} set to now can't be set back from here.
      </p>
      <div class="answers">
        <button type="button" class="primary" onclick={() => answer(true)}>Send</button>
        <button type="button" onclick={() => answer(true, true)}>Send, and don’t ask again</button>
        <button type="button" onclick={() => answer(false)}>Don’t send</button>
      </div>
    </div>
  {/if}

  <Strips values={mix.values} onset={online ? set : undefined} />

  {#if online}
    <div class="scenes">
      <span class="small soft">Recall a scene on the mixer:</span>
      {#each L6MAX_SCENES as s (s.label)}
        <button
          type="button"
          class="ghost"
          disabled={s.program === undefined}
          title={s.program === undefined ? "Zoom's MIDI chart gives Program Change 0–2 for its scenes: D's number isn't stated" : `Program Change ${s.program}`}
          onclick={() => s.program !== undefined && mixers.recall(page, s.program, s.label)}
        >
          {s.label}
        </button>
      {/each}
      {#if mixers.quiet}<button type="button" class="ghost small" onclick={() => mixers.askAgain()}>Ask again before sending</button>{/if}
    </div>
  {/if}

  <form class="keep" onsubmit={(e) => (e.preventDefault(), keep())}>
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
        {@const values = presetValues(p.meta)}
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
  .answers,
  .scenes,
  .keep {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    flex-wrap: wrap;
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
