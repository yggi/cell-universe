<script lang="ts">
  // This computer's Use › Keys (decision 150): its keys with the voice they play chosen beside them, its engines' voices
  // first (cells' instruments, `hostVoices`), the devices' after, or passed on as the setup's patch crosses them
  // (decision 106), as the MIDI tab's keys are. An instrument of cells is played by hand on its live shell (`hands`), a
  // device's voice sent its notes on its channel. The browser's synth plays scores alone: it has no note held by hand.
  import { Keys } from '@yggi/webmidi/ui/panels';
  import { hands } from '../hands.svelte';
  import { patchbay } from '../patch.svelte';
  import { grouped, hostVoices, targets, type AuditionTarget } from '../targets.svelte';
  import Section from '../../ui/Section.svelte';

  const HANDS = 'computer#keys';
  /** What its keys can play by hand: a cells instrument, or a device's voice it can reach; its own first. */
  const playable = $derived.by(() => {
    const all = targets().filter((t) => t.role !== 'passed' && (t.cells || (t.kind === 'midi' && t.channel && t.output?.())));
    const own = hostVoices(all);
    return [...own, ...all.filter((t) => !own.includes(t))];
  });
  let id = $state('');
  const target = $derived<AuditionTarget | undefined>(playable.find((t) => t.id === id));

  const struck = new Map<number, (data: readonly number[]) => void>();
  function strike(note: number, velocity: number) {
    const t = target;
    const send = !t
      ? (data: readonly number[]) => patchbay.keys(data)
      : t.cells
        ? (data: readonly number[]) => hands.send(HANDS, t, data, undefined)
        : (data: readonly number[]) => t.output?.()?.send([(data[0]! & 0xf0) | (t.channel! - 1), data[1]!, data[2]!]);
    struck.set(note, send);
    send([0x90, note, Math.max(1, Math.min(127, velocity))]);
  }
  function unstrike(note: number) {
    struck.get(note)?.([0x80, note, 0]);
    struck.delete(note);
  }
  // (a voice chosen anew, or the page gone: what was held let go, its shell closed)
  $effect(() => {
    void id;
    return () => {
      [...struck.keys()].forEach(unstrike);
      hands.close(HANDS);
    };
  });
</script>

<div class="keys-page">
  <Section title="Keys" level={3}>
    <label class="line">
      <span class="soft">They play</span>
      <select bind:value={id} aria-label="What this computer's keys play">
        <option value="">what the patch crosses them to</option>
        {#each grouped(playable) as g (g.group)}
          <optgroup label={g.group}>
            {#each g.targets as t (t.id)}<option value={t.id}>{t.label}</option>{/each}
          </optgroup>
        {/each}
      </select>
    </label>
    <div class="keys">
      <Keys low={48} high={72} label="This computer's keys" onstrike={strike} onunstrike={unstrike} />
    </div>
    <p class="soft">
      {#if target}
        {target.about ?? (target.cells ? `${target.label}, rendered here and heard on its output.` : `${target.group}'s ${target.label}, on channel ${target.channel}.`)}
      {:else if patchbay.keysCrossed()}
        Played into the devices the patch crosses them to, with the mouse or a finger.
      {:else}
        The patch crosses them to nothing: choose a voice, or cross Keys to a device in a setup's patch.
      {/if}
    </p>
    {#if hands.problem && target?.cells}<p class="warn">{hands.problem}</p>{/if}
  </Section>
</div>

<style>
  .keys-page {
    overflow: auto;
    min-height: 0;
  }
  .line {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    margin: 0 0 0.6rem;
  }
  .keys {
    --wm-keys-height: 7rem;
  }
  .soft {
    color: var(--soft);
    font-size: 0.85em;
  }
</style>
