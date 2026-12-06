// What the app tells the person (decision 023): one list of notices, the ui layer's (`src/ui/notices.svelte.ts`),
// shown by its toaster and its bell in the bar.
import { Notices, type Notice, type Tone } from '../ui/notices.svelte';

export type { Notice, Tone };
export const notices = new Notices();
export const notify = (text: string, tone?: Tone, action?: Notice['action']) => notices.notify(text, tone, action);
