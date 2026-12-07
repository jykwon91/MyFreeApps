import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { placeLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { questLevelText } from "@mygamingassistant/api-client/wow/lib/itemPages/describeItem";
import type { ItemQuest } from "@mygamingassistant/api-client/wow/types/itemPages/itemQuest";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import SourceRowFrame from "./SourceRowFrame";

/** "“The Emperor's Fall” · level 60 quest · pick up from level 54", and who gives it. The title is plain text until quests have pages. */
export default function QuestRow({ quest }: { quest: ItemQuest }) {
  const { colors, fontSize } = useTheme();
  const giver = quest.givers[0];
  return (
    <SourceRowFrame>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
        <Text style={{ fontWeight: "600" }}>{ITEM_SOURCES_COPY.questTitle(quest.title)}</Text>
        <Text style={{ color: colors.mutedForeground }}> · {questLevelText(quest)}</Text>
      </Text>
      {giver ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ITEM_SOURCES_COPY.questFrom(giver.name, placeLabel(giver))}</Text> : null}
    </SourceRowFrame>
  );
}
