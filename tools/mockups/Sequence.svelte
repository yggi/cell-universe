<script lang="ts">
  // Mockup: protocell's Flow with channel 1's step sequencer open, its sequence on its face. The pattern is cells' own.
  import { stageGraphOf, type GraphPart } from '../../src/core';
  import StageGraph from '../../src/app/stage/graph/StageGraph.svelte';
  import Face from '../../src/app/stage/Face.svelte';
  import StepGlance from '../../src/app/stage/StepGlance.svelte';
  import StepLanes from '../../src/app/stage/StepLanes.svelte';
  import type { FaceParam } from '../../src/core/perform/face';
  import type { Step } from '../../src/core/perform/steps';
  const C = ['#0eafff', '#00c55b', '#ff735f'];
  const notes = [0, 0, 12, 0, 3, null, 7, 0, 0, 12, null, 10, 0, 7, 12, 3];
  let steps = $state<Step[]>(
    notes.map((note, i) => ({ note, velocity: i % 4 ? 0.5 : 1, gate: [0.5, 0.5, 0.9, 0.3][i % 4]!, chance: i === 11 || i === 6 ? 0.4 : 0, repeats: i === 13 ? 3 : i === 15 ? 2 : 1 })),
  );
  const live = (title: string, sub: string) => ({ kind: 'live' as const, title, sub });
  const parts: GraphPart[] = [
    { id: '1', label: 'Channel 1', colour: C[0]!, from: live('Pins 7 to 13', 'and USB MIDI'), events: [{ name: 'seq', title: 'Sequencer', sub: 'cells · 16 steps' }], voices: [{ title: 'synthlead', sub: 'cells', heard: true }], audio: [], strip: { level: 0.8 } },
    { id: '3', label: 'Channel 3', colour: C[1]!, from: live('USB MIDI', 'channel 3'), events: [], voices: [{ title: 'synthpad', sub: 'cells', heard: true }], audio: [], strip: { level: 0.6 } },
    { id: '10', label: 'Channel 10', colour: C[2]!, from: live('USB MIDI', 'channel 10'), events: [], voices: [{ title: 'ensemble_kit', sub: 'cells', heard: true }], audio: [], strip: { level: 0.9 } },
  ];
  const graph = stageGraphOf({ every: [], parts, mixed: true, main: [{ name: 'out', title: 'Output', sub: 'volume, limiter' }], output: 'Speaker' });
  const p = (name: string, value: number, lo: number, hi: number, step: number): FaceParam => ({ name, label: name, domain: { kind: 'range', lo, hi, step }, value, rest: lo });
  const knobs = { params: [p('rate', 4, 1, 8, 1), p('swing', 0.5, 0.5, 1, 0.01), p('transpose', -24, -48, 24, 1), p('steps', 16, 1, 32, 1)] };
</script>

<div class="page">
  <StageGraph {graph} hrefOf={() => undefined} onselect={() => {}} isOpen={(n) => n.kind === 'events'} least={0.5}>
    {#snippet face(_n)}<div class="glance"><StepGlance {steps} at={4} /></div>{/snippet}
  </StageGraph>
  <section style:--c={C[0]}>
    <h3>Sequencer <span>Channel 1, before synthlead</span></h3>
    <div class="seq">
      <Face face={knobs} onchange={() => {}} />
      <StepLanes {steps} at={4} onchange={(s) => (steps = s)} />
    </div>
  </section>
</div>

<style>
  .page {
    padding: 1rem;
    display: grid;
    gap: 1rem;
  }
  .glance {
    width: 162px;
  }
  section {
    border: 1px solid var(--line);
    border-left: 3px solid var(--c);
    border-radius: 8px;
    background: var(--panel);
    padding: 0.8rem 1rem;
  }
  h3 {
    margin: 0 0 0.8rem;
    font-size: 0.95rem;
  }
  h3 span {
    color: var(--soft);
    font-weight: 400;
    font-size: 0.8rem;
    margin-left: 0.5rem;
  }
  .seq {
    display: grid;
    grid-template-columns: 10rem 1fr;
    gap: 1.5rem;
    align-items: start;
  }
</style>
