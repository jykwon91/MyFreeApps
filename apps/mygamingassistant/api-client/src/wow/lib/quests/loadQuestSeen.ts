import type { QuestSeenFile } from "../../types/quests/questSeenFile";

let cached: Promise<QuestSeenFile> | null = null;

/** The quest-seen overlay file, loaded once and cached. */
export function loadQuestSeen(): Promise<QuestSeenFile> {
  if (!cached) {
    cached = import("../../data/quests/questSeen.json").then(
      (m) => m.default as unknown as QuestSeenFile,
    );
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}
