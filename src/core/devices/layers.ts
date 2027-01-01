/**
 * A driver is its hardware plus a stack of layers (decision 149): each layer one thing the device does, what it
 * is in a line (a capability the person sees) and what it gives the driver. A firmware release is one source of layers
 * (decision 077: its layers, folded down its chain); this computer's driver is another (`local.ts`). How two layers'
 * gifts combine is said once, field by field (`MERGE`), so a field given twice is a mistake the stack names, never a
 * gift silently lost under a later one. Pure.
 */
import type { Capability, Driver } from './driver';
import type { Hardware } from './firmware';
import { graphReadings } from './graph';
import type { EngineHold, EnginePackage } from '../engines';
import { foldList } from '../layers';

/** What a layer may give a driver: anything but its hardware, its capabilities (each layer's own) and its firmware. */
export type LayerGives = Partial<Omit<Driver, keyof Hardware | 'capabilities' | 'firmware' | 'lines'>>;

/** A layer of a driver, by id: what it is in a line, what it gives, the layers it stands on and the fields it takes over. */
export interface Layer {
  readonly id: string;
  readonly capability?: Capability;
  readonly gives: LayerGives;
  /** The layers it stands on, by id: each must be below it in the stack. */
  readonly requires?: readonly string[];
  /** Fields a layer below gives that this one takes over; any other field given twice is a mistake. */
  readonly overrides?: readonly (keyof LayerGives)[];
}

/**
 * How each field combines across layers: `one`, a single layer gives it (or a later one `overrides` it); `union`, every
 * layer's values gathered, each once; `by-id`, every layer's items gathered by id, a later one of the same id in the
 * earlier one's place (`parameters`, decision 074) or refused as twice (`tools`, decision 146). A field added to `Driver`
 * is given a rule here before a layer can give it.
 */
export const MERGE: { readonly [K in keyof Required<LayerGives>]: 'one' | 'union' | 'by-id' | 'unique-id' } = {
  engines: 'union',
  parameters: 'by-id',
  tools: 'unique-id',
  fallback: 'one',
  protocol: 'one',
  learn: 'one',
  read: 'one',
  probe: 'one',
  probing: 'one',
  trigger: 'one',
  pads: 'one',
  samples: 'one',
  templates: 'one',
  brings: 'union',
  parts: 'one',
  controls: 'one',
  remoteControl: 'one',
  mixer: 'one',
  mix: 'one',
  light: 'one',
  effects: 'one',
  recorder: 'one',
  unclaimed: 'one',
  output: 'one',
  patchbay: 'one',
  library: 'one',
  wholePresets: 'one',
  clock: 'one',
  transport: 'one',
  sequencer: 'one',
  model: 'one',
  graph: 'one',
};

const given = (g: LayerGives): (keyof LayerGives)[] => (Object.keys(g) as (keyof LayerGives)[]).filter((k) => g[k] !== undefined);

/** What is wrong with a stack, in words: an id twice, a layer standing on one not below it, a field given twice, a tool twice. */
export function layerProblems(owner: string, layers: readonly Layer[]): string[] {
  const out: string[] = [];
  const below = new Set<string>();
  const giver = new Map<keyof LayerGives, string>();
  const tools = new Map<string, string>();
  for (const l of layers) {
    if (below.has(l.id)) out.push(`${owner}: its layer ${l.id} is stacked twice`);
    for (const r of l.requires ?? []) if (!below.has(r)) out.push(`${owner}: its layer ${l.id} stands on ${r}, which is not below it`);
    for (const k of l.overrides ?? []) if (!giver.has(k)) out.push(`${owner}: its layer ${l.id} overrides ${k}, which no layer below it gives`);
    for (const t of l.gives.tools ?? []) {
      const was = tools.get(t.id);
      if (was) out.push(`${owner}: its tool ${t.id} is given by ${was === l.id ? `${l.id} twice` : `${was} and ${l.id}`}`);
      tools.set(t.id, l.id);
    }
    for (const k of given(l.gives)) {
      if (MERGE[k] !== 'one') continue;
      const was = giver.get(k);
      if (was && !l.overrides?.includes(k)) out.push(`${owner}: ${k} is given by ${was} and ${l.id}, and ${l.id} doesn't say it overrides it`);
      giver.set(k, l.id);
    }
    below.add(l.id);
  }
  return out;
}

/** Each layer's gifts combined by `MERGE`, in the stack's order: its lists folded as a setup's are (`../layers`). */
function merged(layers: readonly Layer[]): LayerGives & { readonly engines: readonly string[] } {
  const out: Record<string, unknown> = {};
  for (const l of layers) for (const k of given(l.gives)) if (k !== 'engines' && k !== 'brings' && k !== 'parameters' && k !== 'tools') out[k] = l.gives[k];
  const each = <K extends 'engines' | 'brings' | 'parameters' | 'tools'>(k: K) => layers.map((l) => ({ layer: l.id, items: l.gives[k] as LayerGives[K] }));
  const engines = foldList(each('engines'), (e) => e, 'first').items;
  // (the pages each layer brings, gathered, each name once: the first layer's)
  const brings = foldList(each('brings'), (b) => b.name, 'first').items;
  const parameters = foldList(each('parameters'), (p) => p.id).items;
  const tools = foldList(each('tools'), (t) => t.id).items;
  return {
    ...out,
    engines,
    ...(brings.length ? { brings } : {}),
    ...(parameters.length ? { parameters } : {}),
    ...(tools.length ? { tools } : {}),
  } as LayerGives & { readonly engines: readonly string[] };
}

/**
 * The driver a device of this hardware with these layers is: the layers' gifts combined by `MERGE`, the hardware over
 * them, a capability for each layer that names one. A stack with problems (`layerProblems`) is refused, as a firmware
 * chain naming what it lacks is. What its graph says of it is read from there (decision 198), and refused where a
 * layer or the hardware declares it as well.
 */
export function stackOf(hardware: Hardware, layers: readonly Layer[]): Driver {
  const problems = layerProblems(hardware.id, layers);
  if (problems.length) throw new Error(problems.join('\n'));
  const driver: Driver = { ...merged(layers), ...hardware, capabilities: layers.flatMap((l) => (l.capability ? [l.capability] : [])) };
  const { mix, through, effects } = graphReadings(driver);
  if (mix && driver.mix) throw new Error(`${hardware.id}: its mix is declared and its graph says it: only its graph should`);
  if (effects && driver.effects) throw new Error(`${hardware.id}: its effects are declared and its graph says them: only its graph should`);
  const twice = through?.find((t) => driver.through?.some((x) => x.from === t.from && x.to === t.to));
  if (twice) throw new Error(`${hardware.id}: ${twice.from} to ${twice.to} is declared to pass and its graph says it: only its graph should`);
  return { ...driver, ...(mix ? { mix } : {}), ...(effects ? { effects } : {}), ...(through ? { through: [...(driver.through ?? []), ...through] } : {}) };
}

/**
 * A driver with one more layer laid over it (decision 212): a list gathered by id, any other field the layer's in the
 * driver's place, and its jacks where they are given. What the graph says of the device is read again where the layer
 * gives another graph and the driver's own said none.
 */
export function laidOver(driver: Driver, layer: Layer, jacks: Driver['jacks'] = driver.jacks): Driver {
  const { engines, brings, parameters, tools } = merged([{ id: 'driver', gives: driver }, layer]);
  const next: Driver = {
    ...driver,
    ...layer.gives,
    engines,
    ...(brings ? { brings } : {}),
    ...(parameters ? { parameters } : {}),
    ...(tools ? { tools } : {}),
    ...(jacks ? { jacks } : {}),
    capabilities: [...driver.capabilities, ...(layer.capability ? [layer.capability] : [])],
  };
  if (!layer.gives.graph) return next;
  const { mix, through, effects } = graphReadings(next);
  return { ...next, ...(mix ? { mix } : {}), ...(effects ? { effects } : {}), ...(through && !driver.graph ? { through: [...(driver.through ?? []), ...through] } : {}) };
}

/**
 * A host's layer implementing an engine (decision 155): this computer renders its voices, by the code the engine
 * brings. An engine with no implementation is refused: a device has it, nothing here renders it.
 */
export function implementsEngine(engine: EnginePackage): Layer {
  if (!engine.implementation) throw new Error(`the engine ${engine.id} has no implementation: only a device that has it renders it`);
  return {
    id: `engine:${engine.id}`,
    capability: { what: `Renders ${engine.label}’s voices here, heard on its output`, tier: 'read', standing: 'done', via: engine.implementation.via },
    gives: { engines: [engine.id], ...(engine.brings?.length ? { brings: engine.brings } : {}) },
  };
}

/** Whether a driver renders voices here, implementing an engine (decision 155): this computer's, whose voices its keys play. */
export const rendersHere = (driver: Pick<Driver, 'engines' | 'host'> | undefined): boolean => !!driver?.host && driver.engines.length > 0;

/** How a driver holds an engine (decision 155): implemented where the driver is this computer's, else a capability of its device. */
export const engineHold = (driver: Pick<Driver, 'engines' | 'host'>, engine: string): EngineHold | undefined =>
  driver.engines.includes(engine) ? (driver.host ? 'implementation' : 'capability') : undefined;
