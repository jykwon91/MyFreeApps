import { npcFor } from "@mygamingassistant/api-client/wow/lib/npcs/npcSides";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { placeLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { questLevelText, RAID_NOTE } from "@mygamingassistant/api-client/wow/lib/itemPages/describeItem";
import { questStartSpot, questStartSpotName, questStartText } from "@mygamingassistant/api-client/wow/lib/itemPages/questStartText";
import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import type { ItemQuest } from "@mygamingassistant/api-client/wow/types/itemPages/itemQuest";
import { INSTANCE_KIND } from "@mygamingassistant/api-client/wow/types/itemPages/instanceKind";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { upperFirst } from "../../../utils/upperFirst";
import DirectionsLink from "../shared/DirectionsLink";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import SourceRowFrame from "./SourceRowFrame";

/** “The Emperor's Fall”, which opens the quest's page (plain text for a quest with none), then "level 60 quest · pick up from level 54" and who gives it or how it starts when nobody on the map does, with Directions there. */
export default function QuestRow({ quest, faction }: { quest: ItemQuest; faction: PlayerFaction }) {
  const { colors, fontSize } = useTheme();
  const giver = npcFor(quest.givers, faction);
  const title = ITEM_SOURCES_COPY.questTitle(quest.title);
  const start = giver ? null : quest.start;
  const spot = giver ?? (start && questStartSpot(start));
  const spotName = giver ? giver.name : start && questStartSpotName(start);
  const inRaid = start?.instance?.kind === INSTANCE_KIND.raid;
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <SourceRowFrame>
      {quest.hasPage ? (
        <WowLink href={questPageHref(quest.id)}>{(open) => <TextLink label={title} onPress={open} />}</WowLink>
      ) : (
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{title}</Text>
      )}
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{upperFirst(questLevelText(quest))}</Text>
      {giver ? <Text style={muted}>{ITEM_SOURCES_COPY.questFrom(giver.name, placeLabel(giver))}</Text> : null}
      {start ? <Text style={muted}>{questStartText(start)}</Text> : null}
      {inRaid ? <Text style={muted}>{RAID_NOTE}</Text> : null}
      {spot ? <DirectionsLink name={spotName || quest.title} spot={spot} /> : null}
    </SourceRowFrame>
  );
}
