import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import type { QuestSource } from "@mygamingassistant/api-client/wow/types/recipeSources";
import { placeLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { npcFor } from "@mygamingassistant/api-client/wow/lib/npcs/npcSides";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { FOOD_MESSAGES } from "../../../constants/wowFood";
import DirectionsLink from "../shared/DirectionsLink";
import SourceRowFrame from "../sources/SourceRowFrame";

/** "“Westfall Stew”", "level 11 quest", who gives it and where, and Directions there. */
export default function FoodQuestRow({ quest, faction }: { quest: QuestSource; faction: PlayerFaction }) {
  const { colors, fontSize } = useTheme();
  const giver = npcFor(quest.givers, faction);
  return (
    <SourceRowFrame>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{ITEM_SOURCES_COPY.questTitle(quest.title)}</Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{FOOD_MESSAGES.questLevel(quest.level)}</Text>
      {giver ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ITEM_SOURCES_COPY.questFrom(giver.name, placeLabel(giver))}</Text> : null}
      {giver ? <DirectionsLink name={giver.name} spot={giver} /> : null}
    </SourceRowFrame>
  );
}
