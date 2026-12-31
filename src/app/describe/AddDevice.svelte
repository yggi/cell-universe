<script lang="ts">
  // A device described by hand (decision 213): its name, where MIDI reaches it (a port here no device speaks by, or a jack
  // of the loaded setup's devices), its jacks and its channels; what its programs and controls are called comes after, on
  // its page. Another described device's page may be started from.
  import { driverOf, entryProblem, saidOf, saysHow, type DevicePage, type SaidEntry, type YamlValue } from '../../core';
  import { Field, type Take } from '@yggi/cell-ui/ui';
  import { devices } from '../devices.svelte';
  import { setups } from '../setups.svelte';
  import Icon from '../Icon.svelte';
  import { cableEnds, carried, freePorts, type AddedByHand } from './describe.svelte';

  let { take }: { take: Take } = $props();

  type Row = { [key: string]: YamlValue };
  let title = $state('');
  let reached = $state('');
  let like = $state('');
  let jacks = $state<Row[]>([{ label: 'MIDI In', in: 'midi' }]);
  let parts = $state<Row[]>([{ name: 'Channel 1', channel: 1 }]);

  const ports = freePorts();
  const ends = cableEnds();
  const setup = setups.loadedPage();
  const described = devices.pages().filter((p) => driverOf(p.driver)?.generic && Object.values(saysHow(p)).some(Boolean));

  const NEW = [
    { says: 'MIDI in', row: { label: 'MIDI In', in: 'midi' } },
    { says: 'MIDI out', row: { label: 'MIDI Out', out: 'midi' } },
    { says: 'MIDI thru', row: { label: 'MIDI Thru', out: 'midi', thru: 'midi-in' } },
    { says: 'audio in', row: { label: 'Audio in', in: 'audio', channels: 2 } },
    { says: 'audio out', row: { label: 'Main out', out: 'audio', channels: 2 } },
    { says: 'clock in', row: { label: 'Clock in', in: 'clock' } },
  ] as const;
  const free = (base: string, names: readonly unknown[]) => {
    let name = base;
    for (let i = 2; names.some((n) => String(n).toLowerCase() === name.toLowerCase()); i++) name = `${base} ${i}`;
    return name;
  };
  function addJack(row: SaidEntry) {
    const first = jacks.find((j) => j.in === 'midi');
    const { thru, ...rest } = row as Row;
    // (a Thru passes on the first MIDI in there is)
    const id = thru && first ? saidOf({ jacks: [$state.snapshot(first) as Row] }).jacks[0]?.id : undefined;
    jacks.push({ ...rest, label: free(String(row.label), jacks.map((j) => j.label)), ...(id ? { thru: id } : {}) }); // prettier-ignore
  }
  function addPart() {
    const channel = Array.from({ length: 16 }, (_, i) => i + 1).find((c) => !parts.some((p) => p.channel === c)) ?? 1;
    parts.push({ name: free(`Channel ${channel}`, parts.map((p) => p.name)), channel }); // prettier-ignore
  }
  function renameJack(j: Row, label: string) {
    const id = (x: Row) => saidOf({ jacks: [$state.snapshot(x) as Row] }).jacks[0]?.id;
    const was = id(j);
    j.label = label;
    const now = id(j);
    if (was && now) for (const x of jacks) if (x.thru === was) x.thru = now;
  }
  let more: { readonly [key: string]: YamlValue } = {};
  function startFrom(name: string) {
    like = name;
    const p: DevicePage | undefined = described.find((x) => x.name === name);
    const said = p ? structuredClone(p.meta) : {};
    jacks = (said.jacks as Row[] | undefined) ?? [{ label: 'MIDI In', in: 'midi' }];
    parts = (said.parts as Row[] | undefined) ?? [{ name: 'Channel 1', channel: 1 }];
    more = p ? { ...(said.programs ? { programs: said.programs } : {}), ...(said.controls ? { controls: said.controls } : {}) } : {};
  }

  const problem = $derived.by(() => {
    if (!title.trim()) return 'Give it a name';
    for (const [key, list] of [
      ['jacks', jacks],
      ['parts', parts],
    ] as const) {
      // prettier-ignore
      const meta = { [key]: $state.snapshot(list) as Row[] };
      for (const [i, e] of meta[key]!.entries()) {
        const why = entryProblem(meta, key, e, i);
        if (why) return `${String(e.label ?? e.name ?? '') || (key === 'jacks' ? 'A jack' : 'A channel')}: ${why.toLowerCase()}`;
      }
    }
    if (reached.startsWith('cable:') && !midiIn()) return 'A cable needs a MIDI jack to go into';
    return '';
  });
  const midiIn = () => saidOf({ jacks: $state.snapshot(jacks) as Row[] }).jacks.find((j) => j.in.includes('midi') && !j.usb)?.id;

  $effect(() => {
    void like;
    const at = Number(reached.startsWith('cable:') ? reached.slice(6) : NaN);
    const end = ends[at];
    const into = midiIn();
    const answer: AddedByHand = {
      device: {
        title: title.trim(),
        ...(reached.startsWith('port:') ? { port: reached.slice(5) } : {}),
        jacks: $state.snapshot(jacks) as Row[],
        parts: $state.snapshot(parts) as Row[],
        more,
      },
      ...(end && into ? { cable: { from: end.device.name, out: end.jack.id, in: into } } : {}),
    };
    take(answer, !problem, problem);
  });
</script>

<div class="add">
  <Field name="Name"><input data-first bind:value={title} placeholder="Attic synth" /></Field>
  <Field name="Reached by">
    <select bind:value={reached}>
      <option value="">nothing yet</option>
      {#if ports.length}<optgroup label="A MIDI port here">
          {#each ports as p (p)}<option value="port:{p}">{p}</option>{/each}
        </optgroup>{/if}
      {#if ends.length}<optgroup label="A cable in {setup?.title}">
          {#each ends as e, i (i)}<option value="cable:{i}">{e.device.title} · {e.jack.label}{e.used ? ' (in use)' : ''}</option>{/each}
        </optgroup>{/if}
    </select>
  </Field>
  {#if !setup}<p class="soft">With a setup loaded, a cable from one of its devices can be chosen here.</p>{/if}
  {#if described.length}
    <Field name="Start from">
      <select value={like} onchange={(e) => startFrom(e.currentTarget.value)}>
        <option value="">nothing</option>
        {#each described as p (p.name)}<option value={p.name}>{p.title}</option>{/each}
      </select>
    </Field>
  {/if}

  <Field name="Jacks" group>
    <ul>
      {#each jacks as j, i (j)}
        <li>
          <input value={String(j.label ?? '')} aria-label="Jack {i + 1}'s name" oninput={(e) => renameJack(j, e.currentTarget.value)} />
          <span class="soft what">{[j.in && `${carried(j.in)} in`, j.out && `${carried(j.out)} out`, j.thru && 'passed on'].filter(Boolean).join(', ')}</span>
          <button type="button" class="ghost icon" aria-label="Leave {String(j.label ?? '')} out" onclick={() => jacks.splice(i, 1)}><Icon name="close" /></button>
        </li>
      {/each}
    </ul>
    <div class="new">
      {#each NEW as n (n.says)}<button type="button" class="small" onclick={() => addJack(n.row)}>+ {n.says}</button>{/each}
    </div>
  </Field>

  <Field name="Channels" group>
    <ul>
      {#each parts as p, i (p)}
        <li>
          <select bind:value={p.channel} aria-label="Its MIDI channel">
            {#each { length: 16 } as _, c (c)}<option value={c + 1}>{c + 1}</option>{/each}
          </select>
          <input bind:value={p.name} aria-label="Channel {String(p.channel)}'s name" />
          <select
            value={p.plays === 'pads' ? 'pads' : 'keys'}
            aria-label="What plays it"
            onchange={(e) => (e.currentTarget.value === 'pads' ? (p.plays = 'pads') : delete p.plays)}
          >
            <option value="keys">keys</option>
            <option value="pads">pads</option>
          </select>
          <button type="button" class="ghost icon" aria-label="Leave {String(p.name ?? '')} out" onclick={() => parts.splice(i, 1)}><Icon name="close" /></button>
        </li>
      {/each}
    </ul>
    <div class="new"><button type="button" class="small" onclick={addPart} disabled={parts.length >= 16}>+ channel</button></div>
  </Field>
  <p class="soft">Names of its programs and controls come later, on its Edit › Names page.</p>
</div>

<style>
  .add {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    overflow-y: auto;
    min-height: 0;
  }
  input,
  select {
    min-height: 36px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  li {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  li input {
    flex: 1 1 8rem;
    min-width: 0;
  }
  .what {
    flex: 0 0 8rem;
  }
  .new {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .soft {
    margin: 0;
    color: var(--soft);
    font-size: 0.8rem;
  }
</style>
