import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { placeLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { npcFor } from "@mygamingassistant/api-client/wow/lib/npcs/npcSides";
import type { QuestSource } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { RECIPES_MESSAGES } from "../../../constants/wowRecipes";
import SourceRowFrame from "../sources/SourceRowFrame";

/** “Westfall Stew”, its level, and who gives it. A recipe's quest has no page of its own to open. */
export default function RecipeQuestRow({ quest, faction }: { quest: QuestSource; faction: PlayerFaction }) {
  const { colors, fontSize } = useTheme();
  const giver = npcFor(quest.givers, faction);
  return (
    <SourceRowFrame>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{ITEM_SOURCES_COPY.questTitle(quest.title)}</Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{RECIPES_MESSAGES.questLevel(quest.level)}</Text>
      {giver ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ITEM_SOURCES_COPY.questFrom(giver.name, placeLabel(giver))}</Text> : null}
    </SourceRowFrame>
  );
}
