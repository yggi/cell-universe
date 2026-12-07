// A WAV file written in OPFS as it is recorded (decisions 024 and 088), in a worker: a sync access handle, its header
// first with no count and again with it at the end, flushed each second, so a stalled page loses nothing and a crashed
// tab leaves its file on disk. Shared by the take recorder and the background recorder.

import { wavHeader, wavSamples, type WavFormat } from '../../core';

/** The worker-only handle (the DOM's types lack it): writes at an offset, synchronously. */
interface FileSystemSyncAccessHandle {
  write(data: Uint8Array, options: { at: number }): number;
  truncate(size: number): void;
  flush(): void;
  close(): void;
}

export class WavFile {
  frames = 0;
  private at = 44;
  private flushed = 0;
  private constructor(
    private readonly handle: FileSystemSyncAccessHandle,
    readonly path: string,
    readonly format: WavFormat,
    readonly channels: number,
    readonly rate: number,
  ) {}

  /** A new file `name` in the folder `dir` under the origin's root, made or emptied. */
  static async open(dir: string, name: string, format: WavFormat, channels: number, rate: number): Promise<WavFile> {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle(dir, { create: true });
    const file = (await folder.getFileHandle(name, { create: true })) as FileSystemFileHandle & { createSyncAccessHandle(): Promise<FileSystemSyncAccessHandle> };
    const handle = await file.createSyncAccessHandle();
    handle.truncate(0);
    handle.write(wavHeader(format, channels, rate, 0), { at: 0 });
    return new WavFile(handle, `${dir}/${name}`, format, channels, rate);
  }

  /** Frames appended, one array a channel; flushed once a second of them is unflushed (a second at most lost to a crash). */
  append(chunk: readonly Float32Array[]): void {
    const { bytes } = wavSamples(this.format, chunk);
    this.handle.write(bytes, { at: this.at });
    this.at += bytes.length;
    this.frames += chunk[0]?.length ?? 0;
    if (this.frames - this.flushed > this.rate) ((this.flushed = this.frames), this.handle.flush());
  }

  /** The header's count written, and the file let go. */
  close(): void {
    this.handle.write(wavHeader(this.format, this.channels, this.rate, this.frames), { at: 0 });
    this.handle.flush();
    this.handle.close();
  }
}
