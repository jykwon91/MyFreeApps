import type { Mutex } from "../types/outbox/mutex";

/** A lock for async work: each piece starts once the one before has settled, whether it worked or threw. */
export function createMutex(): Mutex {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T>): Promise<T> => {
    const run = tail.then(work, work);
    tail = run.catch(() => undefined);
    return run;
  };
}
