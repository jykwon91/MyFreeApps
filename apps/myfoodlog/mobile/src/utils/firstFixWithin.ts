/** Resolves to what `lookup` gives, or to null when it hasn't answered within `limitMs` (the lookup's late answer is dropped). */
export async function firstFixWithin<T>(lookup: () => Promise<T>, limitMs: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), limitMs);
  });
  try {
    return await Promise.race([lookup(), timedOut]);
  } finally {
    clearTimeout(timer);
  }
}
