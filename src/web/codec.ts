// What core is handed by the browser: DEFLATE both ways (Compression Streams, 'deflate-raw'), SHA-256 and a P-256 signature checked (Web Crypto).
import type { Deflate, Inflate, Sha256 } from '../core';

async function through(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([data as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export const inflate: Inflate = (raw) => through(raw, new DecompressionStream('deflate-raw'));
export const deflate: Deflate = (data) => through(data, new CompressionStream('deflate-raw'));
export const sha256: Sha256 = async (data) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', data as BufferSource))].map((b) => b.toString(16).padStart(2, '0')).join('');

const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));

/**
 * Whether an ECDSA P-256 signature (r || s, hex) over data's SHA-256 verifies against a public point (uncompressed, hex),
 * as openssl signs a firmware and the unit checks it (decision 161). Web Crypto hashes what it is given, so it is given
 * the data itself.
 */
export async function verifyP256(point: string, signature: string, data: Uint8Array): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey('raw', unhex(point) as BufferSource, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unhex(signature) as BufferSource, data as BufferSource);
  } catch {
    return false;
  }
}
