// A folder of this computer picked by the person (File System Access, desktop Chromium; cell-universe#80): whether the
// browser can, and the picker itself, so the mirror reaches the computer only through here.

type Picker = { showDirectoryPicker?: (o?: { mode?: 'read' | 'readwrite'; id?: string }) => Promise<FileSystemDirectoryHandle> };

/** Whether this browser lets a person pick a folder (desktop Chromium does; Chrome on Android is unchecked, docs/questions.md). */
export const canPickFolder = (): boolean => typeof (globalThis as Picker).showDirectoryPicker === 'function';

/** Asks the person for a folder to read and write; `id` lets the browser open where that picker last was. */
export const pickFolder = (id: string): Promise<FileSystemDirectoryHandle> => (globalThis as Picker).showDirectoryPicker!({ mode: 'readwrite', id });
