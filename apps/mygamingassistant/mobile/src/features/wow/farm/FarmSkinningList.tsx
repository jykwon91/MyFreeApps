import { describeSkinning } from "@mygamingassistant/api-client/wow/crafting/matSources";
import { SKINNING_BEASTS_SHOWN, SKINNING_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { skinningBeastNote } from "@mygamingassistant/api-client/wow/crafting/skinningBeasts";
import { farmSpots, hostileGroundLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { SkinningSource } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FARM_MESSAGES } from "../../../constants/wowFarm";
import CappedList from "../shared/CappedList";
import MobRow from "../sources/MobRow";

interface FarmSkinningListProps {
  skinning: SkinningSource;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/** Leather and hides: the level band, then a beast to skin per zone, the closest to home first. */
export default function FarmSkinningList({ skinning, faction, zoneId, level }: FarmSkinningListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const beasts = farmSpots(skinning, faction, zoneId, level);
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{describeSkinning(skinning)}</Text>
      {beasts.length > 0 ? (
        <>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{SKINNING_TEXT.hint}</Text>
          <CappedList
            items={beasts}
            keyOf={(mob) => mob.name}
            noun={FARM_MESSAGES.skinNoun}
            preview={SKINNING_BEASTS_SHOWN}
            renderItem={(mob) => <MobRow mob={mob} note={skinningBeastNote(mob, level)} warning={mob.spot ? hostileGroundLabel(mob.spot, faction) : ""} />}
          />
        </>
      ) : null}
    </View>
  );
}
