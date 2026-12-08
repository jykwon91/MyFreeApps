import { QUESTS_PATH } from "../../data/quests/questsConfig";

/** The canonical URL for a quest's detail page. */
export function questPageHref(questId: number): string {
  return `${QUESTS_PATH}/${questId}`;
}
