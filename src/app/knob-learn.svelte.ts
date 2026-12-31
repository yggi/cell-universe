// A controller's controls bound to instruments' knobs, kept on the setup the app runs on (decision 129, after 115): the
// person asks a knob to learn, the next control change heard on any input binds it on that setup's page, and from then on
// that control turns the knob wherever the instrument plays, on its page and on every voice of it in a performance. A
// controller with no page is added as a device, and with no setup loaded, one is made of what is plugged in and loaded,
// in the same change with its one Undo. It only listens: nothing here sends.
import type { Tapped } from '../web/local/midi';
import { devicePage, setupFrontmatter, withKey, type Found, type SetupControl, type SetupPage } from '../core';
import { bindingOf, controlFor, controlOf, controlsHeard, keptBindingsOf, movedBindings, withControl, withoutControl, type Heard, type KnobTarget } from '../core/perform/learn';
import { change } from './changes.svelte';
import { devices } from './devices.svelte';
import { keepJson, keptRecord } from './kept';
import { now, session } from './session.svelte';
import { ccNamed, channelOf } from './names.svelte';
import { setups } from './setups.svelte';

/** Where decision 115 kept bindings in this browser, by score: moved onto the loaded setup once their controller is a device's. */
const KEPT = 'performance.knob-bindings';

type Turn = (c: SetupControl, share: number) => void;

class KnobLearn {
  /** The knob waiting for a control. */
  learning = $state<KnobTarget | null>(null);
  #turns = new Set<Turn>();
  #stop: (() => void) | null = null;
  #moving = false;

  /** The controls of the setup the app runs on. */
  controls(): readonly SetupControl[] {
    return setups.loadedPage()?.controls ?? [];
  }
  controlOf(t: KnobTarget): SetupControl | undefined {
    return controlFor(this.controls(), t);
  }
  isLearning(t: KnobTarget): boolean {
    return !!this.learning && this.learning.to === t.to && this.learning.knob === t.knob;
  }
  /** A control's device by its title. */
  deviceTitle(c: SetupControl): string {
    return session.library?.pages.get(c.from)?.title ?? c.from;
  }

  /** Waits for the next control change to bind to a knob; MIDI is asked for when it isn't yet. */
  async learn(t: KnobTarget): Promise<void> {
    this.learning = { to: t.to, knob: t.knob };
    await devices.connect();
    this.#listen();
  }
  cancel(): void {
    this.learning = null;
    this.#listen();
  }
  /** The control a knob is bound to let go of, on the loaded setup's page, with an Undo. */
  unbind(t: KnobTarget): Promise<boolean> {
    const page = setups.loadedPage();
    const c = page && controlFor(page.controls ?? [], t);
    if (!page || !c) return Promise.resolve(false);
    return change('Letting a control go…', async () => ({
      say: `${t.knob} is no longer turned by ${this.deviceTitle(c)} on ${page.title}.`,
      write: [{ path: `${page.name}.md`, data: await this.#withControls(page, withoutControl(page.controls ?? [], t)) }],
    }));
  }

  /** A view turning knobs as the controls bound to them move, until the returned function lets go: given every control heard. */
  attach(turn: Turn): () => void {
    this.#turns.add(turn);
    this.#listen();
    return () => {
      this.#turns.delete(turn);
      this.#listen();
    };
  }

  /** A setup's page with its controls, and with the devices they come from among its devices. */
  async #withControls(page: SetupPage, controls: readonly SetupControl[]): Promise<string> {
    const names = [...new Set([...page.devices, ...controls.map((c) => c.from)])];
    const yaml = setupFrontmatter(page.title, '', { devices: names, routes: page.routes, controls });
    let r = withKey(await session.textOf(page.name), 'controls', yaml.controls);
    if ('text' in r && names.length !== page.devices.length) r = withKey(r.text, 'devices', yaml.devices);
    if ('problem' in r) throw new Error(`${page.title}: ${r.problem}`);
    return r.text;
  }

  /** The device page a port is, by an input's id. */
  #deviceAt(id: string): string | undefined {
    const found = devices.foundAt('rx', id);
    return found && devices.pageFor(found)?.name;
  }
  /** The device page a port is, by an input's label, as decision 115 kept a binding's port. */
  #deviceLabelled(label: string): string | undefined {
    const found = devices.found.find((f) => f.input && devices.portLabel('rx', f.input.id) === label);
    return found && devices.pageFor(found)?.name;
  }

  /** A control bound on the loaded setup, the controller added and a setup made of what is plugged in where either is missing. */
  #bind(t: KnobTarget, found: Found, heard: Heard): Promise<boolean> {
    const page = devices.pageFor(found);
    const added = page ? undefined : devicePage({ midi: found }, now());
    const from = page?.name ?? added!.path.slice(0, -3);
    const title = page?.title ?? found.name;
    const c = bindingOf(from, heard, t);
    const setup = setups.loadedPage();
    let made: string | undefined;
    return change(`Binding ${t.knob}…`, async () => {
      const said = `${t.knob} is turned by ${ccNamed(from, c) ?? `CC ${c.cc}`} on ${title}, ${channelOf(from, c.channel)}`;
      if (setup)
        return {
          say: `${said}, on ${setup.title}.`,
          write: [...(added ? [added] : []), { path: `${setup.name}.md`, data: await this.#withControls(setup, withControl(setup.controls ?? [], c)) }],
        };
      const shape = setups.current();
      const { name, file } = setups.saved(`${title} setup`, { ...shape, devices: [...new Set([...shape.devices, from])], controls: [c] });
      made = name;
      return { say: `${said}, on ${name}, made of what is plugged in and loaded.`, write: [...(added ? [added] : []), file] };
    }).then((ok) => {
      if (ok && made) setups.setLoaded(made);
      return ok;
    });
  }

  /** Bindings this browser kept by score (decision 115) moved onto the loaded setup, those whose controller is a device's now. */
  #move(): void {
    const page = setups.loadedPage();
    const kept = keptBindingsOf(keptRecord(KEPT));
    if (!page || !kept.length || this.#moving) return;
    const { controls, moved, left } = movedBindings(page.controls ?? [], kept, (port) => this.#deviceLabelled(port));
    if (!moved) return;
    this.#moving = true;
    void change('Moving controls onto the setup…', async () => ({
      say: `${moved} control${moved === 1 ? '' : 's'} kept in this browser moved onto ${page.title}.`,
      write: [{ path: `${page.name}.md`, data: await this.#withControls(page, controls) }],
    })).then((ok) => {
      this.#moving = false;
      if (ok) keepJson(KEPT, left.length ? { left: left.map(({ port, channel, cc, to, knob }) => ({ to, knob, control: { port, channel, cc } })) } : undefined);
    });
  }

  /** Listening only while a knob learns or a view turns knobs. */
  #listen(): void {
    const wanted = !!this.learning || this.#turns.size > 0;
    if (wanted && !this.#stop && devices.midi) this.#stop = devices.tap((m) => this.#take(m));
    else if (!wanted && this.#stop) {
      this.#stop();
      this.#stop = null;
    }
    if (wanted && devices.midi) this.#move();
  }

  #take(m: Tapped): void {
    if (m.dir !== 'rx') return;
    const heard = controlOf(m.data, m.id);
    if (!heard) return;
    const l = this.learning;
    if (l) {
      const found = devices.foundAt('rx', m.id);
      if (!found) return;
      this.learning = null;
      void this.#bind(l, found, heard.control);
      return;
    }
    const from = this.#deviceAt(m.id);
    if (!from) return;
    for (const c of controlsHeard(this.controls(), from, heard.control)) for (const turn of this.#turns) turn(c, heard.share);
  }
}

export const knobLearn = new KnobLearn();
