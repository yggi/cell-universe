// A worker asked and answered by id: made when first asked, each request's answer the message carrying its id. A worker
// that fails (its module doesn't load, it throws outside a request, it runs out of memory) rejects every request still
// waiting and is made afresh on the next, so no caller waits forever.

/** A function asking a worker: the message (its `id` filled in here) and what to transfer, its answer by that id. */
export function workerRpc<To extends { readonly id: number }, From extends { readonly id: number }>(
  make: () => Worker,
  what: string,
): (message: Omit<To, 'id'>, transfer?: Transferable[]) => Promise<From> {
  let worker: Worker | undefined;
  let next = 0;
  const waiting = new Map<number, { resolve: (m: From) => void; reject: (e: Error) => void }>();
  const failed = (why: string) => {
    worker?.terminate();
    worker = undefined;
    const e = new Error(`${what} stopped: ${why}`);
    for (const w of waiting.values()) w.reject(e);
    waiting.clear();
  };
  return (message, transfer = []) => {
    if (!worker) {
      worker = make();
      worker.onmessage = (e: MessageEvent<From>) => {
        waiting.get(e.data.id)?.resolve(e.data);
        waiting.delete(e.data.id);
      };
      worker.onerror = (e) => failed(e.message || 'it failed');
      worker.onmessageerror = () => failed('a message it sent could not be read');
    }
    const id = next++;
    return new Promise<From>((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      worker!.postMessage({ ...message, id }, transfer);
    });
  };
}
