import type { QuestSeenFile } from "../../types/quests/questSeenFile";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** The quest-seen overlay file, loaded once and cached. */
export const loadQuestSeen = memoizeUntilFailure<QuestSeenFile>(() =>
  import("../../data/quests/questSeen.json").then(
    (m) => m.default as unknown as QuestSeenFile,
  ),
);
