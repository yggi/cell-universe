<script lang="ts">
  // A device's face as it stands (decision 047), drawn from its driver's data (`RemoteControl.face`) by cell-ui's
  // `DeviceFace` (its decision 016): this app gives it a part as a webmidi panel, played and followed as any is, and the
  // screen line a driver may write (`Screen`; without one the face says the choice and what it plays). The parts of
  // every choice stay alive in the remote control, so a track or a group not shown still follows the device; leaving
  // one releases what it holds, as the device does. The choice is the device's page's (`chosen`), so a driver's cards,
  // its editors and the device itself (when it says so) may make it too.
  import { DeviceFace } from '@yggi/cell-ui/ui';
  import type { Panel, PanelRuntime } from '@yggi/webmidi/panels';
  import { PanelView } from '@yggi/webmidi/ui/panels';
  import type { Component } from 'svelte';
  import { partsOf, type DeviceFace as Face, type DevicePage } from '../../core';
  import { chosen } from './chosen.svelte';
  import type { ScreenProps } from './face';

  let {
    page,
    face,
    channels,
    runtimes,
    onsend,
    Screen,
  }: {
    page: DevicePage;
    face: Face;
    channels: Readonly<Record<string, number>>;
    runtimes: Readonly<Record<string, PanelRuntime>>;
    onsend: (data: readonly number[]) => void;
    Screen?: Component<ScreenProps>;
  } = $props();

  function onchange(id: string, left: string): void {
    // what the choice left holds is released, as the device does
    for (const name of partsOf(face, left)) runtimes[name]?.silence().forEach(onsend);
    chosen.set(page, id);
  }
</script>

{#snippet part(name: string, _panel: Panel)}
  {#if runtimes[name]}<PanelView runtime={runtimes[name]} bar={false} {onsend} />{/if}
{/snippet}

{#snippet screen(choice: { readonly id: string })}
  {#if Screen}<Screen {page} {face} {channels} choice={choice.id} {runtimes} />{/if}
{/snippet}

<DeviceFace {face} value={chosen.of(page, face.chosen)} {onchange} {part} screen={Screen ? screen : undefined} />
