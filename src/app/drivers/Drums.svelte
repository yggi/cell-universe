<script lang="ts">
  // Where a drum score's drums land on a device (decision 070): a voice of drums chosen, each General MIDI drum on a pad
  // of the person's choosing, as its driver places it, or not played; the pads named by what they were last read to hold,
  // read again where the driver reads them, and the map guessed from their sounds' names. Kept in this browser. A drum is
  // heard where it lands from its row, a note as the remote control plays (decision 020).
  import { GM_DRUMS, driverOf, guessDrums, voicesOf, type DevicePage, type DrumMap, type PadHeld } from '../../core';
  import { devices } from '../devices.svelte';
  import Icon from '../Icon.svelte';
  import { channelsSet } from './channels';
  import { drums } from './drums.svelte';

  let { page }: { page: DevicePage } = $props();

  const voices = $derived(voicesOf(driverOf(page.driver)?.remoteControl, channelsSet(page)).filter((v) => v.role === 'drums' && !!v.pads?.length));
  let picked = $state<string | undefined>();
  const voice = $derived(voices.find((v) => v.id === picked) ?? voices[0]);
  const pads = $derived(voice ? drums.padsOf(page.name, voice) : []);
  const map = $derived(voice ? drums.mapOf(page.name, voice) : {});
  const read = $derived(drums.heldOf(page.name));
  const named = $derived(pads.some((p) => p.name));
  const online = $derived(!!devices.foundFor(page)?.output);
  let problem = $state('');

  const padSaid = (p: PadHeld | undefined) => (p ? `${p.label}${p.name ? ` · ${p.name}` : p.slot ? ` · slot ${p.slot}` : ''}` : 'none');
  const placedOn = (gm: number) => {
    const k = voice?.drum?.(gm);
    return pads.find((p) => p.key === k);
  };
  const landsOn = (gm: number): number | undefined => (String(gm) in map ? (map[String(gm)] ?? undefined) : voice?.drum?.(gm));
  const valueOf = (gm: number) => (String(gm) in map ? (map[String(gm)] === null ? 'none' : String(map[String(gm)])) : '');

  function set(gm: number, value: string) {
    if (!voice) return;
    const { [String(gm)]: _, ...rest } = map;
    const next: DrumMap = value === '' ? rest : { ...rest, [String(gm)]: value === 'none' ? null : Number(value) };
    drums.setMap(page.name, voice.id, next);
  }
  function guess() {
    if (voice) drums.setMap(page.name, voice.id, { ...map, ...guessDrums(pads) });
  }
  async function readPads() {
    problem = (await drums.read(page)) ?? '';
  }
  function hear(gm: number) {
    const key = landsOn(gm);
    if (!voice || key === undefined) return;
    const ch = voice.channel - 1;
    void devices.play(page, [0x90 | ch, key, 100]);
    setTimeout(() => void devices.play(page, [0x80 | ch, key, 0]), 200);
  }
</script>

{#if voice}
  <section class="drums" aria-label="Drums">
    <header>
      <h4 class="label">Where a drum score's drums land</h4>
      {#if voices.length > 1}
        <select aria-label="Voice of drums" value={voice.id} onchange={(e) => (picked = e.currentTarget.value)}>
          {#each voices as v (v.id)}<option value={v.id}>{v.label}</option>{/each}
        </select>
      {/if}
      {#if driverOf(page.driver)?.pads}
        <button type="button" onclick={readPads} disabled={!drums.canRead(page) || !!drums.reading} aria-busy={drums.reading === page.name}>
          <Icon name="import" />{drums.reading === page.name ? 'Reading the pads…' : 'Read the pads'}
        </button>
      {/if}
      <button type="button" onclick={guess} disabled={!named} title="Each drum on the pad whose sound's name says it">Guess from their sounds</button>
      <button type="button" class="ghost" onclick={() => voice && drums.setMap(page.name, voice.id, {})} disabled={!Object.keys(map).length}>All as placed</button>
    </header>
    <p class="soft">
      {voice.about}.{#if read.from}
        The pads as read from {read.from}.{/if}
      {#if !named && driverOf(page.driver)?.pads}Read the pads to see the sounds they play.{/if}
    </p>
    <table aria-label="Drums and the pads they find">
      <tbody>
        {#each GM_DRUMS as d (d.key)}
          {@const lands = landsOn(d.key)}
          <tr class:changed={String(d.key) in map}>
            <th scope="row">{d.label} <span class="soft num">{d.key}</span></th>
            <td>
              <select aria-label="{d.label} plays" value={valueOf(d.key)} onchange={(e) => set(d.key, e.currentTarget.value)}>
                <option value="">As placed: {padSaid(placedOn(d.key))}</option>
                {#each pads as p (p.key)}<option value={String(p.key)}>{padSaid(p)}</option>{/each}
                <option value="none">Not played</option>
              </select>
            </td>
            <td>
              <button type="button" class="ghost icon" aria-label="Hear {d.label} where it lands" disabled={!online || lands === undefined} onclick={() => hear(d.key)}>
                <Icon name="play" />
              </button>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#each drums.problems[page.name] ?? [] as p, i (i)}<p class="warn">{p}</p>{/each}
    {#if problem}<p class="warn">{problem}</p>{/if}
  </section>
{/if}

<style>
  .drums {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding-top: 0.8rem;
    border-top: 1px solid var(--line);
  }
  header {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.8rem;
    align-items: center;
  }
  h4 {
    margin: 0;
  }
  table {
    border-collapse: collapse;
  }
  th,
  td {
    padding: 0.15rem 0.6rem 0.15rem 0;
    text-align: left;
    font-weight: normal;
  }
  th {
    white-space: nowrap;
  }
  tr.changed th {
    color: var(--accent);
  }
  select {
    max-width: 18rem;
  }
  .soft {
    color: var(--soft);
    margin: 0;
  }
  .num {
    font-variant-numeric: tabular-nums;
    font-size: 0.8rem;
  }
  .warn {
    color: var(--warn);
    margin: 0;
  }
</style>
