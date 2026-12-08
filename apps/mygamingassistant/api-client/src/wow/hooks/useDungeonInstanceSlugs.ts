import { loadDungeonInstanceSlugs } from "../lib/quests/dungeonSlugForInstance";
import { useRetryableLoad } from "./useRetryableLoad";

/** Which dungeon page each instance id has, once loaded; null until then (and when it can't load: the name stays plain text). */
export function useDungeonInstanceSlugs(): ReadonlyMap<number, string> | null {
  const state = useRetryableLoad(loadDungeonInstanceSlugs);
  return state.status === "ready" ? state.data : null;
}
