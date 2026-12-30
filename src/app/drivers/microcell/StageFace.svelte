<script lang="ts">
  // What a channel's node brings to its face on its Stage beside its choice (decision 200): its processor's sequence, drawn on
  // and sent as the hand lets go, or its instrument's own knobs, whatever piece of cells it is.
  import type { DevicePage, NodeAt } from '../../../core';
  import type { FaceParam } from '../../../core/perform/face';
  import Face from '../../stage/Face.svelte';
  import SequenceFace from '../../stage/SequenceFace.svelte';
  import { devices } from '../../devices.svelte';
  import { stepRecording } from '../../step-recording.svelte';
  import { channelCells } from './channels-cells.svelte';
  import { channelAt } from './stage-nodes';

  let { page, at }: { page: DevicePage; at: NodeAt } = $props();
  const channel = $derived(channelAt(page, at));
  const processor = $derived(channel === undefined || at.node !== 'processors' ? undefined : channelCells.processor(page, channel));
  const sequence = $derived(processor?.sequence);
  const playing = $derived(channel === undefined || at.node !== 'voices' ? undefined : channelCells.playing(page, channel));
  // Its steps written by keys (decision 204): any keyboard's here, the device's own pins and this computer's, and those
  // under the steps. They are not played on into the channel, where they would start its pattern or move it.
  const steps = $derived(channel === undefined ? undefined : `${page.name}#${channel}`);
  const written = (key: number, velocity: number) => {
    const writes = steps === undefined ? undefined : stepRecording.at(steps);
    if (velocity) writes?.strike(key, velocity);
    else writes?.letGo(key);
  };
  $effect(() => {
    if (steps === undefined || stepRecording.id !== steps) return;
    void devices.midi;
    return devices.tap((m) => {
      const [status = 0, key = 0, velocity = 0] = m.data;
      const kind = status & 0xf0;
      if (m.dir === 'rx' && (kind === 0x90 || kind === 0x80)) written(key, kind === 0x90 ? velocity : 0);
    });
  });
  const share = (k: { readonly name: string; readonly value: number }): FaceParam => ({
    name: k.name,
    label: k.name,
    domain: { kind: 'range', lo: 0, hi: 1, step: 0.01 },
    value: k.value / 16383,
  });
</script>

{#if channel !== undefined}
  {#if sequence}
    <SequenceFace
      {sequence}
      at={channelCells.step(page, channel)}
      label="Channel {channel}"
      record={{ id: steps!, place: () => channelCells.place(page, channel, performance.now()), onkey: written, unheard: true }}
      ondraw={(drawn) => channelCells.draw(page, channel, drawn)}
      onlift={() => void channelCells.lift(page, channel)}
      ontake={(got) => channelCells.take(page, channel, got)}
    />
  {:else if processor?.problem}<p class="soft small">Its steps aren’t shown: {processor.problem}.</p>
  {:else if at.node === 'processors' && !channelCells.off(page, channel)}<p class="soft small">Reading its sequence…</p>{/if}
  {#if playing?.knobs.length}
    <Face
      face={{ params: playing.knobs.map(share) }}
      label="Channel {channel}"
      onchange={(name, x) => {
        const k = playing.knobs.find((y) => y.name === name);
        if (k) channelCells.turn(page, channel, k, Number(x));
      }}
    />
  {/if}
{/if}
