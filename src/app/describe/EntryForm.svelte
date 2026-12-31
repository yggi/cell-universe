<script lang="ts">
  // An entry of a device's page, in a dialog (decision 213): a jack, a channel, a program's name or a control's, with the
  // values it takes. What the page says of it that is not asked here stays as it was written.
  import { driverFor, driverOf, entryProblem, IMPACT_WORDS, IMPACTS, jacksOf, saidOf, type PortSignal, type SaidEntry, type YamlValue } from '../../core';
  import { Field, Segmented, type Take } from '@yggi/cell-ui/ui';
  import { untrack } from 'svelte';
  import Icon from '../Icon.svelte';
  import type { EntryOptions } from './describe.svelte';

  let { o, take }: { o: EntryOptions; take: Take } = $props();
  type Map_ = { readonly [key: string]: YamlValue };
  const { key, page, row, from } = untrack(() => o);
  const was: SaidEntry = row?.entry ?? from ?? {};
  const said = saidOf(page.meta);
  const driver = driverFor(page);
  // (one seen on a port here has its USB, said or not)
  const jacks = jacksOf(page, driver);
  // a channel its driver has is called otherwise here, and stays on the channel its settings say
  const known = key === 'parts' && !!(row || from) && !!driverOf(page.driver)?.remoteControl?.parts.some((p) => p.id === was.id) && was.channel === undefined;

  const text = (v: YamlValue | undefined) => (v === undefined || v === null ? '' : String(v));
  /** What is typed as the page keeps it: nothing where it is empty, itself where it is no number, which the check then says. */
  const number = (t: string | number | null): YamlValue | undefined => {
    const s = String(t ?? '').trim();
    return s === '' ? undefined : Number.isFinite(Number(s)) ? Number(s) : s;
  };
  const list = (v: YamlValue | undefined): readonly YamlValue[] => (Array.isArray(v) ? v : v === undefined ? [] : [v]);

  let name = $state(text(was[key === 'jacks' ? 'label' : 'name']));

  // a jack
  const SIGNALS: readonly PortSignal[] = ['midi', 'audio', 'clock'];
  const SIGNAL_WORDS: Partial<Record<PortSignal, string>> = { midi: 'MIDI', audio: 'audio', clock: 'clock' };
  let into = $state<string[]>(list(was.in).map(String));
  let out = $state<string[]>(list(was.out).map(String));
  let wide = $state(text(was.channels));
  let connector = $state(text(was.connector));
  let usb = $state(was.usb === true);
  let thru = $state(text(was.thru));
  const own = row ? saidOf({ jacks: [row.entry as Map_] }).jacks[0]?.id : undefined;
  const passable = $derived(jacks.filter((j) => j.id !== own && j.modes.some((m) => m.streams.some((s) => s.direction === 'in' && out.includes(s.signal)))));
  const oneOrMore = (v: readonly string[]): YamlValue | undefined => (v.length === 0 ? undefined : v.length === 1 ? v[0]! : [...v]);

  // a channel
  let channel = $state(text(was.channel));
  let plays = $state(text(was.plays));
  let heardOn = $state(text(was.out));
  const sounding = jacks.filter((j) => j.modes.some((m) => m.streams.some((s) => s.signal === 'audio' && s.direction === 'out')));
  let notes = $state(list(was.notes).map((n) => ({ note: text((n as Map_).note), name: text((n as Map_).name) })));

  // a program or a control
  const parts = (driver?.remoteControl?.parts ?? []).filter((p) => !driver?.generic || said.parts.some((s) => s.id === p.id));
  let part = $state(text(was.part) || (parts[0]?.id ?? ''));
  let program = $state(text(was.program));
  let bank = $state(text(was.bank));

  // a control
  let kind = $state<'cc' | 'nrpn'>(was.nrpn === undefined ? 'cc' : 'nrpn');
  let cc = $state(text(was.cc));
  let nrpn = $state(text(was.nrpn));
  const whenText = (v: YamlValue | undefined) =>
    v === undefined ? '' : typeof v === 'object' && v !== null ? `${text((v as Map_).bank)}:${text((v as Map_).program)}` : `:${text(v)}`;
  let when = $state(whenText(was.when));
  let other = $state('');
  const named = $derived(said.programs.filter((p) => p.part === part).map((p) => ({ value: `${p.bank ?? ''}:${p.program}`, label: `${p.name}, program ${p.program}${p.bank === undefined ? '' : ` of bank ${p.bank}`}` }))); // prettier-ignore
  const whenOf = (t: string): YamlValue | undefined => {
    if (!t) return undefined;
    if (t === 'other') return number(other) ?? 'none';
    const [b, p] = t.split(':');
    return b ? { program: number(p!)!, bank: number(b)! } : number(p!);
  };
  // what it does to the device (decision 073): named by hand it is said, a value set unless it is more; one the page leaves open is asked before each is sent
  let impact = $state(text(was.impact) || (row ? '' : 'parameter'));
  type Reads = 'numbers' | 'reads' | 'named';
  let reads = $state<Reads>(list(was.values).length ? 'named' : was.reads ? 'reads' : 'numbers');
  let min = $state(text(was.min));
  let max = $state(text(was.max));
  const r = (was.reads ?? {}) as Map_;
  let lo = $state(text(r.from));
  let hi = $state(text(r.to));
  let unit = $state(text(r.unit));
  let values = $state(list(was.values).map((v) => ({ from: text((v as Map_).from), to: text((v as Map_).to), name: text((v as Map_).name) })));
  function setReads(v: Reads) {
    reads = v;
    if (v === 'named' && !values.length) addValue();
  }
  function addValue() {
    const last = values.at(-1);
    const next = last ? Number(last.to || last.from) + 1 : 0;
    values.push({ from: String(Math.min(127, next)), to: '127', name: '' });
    // (the one before it gives its upper half where it reached the end)
    if (last && Number(last.to) === 127) {
      const half = Math.floor((Number(last.from) + 127) / 2);
      last.to = String(half);
      values.at(-1)!.from = String(half + 1);
    }
  }
  function addNote() {
    const last = Number(notes.at(-1)?.note);
    notes.push({ note: String(Number.isInteger(last) && notes.length ? Math.min(127, last + 1) : 36), name: '' });
  }

  const entry = $derived.by((): SaidEntry => {
    const called = name.trim() || undefined;
    if (key === 'jacks')
      return { ...was, label: called, connector: connector.trim() || undefined, in: oneOrMore(into), out: oneOrMore(out), channels: into.includes('audio') || out.includes('audio') ? number(wide) : undefined, usb: usb || undefined, thru: passable.some((j) => j.id === thru) ? thru : undefined }; // prettier-ignore
    if (key === 'parts') {
      const pads = notes.map((n) => ({ note: number(n.note) ?? '', name: n.name.trim() }));
      const more = { name: called, notes: pads.length ? pads : undefined };
      return known ? { ...was, ...more } : { ...was, ...more, channel: number(channel), plays: plays || undefined, out: heardOn || undefined };
    }
    if (key === 'programs') return { ...was, part, name: called, program: number(program), bank: number(bank) };
    return {
      ...was,
      part,
      name: called,
      cc: kind === 'cc' ? number(cc) : undefined,
      nrpn: kind === 'nrpn' ? nrpn.trim() : undefined,
      when: whenOf(when),
      impact: impact || undefined,
      min: reads === 'named' ? undefined : number(min),
      max: reads === 'named' ? undefined : number(max),
      reads: reads === 'reads' ? { ...r, from: number(lo) ?? '', to: number(hi) ?? '', ...(unit.trim() ? { unit: unit.trim() } : {}) } : undefined,
      values: reads === 'named' ? values.map((v) => ({ name: v.name.trim(), from: number(v.from) ?? '', ...(v.to.trim() ? { to: number(v.to)! } : {}) })) : undefined,
    };
  });
  const problem = $derived.by(() => {
    if (key === 'parts' && !known && number(channel) === undefined) return 'Say its channel, 1 to 16';
    if (key === 'parts' && notes.some((n) => !n.name.trim() || !(Number(n.note) >= 0 && Number(n.note) <= 127) || !n.note)) return 'Name each note, 0 to 127';
    if (key === 'controls' && kind === 'nrpn' && !/^\d{1,3}:\d{1,3}$/.test(nrpn.trim())) return 'An NRPN is its two numbers, as 0:74';
    if (key === 'controls' && when === 'other' && !(Number(other) >= 1 && Number(other) <= 128)) return 'A program is 1 to 128';
    if (key === 'controls' && reads === 'reads' && (typeof number(lo) !== 'number' || typeof number(hi) !== 'number')) return 'Say what its ends read as';
    return entryProblem(page.meta, key, entry, row?.at) ?? '';
  });
  $effect(() => take($state.snapshot(entry), !problem, problem));
</script>

<div class="form">
  <Field name="Name"><input data-first bind:value={name} /></Field>

  {#if key === 'jacks'}
    {#each [{ way: 'In', of: into, set: (v: string[]) => (into = v) }, { way: 'Out', of: out, set: (v: string[]) => (out = v) }] as w (w.way)}
      <Field name={w.way === 'In' ? 'Takes in' : 'Sends out'} group>
        <div class="line">
          {#each SIGNALS as s (s)}
            <label class="tick">
              <input type="checkbox" checked={w.of.includes(s)} onchange={(e) => w.set(e.currentTarget.checked ? [...w.of, s] : w.of.filter((x) => x !== s))} />{SIGNAL_WORDS[s]}
            </label>
          {/each}
        </div>
      </Field>
    {/each}
    {#if into.includes('audio') || out.includes('audio')}
      <Field name="Channels of sound"><input inputmode="numeric" bind:value={wide} placeholder="2 for stereo" /></Field>
    {/if}
    {#if passable.length}
      <Field name="Passes on">
        <select bind:value={thru}>
          <option value="">nothing: what it sends is its own</option>
          {#each passable as j (j.id)}<option value={j.id}>what comes in at {j.label}</option>{/each}
        </select>
      </Field>
    {/if}
    <Field name="Plug"><input bind:value={connector} placeholder="5-pin DIN" /></Field>
    <label class="tick"><input type="checkbox" bind:checked={usb} />It is its USB, straight to this computer</label>
  {:else if key === 'parts'}
    {#if !known}
      <div class="line">
        <Field name="MIDI channel"><input inputmode="numeric" bind:value={channel} placeholder="1 to 16" /></Field>
        <Field name="Played by">
          <select bind:value={plays}>
            <option value="">keys</option>
            {#if plays === 'keys'}<option value="keys">keys, as said</option>{/if}
            <option value="pads">pads</option>
          </select>
        </Field>
        {#if sounding.length > 1}
          <Field name="Heard on">
            <select bind:value={heardOn}>
              <option value="">{sounding[0]!.label}, the first</option>
              {#each sounding as j (j.id)}<option value={j.id}>{j.label}</option>{/each}
            </select>
          </Field>
        {/if}
      </div>
    {/if}
    <Field name="Named notes" group>
      {#each notes as n, i (n)}
        <div class="line">
          <input class="n" inputmode="numeric" bind:value={n.note} aria-label="Note {i + 1}'s number" />
          <input bind:value={n.name} aria-label="Note {n.note}'s name" placeholder="kick" />
          <button type="button" class="ghost icon" aria-label="Leave note {n.note} out" onclick={() => notes.splice(i, 1)}><Icon name="close" /></button>
        </div>
      {/each}
      <div><button type="button" class="small" onclick={addNote}>+ note</button></div>
    </Field>
  {:else}
    <Field name="On">
      <select bind:value={part}>
        {#each parts as p (p.id)}<option value={p.id}>{p.label}</option>{/each}
        {#if part && !parts.some((p) => p.id === part)}<option value={part}>{part}, no channel of it</option>{/if}
      </select>
    </Field>
    {#if key === 'programs'}
      <div class="line">
        <Field name="Program"><input inputmode="numeric" bind:value={program} placeholder="1 to 128" /></Field>
        <Field name="Bank"><input inputmode="numeric" bind:value={bank} placeholder="none" title="As CC 0 sends it, 0 to 127" /></Field>
      </div>
    {:else}
      <div class="line">
        <Field name="Sent as">
          <select bind:value={kind}>
            <option value="cc">a CC</option>
            <option value="nrpn">an NRPN</option>
          </select>
        </Field>
        {#if kind === 'cc'}<Field name="CC number"><input inputmode="numeric" bind:value={cc} placeholder="0 to 127" /></Field>
        {:else}<Field name="NRPN"><input bind:value={nrpn} placeholder="0:74" /></Field>{/if}
        <Field name="While program">
          <select bind:value={when}>
            <option value="">any</option>
            {#each named as p (p.value)}<option value={p.value}>{p.label}</option>{/each}
            {#if when && when !== 'other' && !named.some((p) => p.value === when)}<option value={when}>program {when.split(':')[1]}</option>{/if}
            <option value="other">another…</option>
          </select>
        </Field>
        {#if when === 'other'}<Field name="Program"><input inputmode="numeric" bind:value={other} placeholder="1 to 128" /></Field>{/if}
      </div>
      <Field name="What it does">
        <select bind:value={impact}>
          {#if !impact}<option value="">not said: asked before each is sent</option>{/if}
          {#each IMPACTS as i (i)}<option value={i}>{IMPACT_WORDS[i].label}: {IMPACT_WORDS[i].says}</option>{/each}
        </select>
      </Field>
      <Field name="Its values" group>
        <div>
          <Segmented
            label="What its values say"
            small
            options={[
              { value: 'numbers', label: 'Numbers' },
              { value: 'reads', label: 'Read as' },
              { value: 'named', label: 'Named' },
            ]}
            value={reads}
            onchange={setReads}
          />
        </div>
        {#if reads === 'named'}
          {#each values as v, i (v)}
            <div class="line">
              <input class="n" inputmode="numeric" bind:value={v.from} aria-label="Value {i + 1} from" />
              <span class="soft">to</span>
              <input class="n" inputmode="numeric" bind:value={v.to} aria-label="Value {i + 1} to" />
              <input bind:value={v.name} aria-label="Value {i + 1}'s name" placeholder="sine" />
              <button type="button" class="ghost icon" aria-label="Leave {v.name || `value ${i + 1}`} out" onclick={() => values.splice(i, 1)}><Icon name="close" /></button>
            </div>
          {/each}
          <div><button type="button" class="small" onclick={addValue}>+ value</button></div>
          <p class="soft">Shown as a choice wherever it is used; choosing one sends the first of its range.</p>
        {:else}
          <div class="line">
            <Field name="Lowest"><input class="n" inputmode="numeric" bind:value={min} placeholder="0" /></Field>
            <Field name="Highest"><input class="n" inputmode="numeric" bind:value={max} placeholder="127" /></Field>
            {#if reads === 'reads'}
              <Field name="Lowest reads"><input class="n" bind:value={lo} placeholder="0" /></Field>
              <Field name="Highest reads"><input class="n" bind:value={hi} placeholder="5" /></Field>
              <Field name="Unit"><input class="n" bind:value={unit} placeholder="s" /></Field>
            {/if}
          </div>
        {/if}
      </Field>
    {/if}
  {/if}
</div>

<style>
  .form {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    overflow-y: auto;
    min-height: 0;
  }
  input:not([type='checkbox']),
  select {
    min-height: 36px;
    min-width: 0;
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    align-items: center;
  }
  .line > :global(.field) {
    flex: 1 1 7rem;
  }
  .line > input:not(.n) {
    flex: 1;
  }
  .n {
    width: 5rem;
  }
  .tick {
    display: inline-flex;
    gap: 0.4rem;
    align-items: center;
    min-height: 32px;
  }
  .soft {
    margin: 0;
    color: var(--soft);
    font-size: 0.8rem;
  }
</style>
