import { useEffect, useState } from "react";
import { QUESTS_STATUS } from "../data/quests/questsConfig";
import { loadQuestIndex } from "../lib/quests/loadQuestIndex";
import type { QuestIndex } from "../types/quests/questIndex";
import { reloadApp } from "../lib/platform/reloadApp";

type QuestIndexState =
  | { status: typeof QUESTS_STATUS.loading }
  | { status: typeof QUESTS_STATUS.ready; data: QuestIndex }
  | { status: typeof QUESTS_STATUS.error; retry: () => void };

/** The quest index, loaded once (its own chunk). */
export function useQuestIndex(): QuestIndexState {
  const [data, setData] = useState<QuestIndex | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    loadQuestIndex().then(
      (loaded) => live && setData(loaded),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);

  if (data) return { status: QUESTS_STATUS.ready, data };
  if (failed) return { status: QUESTS_STATUS.error, retry: reloadApp };
  return { status: QUESTS_STATUS.loading };
}
