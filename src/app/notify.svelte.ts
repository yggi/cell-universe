// What the app tells the person (decision 023): one list of notices, the ui layer's (cell-ui's `Notices`),
// shown by its toaster and its bell in the bar.
import { Notices, type Notice, type NoticeTone as Tone } from '@yggi/cell-ui/ui';

export type { Notice, Tone };
export const notices = new Notices();
export const notify = (text: string, tone?: Tone, action?: Notice['action']) => notices.notify(text, tone, action);
