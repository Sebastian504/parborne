/**
 * Long series as the server keeps them: base64 of gzipped JSON. Free of browser and server APIs
 * beyond those both have.
 */

export async function pack(value: unknown): Promise<string> {
  const stream = new Response(JSON.stringify(value)).body!.pipeThrough(
    new CompressionStream('gzip'),
  );
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
}

export async function unpack(packed: string): Promise<unknown> {
  const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
  const gunzip = new DecompressionStream('gzip');
  const writer = gunzip.writable.getWriter();
  // the read below tells of a failure: here it would be told twice
  void writer
    .write(bytes)
    .then(() => writer.close())
    .catch(() => undefined);
  return new Response(gunzip.readable).json();
}

/** A trace as the steps between its positions, which pack to a fraction of the positions */
export const packTrace = (trace: readonly number[]): Promise<string> =>
  pack(trace.map((v, i) => v - (trace[i - 1] ?? 0)));

export async function unpackTrace(packed: string): Promise<number[]> {
  let at = 0;
  return ((await unpack(packed)) as number[]).map((step) => (at += step));
}
