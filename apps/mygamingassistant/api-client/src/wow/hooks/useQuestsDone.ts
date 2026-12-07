import { useSyncExternalStore } from "react";
import { QUESTS_DONE_STORAGE_KEY } from "../data/dungeons/questProgressConfig";
import { createIdSetStore } from "../lib/checklists/createIdSetStore";

function isQuestId(value: unknown): value is number {
  return Number.isInteger(value);
}

// One store for every caller: on the phone the dungeon screen under a quest stays mounted.
const store = createIdSetStore(QUESTS_DONE_STORAGE_KEY, isQuestId);

/**
 * The quests you've ticked as done on this device: one list for every page (a quest ticked on one dungeon
 * page is done on all of them). `setDone` returns the way to take the change back.
 */
export function useQuestsDone(): {
  done: ReadonlySet<number>;
  setDone: (ids: readonly number[], value: boolean) => () => void;
} {
  const done = useSyncExternalStore(store.subscribe, store.read);
  return { done, setDone: store.set };
}
