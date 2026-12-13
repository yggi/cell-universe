/**
 * A driver is its hardware plus a stack of layers (decision 149): each layer one thing the device does, what it
 * is in a line (a capability the person sees) and what it gives the driver. A firmware release is one source of layers
 * (decision 077: its features, folded down its chain); this computer's driver is another (`local.ts`). How two layers'
 * gifts combine is said once, field by field (`MERGE`), so a field given twice is a mistake the stack names, never a
 * gift silently lost under a later one. Pure.
 */
import type { Capability, Driver } from './driver';
import type { Hardware } from './firmware';
import type { EngineHold, EnginePackage } from '../engines';

/** What a layer may give a driver: anything but its hardware, its capabilities (each layer's own) and its firmware. */
export type LayerGives = Partial<Omit<Driver, keyof Hardware | 'capabilities' | 'firmware'>>;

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
  sequencer: 'one',
  model: 'one',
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

/** Each layer's gifts combined by `MERGE`, in the stack's order. */
function merged(layers: readonly Layer[]): LayerGives & { readonly engines: readonly string[] } {
  const out: Record<string, unknown> = {};
  const byId = { parameters: new Map<string, unknown>(), tools: new Map<string, unknown>() };
  const engines = new Set<string>();
  // (the pages each layer brings, gathered, each name once: the first layer's)
  const brings = new Map<string, NonNullable<LayerGives['brings']>[number]>();
  for (const l of layers)
    for (const k of given(l.gives)) {
      if (k === 'engines') for (const e of l.gives.engines ?? []) engines.add(e);
      else if (k === 'brings') {
        for (const b of l.gives.brings ?? []) if (!brings.has(b.name)) brings.set(b.name, b);
      } else if (k === 'parameters' || k === 'tools') for (const x of l.gives[k] ?? []) byId[k].set(x.id, x);
      else out[k] = l.gives[k];
    }
  return {
    ...out,
    engines: [...engines],
    ...(brings.size ? { brings: [...brings.values()] } : {}),
    ...(byId.parameters.size ? { parameters: [...byId.parameters.values()] } : {}),
    ...(byId.tools.size ? { tools: [...byId.tools.values()] } : {}),
  } as LayerGives & { readonly engines: readonly string[] };
}

/**
 * The driver a device of this hardware with these layers is: the layers' gifts combined by `MERGE`, the hardware over
 * them, a capability for each layer that names one. A stack with problems (`layerProblems`) is refused, as a firmware
 * chain naming what it lacks is.
 */
export function stackOf(hardware: Hardware, layers: readonly Layer[]): Driver {
  const problems = layerProblems(hardware.id, layers);
  if (problems.length) throw new Error(problems.join('\n'));
  return { ...merged(layers), ...hardware, capabilities: layers.flatMap((l) => (l.capability ? [l.capability] : [])) };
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
