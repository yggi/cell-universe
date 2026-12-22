// A parameter set at a node of a device's stage (decision 200): sent as the person turns it, at most one message a
// parameter every 30 ms with its latest value last, asked first where the allowance says (decision 073), and known as
// sent by the wire (decision 074). What recalls a set of the device's own is asked as its driver says.
import { messagesFor, type DevicePage, type DeviceParameter } from '../../core';
import { devices } from '../devices.svelte';
import { channelsSet } from '../drivers/channels';
import { notify } from '../notify.svelte';

const LEAST_MS = 30;

class DeviceStage {
  #waiting = new Map<string, { timer: ReturnType<typeof setTimeout>; to: number | undefined }>();

  set(page: DevicePage, parameter: DeviceParameter, to: number): void {
    const key = `${page.name}\n${parameter.id}`;
    const waits = this.#waiting.get(key);
    if (waits) return void (waits.to = to);
    void this.#send(page, parameter, to);
    const wait = { timer: setTimeout(() => this.#due(key, page, parameter), LEAST_MS), to: undefined as number | undefined };
    this.#waiting.set(key, wait);
  }
  #due(key: string, page: DevicePage, parameter: DeviceParameter): void {
    const { to } = this.#waiting.get(key)!;
    this.#waiting.delete(key);
    if (to !== undefined) this.set(page, parameter, to);
  }
  async #send(page: DevicePage, parameter: DeviceParameter, to: number): Promise<void> {
    const messages = messagesFor([{ parameter, to }], channelsSet(page));
    if (!messages.length) return;
    if (!devices.foundFor(page)) return void notify(`${page.title} is not plugged in: nothing sent.`, 'warn');
    if (!(await devices.allows(page, messages, 'person', `${parameter.name} on ${page.title}.`))) return;
    if (!messages.every((m) => devices.play(page, m, undefined, 'person', true))) notify(`${parameter.name} was not sent to ${page.title}.`, 'warn');
  }
}
export const deviceStage = new DeviceStage();
