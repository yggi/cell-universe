// A trace the MIDI log recorded, stopped and kept (decision 027): named in a dialog, or dropped. From the log's view
// and from the MIDI tab alike (decision 074).
import { dialogs } from './dialogs.svelte';
import { midiLog } from './midilog.svelte';

export async function keepRecording(): Promise<void> {
  const n = midiLog.recording?.count ?? 0;
  if (!n) {
    await midiLog.stopRecording(null);
    return;
  }
  const title = await dialogs.text({
    title: 'Keep the trace',
    body: `${n} message${n === 1 ? '' : 's'}, kept as they went over the wire, under traces/ as a page and a .midi-trace.json beside it. Say what you did while it recorded.`,
    label: 'Title',
    value: '',
    placeholder: 'Components sends a pack',
    confirm: 'Keep',
    cancel: 'Drop it',
  });
  await midiLog.stopRecording(title ? { title } : null);
}
