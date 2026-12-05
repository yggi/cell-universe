// Audition: a WAV file's bytes played through Web Audio, one at a time.
let context: AudioContext | null = null;
let playing: AudioBufferSourceNode | null = null;

export async function play(wav: Uint8Array): Promise<void> {
  context ??= new AudioContext();
  await context.resume();
  playing?.stop();
  const buffer = await context.decodeAudioData(wav.slice().buffer as ArrayBuffer);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
  playing = source;
}

export function stop(): void {
  playing?.stop();
  playing = null;
}

export function download(bytes: Uint8Array, name: string, type: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
