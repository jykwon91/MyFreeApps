import type { QuestList } from "../../types/quests/questList";
import { loadQuestIndex } from "./loadQuestIndex";
import { loadQuestSeen } from "./loadQuestSeen";

/** The quest index and the "seen in game" ids, together: the list isn't right until both are in, and a failure of either is retried. */
export async function loadQuestList(): Promise<QuestList> {
  const [index, seen] = await Promise.all([loadQuestIndex(), loadQuestSeen()]);
  return { index, seenIds: new Set(Object.keys(seen.quests).map(Number)) };
}
