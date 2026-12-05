// What core is handed by the browser: DEFLATE both ways (Compression Streams, 'deflate-raw') and SHA-256 (Web Crypto).
import type { Deflate, Inflate, Sha256 } from '../core';

async function through(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([data as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export const inflate: Inflate = (raw) => through(raw, new DecompressionStream('deflate-raw'));
export const deflate: Deflate = (data) => through(data, new CompressionStream('deflate-raw'));
export const sha256: Sha256 = async (data) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', data as BufferSource))].map((b) => b.toString(16).padStart(2, '0')).join('');
