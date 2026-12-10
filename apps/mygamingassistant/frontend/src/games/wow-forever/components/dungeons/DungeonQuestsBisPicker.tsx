import { Link } from "react-router-dom";
import { BIS_LIST_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/bisLists/bisListConfig";
import { WOW_CLASSES } from "@mygamingassistant/api-client/wow/data/classes";
import { bisListSubtitle } from "@mygamingassistant/api-client/wow/lib/bisLists/bisListText";
import { hasBisItems } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/defaultBisAddonSelection";
import { packedDayText } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/packedDayText";
import type { BisList } from "@mygamingassistant/api-client/wow/types/bisLists/bisList";
import DungeonQuestsBisStaleNote from "@/games/wow-forever/components/dungeons/DungeonQuestsBisStaleNote";

interface DungeonQuestsBisPickerProps {
  lists: readonly BisList[];
  ticked: ReadonlySet<string>;
  onToggle: (id: string) => void;
  /** When this browser last packed lists into the addon, if a list it packed has changed since; else null. */
  changedSince: number | null;
}

const BROWSER_ONLY = "Lists are saved in this browser, so download from the browser you made them in.";

function itemCount(list: BisList): string {
  const count = Object.keys(list.items).length;
  if (count === 0) return "no items yet";
  return count === 1 ? "1 item" : `${count} items`;
}

/** Which of your BiS lists the addon download packs, by class; or how to make one. */
export default function DungeonQuestsBisPicker({ lists, ticked, onToggle, changedSince }: DungeonQuestsBisPickerProps) {
  if (lists.length === 0) {
    return (
      <div className="space-y-2">
        <p className="text-muted-foreground" data-testid="dungeon-quests-bis-none">
          Make a BiS list on{" "}
          <Link to={BIS_LIST_PAGE_PATH} className="underline">
            Best gear → My lists
          </Link>{" "}
          and the download marks its items in game. {BROWSER_ONLY}
        </p>
        <DungeonQuestsBisStaleNote changedSince={changedSince} />
      </div>
    );
  }
  const classes = WOW_CLASSES.filter((c) => lists.some((l) => l.classId === c.id));
  const tickedCount = lists.filter((l) => ticked.has(l.id) && hasBisItems(l)).length;
  return (
    <fieldset className="space-y-2 min-w-0" data-testid="dungeon-quests-bis">
      <legend className="font-medium">Mark your BiS lists in game</legend>
      <p>
        Ticked lists come with the download. Their items are tagged on boss loot (need, have, or replaced once you have
        what a later list of the same spec puts there), a boss names the slots you still need, and <code>/mgadq bis</code>{" "}
        lists them by dungeon, with how to get the ones no dungeon boss drops. Only lists for the class you&apos;re playing
        count, and every ticked one for that class does.
      </p>
      {classes.map((c) => (
        <div key={c.id} className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">{c.name}</p>
          {lists
            .filter((l) => l.classId === c.id)
            .map((l) => (
              <label key={l.id} className="flex items-start gap-2 min-h-[44px] py-1" data-testid="dungeon-quests-bis-list">
                <input
                  type="checkbox"
                  checked={ticked.has(l.id) && hasBisItems(l)}
                  disabled={!hasBisItems(l)}
                  onChange={() => onToggle(l.id)}
                  className="h-5 w-5 mt-0.5 shrink-0"
                />
                <span className="min-w-0 break-words">
                  <span className="font-medium">{l.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {bisListSubtitle(l)} · {itemCount(l)} · changed {packedDayText(l.updatedAt)}
                  </span>
                </span>
              </label>
            ))}
        </div>
      ))}
      <p className="text-xs text-muted-foreground">
        Leveling lists start unticked: their gear is replaced every few levels. {BROWSER_ONLY}
      </p>
      <DungeonQuestsBisStaleNote changedSince={changedSince} />
      {tickedCount === 0 ? (
        <p role="status" className="text-sm">
          No lists ticked: the addon comes without BiS marks.
        </p>
      ) : null}
    </fieldset>
  );
}
