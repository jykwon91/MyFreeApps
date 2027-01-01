import { describeDisenchant } from "@mygamingassistant/api-client/wow/crafting/matSources";
import type { ItemSources } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import FoodSourceList from "../food/FoodSourceList";
import FarmSkinningList from "./FarmSkinningList";

interface FarmOtherSourcesProps {
  sources: ItemSources;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/** The ways to get it besides killing for it: disenchant, skin, buy, quest, fish, gather. */
export default function FarmOtherSources({ sources, faction, zoneId, level }: FarmOtherSourcesProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      {sources.disenchant ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{describeDisenchant(sources.disenchant)}</Text> : null}
      {sources.skinning ? <FarmSkinningList faction={faction} level={level} skinning={sources.skinning} zoneId={zoneId} /> : null}
      <FoodSourceList faction={faction} level={level} sources={sources} zoneId={zoneId} />
    </View>
  );
}
