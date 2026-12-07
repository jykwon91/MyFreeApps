import { hostileGroundLabel, type RankedMob } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { dropMobNote } from "@mygamingassistant/api-client/wow/lib/itemPages/dropListText";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { SOURCE_ROWS_SHOWN } from "../../../constants/wowItems";
import CappedList from "../shared/CappedList";
import MobRow from "./MobRow";

interface MobListProps {
  mobs: readonly RankedMob[];
  faction: PlayerFaction;
  level: number | null;
}

/** The mobs that drop it in the order to farm them, five first, each saying whose ground it is on and why it is no farm. */
export default function MobList({ mobs, faction, level }: MobListProps) {
  return (
    <CappedList
      items={mobs}
      keyOf={({ mob }) => mob.name}
      noun="mobs"
      preview={SOURCE_ROWS_SHOWN}
      renderItem={({ mob, tooHigh }) => (
        <MobRow mob={mob} note={dropMobNote(mob, tooHigh, level)} warning={mob.spot ? hostileGroundLabel(mob.spot, faction) : ""} />
      )}
    />
  );
}
