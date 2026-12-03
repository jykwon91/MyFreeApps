/**
 * A lazy loader for one generated JSON file: `jsonFile(() => import("./x.json"))`. The import is written
 * out at the call site so both Vite and Metro (the phone app) see which file it names.
 */
export function jsonFile<T>(load: () => Promise<{ default: unknown }>): () => Promise<T> {
  return () => load().then((module) => module.default as T);
}
