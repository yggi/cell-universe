// The host globals core may use, its whole allowance beyond ES2022 (as yggi/webmidi src/core/host.d.ts @ 7acb327 keeps
// its own): text to and from UTF-8, which every browser, worker and Node has.
declare class TextEncoder {
  encode(input?: string): Uint8Array;
}
declare class TextDecoder {
  constructor(label?: string);
  decode(input?: Uint8Array): string;
}
