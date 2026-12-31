/**
 * What a device calls what passes on its wire (decision 212), in one place: a message is followed as the device's state is
 * (`follow`), so the log, a check and an agent say of it what a face shows: the parameter it sets, of the program that
 * plays where one number means two things, and its value in words where it has any. Pure.
 */
import { follow, valueWords, type DeviceParameter, type ParameterState } from './state';

export interface HeardAs {
  readonly parameter: DeviceParameter;
  readonly name: string;
  readonly value: number;
  /** Its value in words, where they say more than the number. */
  readonly words?: string;
}

/** What a message sets on a device, by name; nothing where no parameter of it is reached, or where a program it can't name was called. */
export function heardAs(state: ParameterState, parameters: readonly DeviceParameter[], data: ArrayLike<number>, channels: Readonly<Record<string, number>>): HeardAs | undefined {
  const next = follow(state, parameters, data, channels, 'heard', '');
  if (next === state) return undefined;
  const parameter = parameters.find((p) => next.values[p.id] && next.values[p.id] !== state.values[p.id]);
  if (!parameter) return undefined;
  const value = next.values[parameter.id]!.value;
  const words = valueWords(parameter, value);
  return { parameter, name: parameter.name, value, ...(words === String(value) ? {} : { words }) };
}

/** Messages named one after another, each after those before it: a program heard names the controls after it. */
export function namerOf(
  state: ParameterState,
  parameters: readonly DeviceParameter[],
  channels: Readonly<Record<string, number>>,
): (data: ArrayLike<number>) => HeardAs | undefined {
  let now = state;
  return (data) => {
    const said = heardAs(now, parameters, data, channels);
    now = follow(now, parameters, data, channels, 'heard', '');
    return said;
  };
}

/** A channel in words, or several: by the name of the part on it, its number after. */
export function channelWords(channel: number | readonly number[], part: (channel: number) => string | undefined): string {
  if (typeof channel !== 'number') return channel.some(part) ? channel.map((c) => channelWords(c, part)).join(', ') : `ch ${channel.join('+')}`;
  if (!channel) return 'as played';
  const name = part(channel);
  return name ? `${name} · ch ${channel}` : `ch ${channel}`;
}
