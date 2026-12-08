import { AsyncLocalStorage } from 'node:async_hooks';

// What the services need to know about the request they run in, without passing it through
// every call: the simulator's traffic is marked where the rows are written (docs/SIMULATOR.md).
type RequestContext = { simulated: boolean };

const storage = new AsyncLocalStorage<RequestContext>();

/** Runs the rest of the request with its context. */
export function runWithContext(context: RequestContext, next: () => void): void {
  storage.run(context, next);
}

/** True when the current request comes from the traffic simulator; false outside a request. */
export function isSimulated(): boolean {
  return storage.getStore()?.simulated ?? false;
}
