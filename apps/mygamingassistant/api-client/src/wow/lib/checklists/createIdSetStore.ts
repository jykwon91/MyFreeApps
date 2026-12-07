import type { IdSetStore } from "../../types/checklists/idSetStore";
import { createStoredListeners } from "../platform/createStoredListeners";
import { createStoredValue } from "../platform/createStoredValue";
import { reportProblem } from "../platform/reportProblem";

/** The most ids one list keeps (all the Classic and Forever quests come to about 5,000). A bigger list stays in memory only. */
export const CHECKLIST_MAX_IDS = 10_000;

function nothingToUndo(): void {}

/**
 * The saved ticks under `key`: a bare JSON array of ids, the format the website has always used.
 * An id the bundled data doesn't have (a newer or older build) is kept, never dropped on a write;
 * only `clear` removes it.
 */
export function createIdSetStore<T extends string | number>(key: string, isId: (value: unknown) => value is T): IdSetStore<T> {
  const stored = createStoredValue<readonly T[]>(key, (raw) => (Array.isArray(raw) ? [...new Set(raw.filter(isId))] : null), []);
  const listeners = createStoredListeners([key]);
  let refused: { base: readonly T[]; ids: readonly T[] } | null = null;
  let view: { source: readonly T[]; set: ReadonlySet<T> } | null = null;
  let reported = false;

  function currentIds(): readonly T[] {
    const base = stored.read();
    if (refused && refused.base === base) return refused.ids;
    refused = null;
    return base;
  }

  function read(): ReadonlySet<T> {
    const source = currentIds();
    if (!view || view.source !== source) view = { source, set: new Set(source) };
    return view.set;
  }

  function commit(ids: readonly T[]): void {
    if (ids.length > CHECKLIST_MAX_IDS) {
      refused = { base: stored.read(), ids };
      if (!reported) {
        reported = true;
        reportProblem({
          code: "wow_checklist_too_big",
          description: "A checklist is too big to save on this device",
          detail: `${key}: ${ids.length} ids, the limit is ${CHECKLIST_MAX_IDS}`,
        });
      }
    } else {
      refused = null;
      // An empty list leaves no key behind, as it always has.
      if (ids.length === 0) stored.remove();
      else stored.write(ids);
    }
    listeners.notify();
  }

  function set(ids: readonly T[], value: boolean): () => void {
    const current = read();
    const changed = [...new Set(ids)].filter((id) => current.has(id) !== value);
    if (changed.length === 0) return nothingToUndo;
    const ours = new Set(changed);
    commit(value ? [...currentIds(), ...changed] : currentIds().filter((id) => !ours.has(id)));
    return () => void set(changed, !value);
  }

  return {
    read,
    subscribe: listeners.subscribe,
    set,
    toggle: (id) => set([id], !read().has(id)),
    clear: () => set([...read()], false),
  };
}
