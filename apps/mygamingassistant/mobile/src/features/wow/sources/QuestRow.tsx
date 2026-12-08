import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { placeLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { questLevelText } from "@mygamingassistant/api-client/wow/lib/itemPages/describeItem";
import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import type { ItemQuest } from "@mygamingassistant/api-client/wow/types/itemPages/itemQuest";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { upperFirst } from "../../../utils/upperFirst";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import SourceRowFrame from "./SourceRowFrame";

/** “The Emperor's Fall”, which opens the quest's page (plain text for a quest with none), then "level 60 quest · pick up from level 54" and who gives it. */
export default function QuestRow({ quest }: { quest: ItemQuest }) {
  const { colors, fontSize } = useTheme();
  const giver = quest.givers[0];
  const title = ITEM_SOURCES_COPY.questTitle(quest.title);
  return (
    <SourceRowFrame>
      {quest.hasPage ? (
        <WowLink href={questPageHref(quest.id)}>{(open) => <TextLink label={title} onPress={open} />}</WowLink>
      ) : (
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{title}</Text>
      )}
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{upperFirst(questLevelText(quest))}</Text>
      {giver ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ITEM_SOURCES_COPY.questFrom(giver.name, placeLabel(giver))}</Text> : null}
    </SourceRowFrame>
  );
}
