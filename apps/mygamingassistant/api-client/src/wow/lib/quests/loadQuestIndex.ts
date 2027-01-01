import { decodeQuestIndex } from "./decodeQuestIndex";
import type { QuestIndexFile } from "../../types/quests/questIndexFile";
import type { QuestIndex } from "../../types/quests/questIndex";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** The quest index, loaded once in its own chunk (a failed load is tried again next time). */
export const loadQuestIndex = memoizeUntilFailure<QuestIndex>(() =>
  import("../../data/quests/questIndex.json").then((file) =>
    decodeQuestIndex(file.default as unknown as QuestIndexFile),
  ),
);
