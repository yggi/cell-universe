// A file handed to the person: bytes saved through the browser's download, under a name.

/** Bytes saved as a file by the browser, under `name`. */
export function download(bytes: Uint8Array | string, name: string, type: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
