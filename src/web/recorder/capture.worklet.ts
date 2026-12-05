// The capture's AudioWorklet: it copies its input in blocks of 512 frames and transfers them to the recorder worker over
// the port it is handed, never to the page (decision 024): a stalled page loses no samples.

declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, ctor: new () => AudioWorkletProcessor): void;

const BLOCK = 512;

class Capture extends AudioWorkletProcessor {
  private out: MessagePort | undefined;
  private block: Float32Array[] = [];
  private at = 0;

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent<{ audio: MessagePort }>) => (this.out = e.data.audio);
    void sampleRate;
  }

  process(inputs: Float32Array[][]): boolean {
    const input = inputs[0];
    if (!input || input.length === 0 || !this.out) return true;
    if (this.block.length !== input.length) ((this.block = input.map(() => new Float32Array(BLOCK))), (this.at = 0));
    const n = input[0]!.length;
    let i = 0;
    while (i < n) {
      const take = Math.min(n - i, BLOCK - this.at);
      for (let c = 0; c < input.length; c++) this.block[c]!.set(input[c]!.subarray(i, i + take), this.at);
      this.at += take;
      i += take;
      if (this.at === BLOCK) {
        const full = this.block;
        this.out.postMessage(
          full,
          full.map((b) => b.buffer),
        );
        this.block = input.map(() => new Float32Array(BLOCK));
        this.at = 0;
      }
    }
    return true;
  }
}

registerProcessor('cell-universe-capture', Capture);
