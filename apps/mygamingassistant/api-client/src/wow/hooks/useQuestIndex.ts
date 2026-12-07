import { loadQuestList } from "../lib/quests/loadQuestList";
import type { QuestList } from "../types/quests/questList";
import type { RetryableLoad } from "../types/shared/retryableLoad";
import { useRetryableLoad } from "./useRetryableLoad";

/** The quest index with the seen ids, loaded once (their own chunks) and asked for again in place if either fails. */
export function useQuestIndex(): RetryableLoad<QuestList> {
  return useRetryableLoad(loadQuestList);
}
