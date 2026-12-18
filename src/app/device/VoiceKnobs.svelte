<script lang="ts" module>
  /** Where each voice's knobs were left this visit, by its target's id and the knob's name: back as the page comes back. */
  const turned = $state<Record<string, Record<string, number | string>>>({});
</script>

<script lang="ts">
  // A device's voice's knobs beside its keys (decisions 117 and 181): each a slider from 0 to 1, a choice (a patch, an
  // oscillator's type) a list, sent as turned on the voice's channel as the person's, asked first where the allowance
  // says (decision 073). A sweep sends at most one message a knob every 30 ms, its latest value when the wait is over.
  // Where they rest is unknown until turned: shown at the factory's value, or the middle.
  import { choiceOf } from '../../core/perform/performance';
  import { knobMessages, restingChoice, waitFor, type DeviceKnob } from '../../core/perform/device-knobs';
  import Slider from '../../ui/Slider.svelte';
  import type { AuditionTarget } from '../targets.svelte';

  let { target }: { target: AuditionTarget } = $props();

  /** The least time between two messages of one knob, in ms. */
  const LEAST_MS = 30;
  /** Where its driver names the knobs it is played by (a Circuit Tracks' eight macros, decision 181): those and its patch alone. */
  const played = $derived((target.knobs ?? []).some((k) => k.parameter.played));
  const knobs = $derived((target.knobs ?? []).filter((k) => !played || k.parameter.played || k.parameter.recalls));
  /** Its knobs by the section their parameter's id names between its part and its own name (`synth1.osc1.Wave`: osc 1), in order. */
  const sections = $derived.by(() => {
    const by = new Map<string, DeviceKnob[]>();
    for (const k of knobs) {
      const at = played ? '' : k.parameter.id.split('.').slice(1, -1).join(' ');
      by.set(at, [...(by.get(at) ?? []), k]);
    }
    return [...by].map(([id, ks]) => ({ id, title: id.replace(/(\D)(\d)/g, '$1 $2'), knobs: ks }));
  });
  const here = $derived(turned[target.id] ?? {});
  const valueOf = (k: DeviceKnob) => here[k.name] ?? (k.choices ? String(restingChoice(k)) : k.value);
  let problem = $state('');

  const sent = new Map<string, { at?: number; timer?: ReturnType<typeof setTimeout>; value: number }>();
  function send(k: DeviceKnob, messages: number[][], context: string) {
    void target.control?.(messages, context).then((ok) => (problem = ok ? '' : `${k.label} on ${target.label}: not sent.`));
  }
  function turn(k: DeviceKnob, x: number) {
    turned[target.id] = { ...here, [k.name]: x };
    const was = sent.get(k.name);
    sent.set(k.name, { ...was, value: x });
    if (was?.timer) return;
    const go = () => {
      const s = sent.get(k.name)!;
      sent.set(k.name, { at: globalThis.performance.now(), value: s.value });
      send(k, knobMessages([k], { [k.name]: s.value }, target.channel!), `${k.label} on ${target.label}, turned.`);
    };
    const wait = waitFor(was?.at, globalThis.performance.now(), LEAST_MS);
    if (wait === 0) go();
    else sent.set(k.name, { ...sent.get(k.name)!, timer: setTimeout(go, wait) });
  }
  function pick(k: DeviceKnob, label: string) {
    turned[target.id] = { ...here, [k.name]: label };
    const choice = choiceOf(label);
    send(k, knobMessages([k], {}, target.channel!, { [k.name]: choice }), `${k.label} ${choice} on ${target.label}, picked.`);
  }
  $effect(() => () => sent.forEach((s) => s.timer && clearTimeout(s.timer)));
</script>

<section class="voice-knobs" aria-label="Knobs of {target.label}">
  <h4>Knobs <span class="soft">of {target.label}</span></h4>
  {#each sections as sec (sec.id)}
    <div class="sec" role="group" aria-label={sec.title || target.label}>
      {#if sec.title}<span class="title">{sec.title}</span>{/if}
      <div class="grid">
        {#each sec.knobs as k (k.name)}
          <label class="knob" title={k.learned ? 'Learned on its page' : undefined}>
            <span class="name">{k.label}</span>
            {#if k.choices}
              <select aria-label={k.label} value={String(valueOf(k))} onchange={(e) => pick(k, e.currentTarget.value)}>
                {#each k.choices as c, i (i)}<option value={c}>{c}</option>{/each}
              </select>
            {:else}
              <Slider aria-label={k.label} min={0} max={1} step={0.001} value={Number(valueOf(k))} oninput={(x) => turn(k, x)} />
            {/if}
          </label>
        {/each}
      </div>
    </div>
  {/each}
  {#if problem}<p class="warn small">{problem}</p>{/if}
</section>

<style>
  .voice-knobs h4 {
    margin: 0 0 0.5rem;
    font-size: 0.9rem;
  }
  .sec {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    margin-bottom: 0.8rem;
  }
  .title {
    font-size: 0.7rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--soft);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    gap: 0.5rem 1rem;
  }
  .knob {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    min-width: 0;
  }
  .name {
    font-size: 0.8rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
