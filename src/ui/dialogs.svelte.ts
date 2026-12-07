// An app's own dialogs (cell-universe decision 026), in place of the browser's prompt and confirm: a question with its
// consequence said, a text typed and checked as it is typed, a choice among a few, and dialogs of the app's own kinds
// (cell-universe's pages picked from its library) drawn by a snippet it gives `Dialogs`. One at a time, the rest
// waiting; each a promise the caller awaits, answered by Escape or Cancel as "no".

export interface AskOptions {
  readonly title: string;
  /** What will happen, in a sentence or two. */
  readonly body?: string;
  /** Things listed under the body: the files a delete takes, the pages that link. */
  readonly list?: readonly string[];
  readonly confirm?: string;
  readonly cancel?: string;
  /** The confirming button in the colour of a loss. */
  readonly danger?: boolean;
  /** Drawn wide: a list to pick from. */
  readonly wide?: boolean;
  /** A box to tick beside the buttons, its label: "Don't ask again" (`askOptOut`). */
  readonly optOut?: string;
}

export interface TextOptions extends AskOptions {
  readonly label: string;
  readonly value?: string;
  readonly placeholder?: string;
  /** Why the text can't be taken, or null when it can; shown as it is typed. */
  readonly check?: (text: string) => string | null;
  /** What the text will become, shown under it (a name as it will be kept). */
  readonly shows?: (text: string) => string;
  /** Texts offered as it is typed (the parts a device already has). */
  readonly suggestions?: readonly string[];
  /** Whether nothing may be answered: an optional field cleared. */
  readonly empty?: boolean;
}

export interface ChoiceOptions extends AskOptions {
  readonly choices: readonly { readonly id: string; readonly label: string; readonly hint?: string }[];
  readonly value?: string;
}

/** A dialog of the app's own kind: what it is named by, for the snippet that draws it. */
export interface CustomOptions extends AskOptions {
  readonly kind: string;
}

type Open =
  | { readonly kind: 'ask'; readonly o: AskOptions; readonly done: (v: boolean, optedOut?: boolean) => void }
  | { readonly kind: 'text'; readonly o: TextOptions; readonly done: (v: string | null) => void }
  | { readonly kind: 'choice'; readonly o: ChoiceOptions; readonly done: (v: string | null) => void }
  | { readonly kind: 'custom'; readonly o: CustomOptions; readonly done: (v: unknown) => void };

export type OpenDialog = Open;

export class Dialogs {
  open = $state<Open | null>(null);
  #queue: (() => void)[] = [];

  #show(next: Open): void {
    if (this.open) this.#queue.push(() => (this.open = next));
    else this.open = next;
  }

  /** The dialog answered: it closes, and the next waiting opens. */
  close(): void {
    this.open = null;
    this.#queue.shift()?.();
  }

  ask(o: AskOptions): Promise<boolean> {
    return new Promise((done) => this.#show({ kind: 'ask', o, done }));
  }
  /** Whether the open dialog's opt-out box was ticked when it was answered: the dialog's view sets it. */
  /** A question with a box to tick beside it (`optOut`, "Don't ask again"): the answer and whether the box was ticked. */
  askOptOut(o: AskOptions & { readonly optOut: string }): Promise<{ readonly yes: boolean; readonly optedOut: boolean }> {
    return new Promise((done) => this.#show({ kind: 'ask', o, done: (yes, optedOut = false) => done({ yes, optedOut }) }));
  }
  text(o: TextOptions): Promise<string | null> {
    return new Promise((done) => this.#show({ kind: 'text', o, done }));
  }
  choose(o: ChoiceOptions): Promise<string | null> {
    return new Promise((done) => this.#show({ kind: 'choice', o, done }));
  }
  /** A dialog of the app's own kind, answered with what its snippet last gave (`take`), or null. */
  custom<V>(o: CustomOptions): Promise<V | null> {
    return new Promise((done) => this.#show({ kind: 'custom', o, done: done as (v: unknown) => void }));
  }
}
