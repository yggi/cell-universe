// The app's side of the agent bridge (decision 057): this tab links to the bridge on 127.0.0.1, sends it the tools the
// providers declare, runs each call it is sent and posts the answer back. Whether it links, the port and the code are
// this browser's (decision 050), never the library's.
import { BRIDGE_PORT, checkArgs, type ToolAnswer, type ToolCall, type ToolSpec } from '../core';
import { agentTools } from './contrib';
import { keepJson, keptRecord } from './kept';

/** Where the link stands: off; waiting for the bridge; linked; refused (a wrong code, or the bridge stopped); another tab took it. */
export type LinkState = 'off' | 'waiting' | 'linked' | 'refused' | 'replaced';

interface Kept {
  readonly on: boolean;
  readonly port: number;
  readonly code: string;
}

function kept(): Kept {
  const k = keptRecord('agent');
  return { on: !!k.on, port: Number.isInteger(k.port) ? (k.port as number) : BRIDGE_PORT, code: typeof k.code === 'string' ? k.code : '' };
}

/** How often a call still running tells the bridge so, well inside the bridge's 30 s wait. */
const WORKING_MS = 10_000;
/** The longest a call is waited on (a question the person never answers, a step that never settles): then the agent is told, and the heartbeat stops. */
const CALL_MS = 10 * 60_000;

class AgentLink {
  on = $state(false);
  port = $state(BRIDGE_PORT);
  code = $state('');
  state = $state<LinkState>('off');
  /** How many calls this tab has answered since it linked, and the last one's tool. */
  calls = $state(0);
  last = $state('');
  #source: EventSource | null = null;

  constructor() {
    Object.assign(this, kept());
  }

  get #base(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  #keep(): void {
    keepJson('agent', { on: this.on, port: this.port, code: this.code });
  }

  /** Links again when it was on as the app was last left. */
  resume(): void {
    if (this.on && this.code) this.#open();
  }

  /** Links with this port and code, kept for next time. */
  start(port: number, code: string): void {
    this.port = port;
    this.code = code.trim();
    this.on = true;
    this.#keep();
    this.#open();
  }

  /** Unlinks, and stays unlinked next time. */
  stop(): void {
    this.on = false;
    this.#keep();
    this.#close('off');
  }

  #close(state: LinkState): void {
    this.#source?.close();
    this.#source = null;
    this.state = state;
  }

  #open(): void {
    this.#close('waiting');
    if (typeof EventSource === 'undefined') return;
    const source = new EventSource(`${this.#base}/link?code=${encodeURIComponent(this.code)}`);
    this.#source = source;
    source.addEventListener('hello', () => {
      this.state = 'linked';
      this.calls = 0;
      void this.#post('tools', { tools: specs() });
    });
    source.addEventListener('call', (e) => void this.#answer((e as MessageEvent<string>).data));
    source.addEventListener('replaced', () => this.#close('replaced'));
    // a stream that is closed for good was refused; one still connecting waits for the bridge to come back
    source.onerror = () => {
      if (source !== this.#source) return;
      if (source.readyState === EventSource.CLOSED) this.#close('refused');
      else this.state = 'waiting';
    };
  }

  async #post(path: 'tools' | 'answer', body: unknown): Promise<void> {
    try {
      await fetch(`${this.#base}/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-cell-universe-code': this.code },
        body: JSON.stringify(body),
      });
    } catch {
      // the bridge went away: the stream says so, and the call fails there in its time
    }
  }

  /** A call as the bridge sent it, run and answered; one that isn't a call is answered as an error, if it has an id to answer. */
  async #answer(data: string): Promise<void> {
    let call: ToolCall;
    try {
      call = JSON.parse(data) as ToolCall;
      if (typeof call?.name !== 'string') throw new Error('no tool named');
    } catch (e) {
      const id = (() => {
        try {
          return (JSON.parse(data) as { id?: unknown })?.id;
        } catch {
          return undefined;
        }
      })();
      if (id !== undefined) await this.#post('answer', { id, text: `The app couldn't read this call: ${e instanceof Error ? e.message : String(e)}.`, error: true });
      return;
    }
    this.calls++;
    this.last = call.name;
    // a call that takes a while says so, so the bridge waits on (a sequence on the app's clock, a question asked first)
    let said = '';
    const working = (text = said) => {
      said = text;
      void this.#post('answer', { id: call.id, working: true, text });
    };
    const beat = setInterval(working, WORKING_MS);
    let ceiling: ReturnType<typeof setTimeout> | undefined;
    const gaveUp = new Promise<ToolAnswer>((resolve) => {
      ceiling = setTimeout(
        () => resolve({ id: call.id, text: `${call.name} was still unfinished after ${CALL_MS / 60_000} minutes; it may yet finish in the app, unreported.`, error: true }),
        CALL_MS,
      );
    });
    try {
      await this.#post('answer', await Promise.race([runCall(call, working), gaveUp]));
    } finally {
      clearInterval(beat);
      clearTimeout(ceiling);
    }
  }
}

/** The tools as the bridge lists them. */
const specs = (): ToolSpec[] =>
  agentTools().map((t) => ({ name: t.name, ...(t.title ? { title: t.title } : {}), description: t.description, inputSchema: t.input, readOnly: !!t.readOnly }));

/** Runs a call: its arguments checked first, what went wrong said to the agent. */
export async function runCall(call: ToolCall, working: (text: string) => void = () => {}): Promise<ToolAnswer> {
  const tool = agentTools().find((t) => t.name === call.name);
  if (!tool) return { id: call.id, text: `This app has no tool ${call.name}.`, error: true };
  const problem = checkArgs(tool.input, call.arguments);
  if (problem) return { id: call.id, text: `${call.name}: ${problem}.`, error: true };
  try {
    return { id: call.id, text: await tool.run(call.arguments ?? {}, working) };
  } catch (e) {
    return { id: call.id, text: e instanceof Error ? e.message : String(e), error: true };
  }
}

export const agent = new AgentLink();
