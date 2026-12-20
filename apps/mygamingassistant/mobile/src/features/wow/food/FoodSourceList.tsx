import { fishingWatersText, questsFor, shownDrop } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { ItemSources } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FOOD_MESSAGES } from "../../../constants/wowFood";
import ContainerDropList from "../sources/ContainerDropList";
import ContainerList from "../sources/ContainerList";
import VendorList from "../sources/VendorList";
import FoodQuestRow from "./FoodQuestRow";

interface FoodSourceListProps {
  sources: ItemSources;
  faction: PlayerFaction;
  zoneId: number | null;
  /** The player's level, to rank the mobs they can farm first. Null = not set. */
  level: number | null;
  /** An ingredient you can buy, fish or open from a clam doesn't need a list of mobs that happen to drop it. */
  preferEasySources?: boolean;
}

/** Every known source, in the order a player would try them: buy, quest, fish, open, farm. */
export default function FoodSourceList({ sources, faction, zoneId, level, preferEasySources = false }: FoodSourceListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const quests = questsFor(sources.quests, faction);
  const drop = shownDrop(sources, faction, zoneId, preferEasySources);
  return (
    <View style={{ gap: spacing.md }}>
      {sources.vendors.length > 0 ? <VendorList faction={faction} vendors={sources.vendors} zoneId={zoneId} /> : null}
      {quests.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{FOOD_MESSAGES.questReward}</Text>
          {quests.map((quest) => (
            <FoodQuestRow faction={faction} key={quest.id} quest={quest} />
          ))}
        </View>
      ) : null}
      {sources.fishing.length > 0 ? (
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
          <Text style={{ fontWeight: "600" }}>{FOOD_MESSAGES.fishFor}</Text> {fishingWatersText(sources.fishing)}.
        </Text>
      ) : null}
      {sources.containers.length > 0 ? <ContainerList faction={faction} level={level} sources={sources} zoneId={zoneId} /> : null}
      {drop ? <ContainerDropList drop={drop} faction={faction} level={level} zoneId={zoneId} /> : null}
    </View>
  );
}
