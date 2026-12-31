/**
 * What a device offers beyond its remote control (decision 146, cell-universe#113): the tools its page has, each by id
 * and words, in the Do group it stands in (Use, Edit or Manage, decision 091), the roles it serves (decision 130) and
 * whether it needs the device there. A driver's layer gives them, so a release that lacks the layer lacks the tool;
 * the app maps each id to its view, and a part of the device's look may name the tool a tap on it opens. Pure.
 */
import type { Driver } from './driver';
import type { Role } from './roles';

/** The Do side's groups (decision 091): played or set live, a sound edited or made, what it holds kept and given back. */
export type ToolGroup = 'control' | 'edit' | 'manage';

/** The pages of Edit, by what of a device each changes (decision 215): what it plays with, what it plays, what plays and sets it. */
export type EditPage = 'voices' | 'sequences' | 'controls';

export interface DeviceTool {
  /** Its id, the same in the app's view for it and on the look's part that opens it. */
  readonly id: string;
  readonly label: string;
  readonly group: ToolGroup;
  /** The page of Edit it is a section of (decision 215); none for one with a page of its own. */
  readonly page?: EditPage;
  /** The app's icon by name; one it lacks draws none. */
  readonly icon?: string;
  /** The device's roles it serves (decision 130): a role's card offers it. */
  readonly roles: readonly Role[];
  /** What it does, in a line. */
  readonly hint?: string;
  /** Only while the device is there; else offline too, on what was last read. */
  readonly online?: boolean;
}

/** The most parts a look has (cell-universe#113): a likeness, never a drawing to scale. */
export const LOOK_PARTS = 12;

/** What is wrong with a driver's tools and its look's links to them: an id twice, a part naming none, a look too busy. */
export function toolProblems(driver: Pick<Driver, 'id' | 'tools' | 'look' | 'remoteControl'>): string[] {
  const declared = (driver.tools ?? []).map((t) => t.id);
  const ids = toolsOf(driver).map((t) => t.id);
  const twice = declared.filter((id, i) => declared.indexOf(id) !== i);
  const parts = driver.look?.parts ?? [];
  return [
    ...twice.map((id) => `${driver.id}: its tool ${id} is declared twice`),
    ...parts.flatMap((p, i) => (p.tool && !ids.includes(p.tool) ? [`${driver.id}: its look's part ${i + 1} opens ${p.tool}, a tool it doesn't declare`] : [])),
    ...(parts.length > LOOK_PARTS ? [`${driver.id}: its look has ${parts.length} parts, past ${LOOK_PARTS}`] : []),
  ];
}

/** The remote control as a tool (decision 020): every driver that declares one has it, unless it declares its own `remote`. */
export const REMOTE_TOOL: DeviceTool = {
  id: 'remote',
  label: 'Remote',
  group: 'control',
  icon: 'play',
  roles: ['synthesizer', 'sampler', 'effect', 'control', 'visual'],
  hint: 'played and set live, as its face stands',
  online: true,
};

/** A driver's tools: those its layers give, the remote control first where it has one. */
export function toolsOf(driver: Pick<Driver, 'tools' | 'remoteControl'> | undefined): readonly DeviceTool[] {
  const own = driver?.tools ?? [];
  return driver?.remoteControl && !own.some((t) => t.id === REMOTE_TOOL.id) ? [REMOTE_TOOL, ...own] : own;
}
