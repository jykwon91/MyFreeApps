import { DETAIL_CHIP } from "@/games/wow-forever/components/food/detail/detailStyles";
import { QUEST_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/quests/questsCopy";

/** Marks a giver or objective found only inside this dungeon. */
export default function InsideDungeonChip() {
  return (
    <span className={DETAIL_CHIP} data-testid="quest-inside-dungeon">
      {QUEST_PAGE_COPY.insideDungeon}
    </span>
  );
}
