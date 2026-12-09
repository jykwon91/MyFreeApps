import { packedDayText } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/packedDayText";

interface DungeonQuestsBisStaleNoteProps {
  /** When this browser last packed lists into the addon, if a list it packed has changed or gone since; else null. */
  changedSince: number | null;
}

/** "A list you packed has changed": the game still has the lists from the last download. */
export default function DungeonQuestsBisStaleNote({ changedSince }: DungeonQuestsBisStaleNoteProps) {
  if (changedSince === null) return null;
  return (
    <p role="status" className="text-sm font-medium" data-testid="dungeon-quests-bis-stale">
      A list you packed has changed since this browser last downloaded the addon ({packedDayText(changedSince)}). Download
      again and unzip it over the old one so the game has it; <code>/reload</code> then picks it up.
    </p>
  );
}
