import { FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { farmLikeliestText } from "@mygamingassistant/api-client/wow/lib/farm/farmText";
import type { FarmDrop } from "@mygamingassistant/api-client/wow/types/farm/farmDrop";
import type { FarmLookup } from "@mygamingassistant/api-client/wow/types/farm/farmLookup";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import InstanceDropList from "../sources/InstanceDropList";
import FarmMobList from "./FarmMobList";

interface FarmLeftOutListsProps {
  drop: FarmDrop;
  farm: FarmLookup;
  faction: PlayerFaction;
  level: number | null;
}

/** The likeliest open-world mobs left out of the ranking, then the ones in dungeons and raids. */
export default function FarmLeftOutLists({ drop, farm, faction, level }: FarmLeftOutListsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const likeliest = farmLikeliestText(drop);
  return (
    <View style={{ gap: spacing.sm }}>
      {likeliest ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{likeliest}</Text> : null}
      {drop.others.length > 0 ? <FarmMobList faction={faction} farm={farm} level={level} mobs={drop.others} shown={drop.others.length} /> : null}
      {drop.instance.length > 0 ? (
        <>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
            {FARM_TEXT.inside}
          </Text>
          <InstanceDropList drops={drop.instance} more={drop.instanceMore} note="" />
        </>
      ) : null}
    </View>
  );
}
