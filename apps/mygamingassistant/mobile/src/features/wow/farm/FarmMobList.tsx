import { hostileGroundLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { farmRowNote } from "@mygamingassistant/api-client/wow/lib/farm/farmRowNotes";
import type { FarmLookup } from "@mygamingassistant/api-client/wow/types/farm/farmLookup";
import type { FarmMob } from "@mygamingassistant/api-client/wow/types/farm/farmMob";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useMemo } from "react";
import { View } from "react-native";
import { FARM_MESSAGES, FARM_TEST_IDS } from "../../../constants/wowFarm";
import CappedList from "../shared/CappedList";
import MobRow from "../sources/MobRow";

interface FarmMobListProps {
  mobs: readonly FarmMob[];
  /** How many rows before "Show all". */
  shown: number;
  farm: FarmLookup;
  faction: PlayerFaction;
  level: number | null;
}

/** Mobs in the order given, each with its drop chance, how many there are, where and why it is no farm. */
export default function FarmMobList({ mobs, shown, farm, faction, level }: FarmMobListProps) {
  // The same mob can be listed twice in a zone (two spawn areas), so a row's place in the list is part of its key.
  const rows = useMemo(() => mobs.map((mob, index) => ({ mob, key: `${index}-${mob.name}-${mob.spot?.zoneId ?? ""}-${mob.kind}` })), [mobs]);
  return (
    <CappedList
      items={rows}
      keyOf={(row) => row.key}
      noun={FARM_MESSAGES.mobsNoun}
      preview={shown}
      renderItem={({ mob }) => (
        <View testID={FARM_TEST_IDS.mob}>
          <MobRow mob={mob} note={farmRowNote(mob, mob.spot ? farm.continent(mob.spot.zoneId) : "", level)} warning={mob.spot ? hostileGroundLabel(mob.spot, faction) : ""} />
        </View>
      )}
    />
  );
}
