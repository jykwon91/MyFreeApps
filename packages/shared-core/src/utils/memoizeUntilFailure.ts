/**
 * Runs `load` the first time the returned function is called and hands every later call the same promise. A load that fails
 * is forgotten, so the next call tries again; one that succeeds is kept for good.
 */
export function memoizeUntilFailure<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null;
  return () => {
    if (pending === null) {
      const attempt = load();
      pending = attempt;
      attempt.catch(() => {
        if (pending === attempt) pending = null;
      });
    }
    return pending;
  };
}
