import { npcFor } from "@mygamingassistant/api-client/wow/lib/npcs/npcSides";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { QUEST_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/quests/questsCopy";
import { questClassesText, questLevelText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import type { DungeonQuest } from "@mygamingassistant/api-client/wow/types/dungeons/dungeonQuest";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { BEFORE_YOU_GO_MESSAGES, DUNGEON_TEST_IDS } from "../../../constants/wowDungeons";
import { QUESTS_MESSAGES } from "../../../constants/wowQuests";
import LinkRow from "../shared/LinkRow";
import WowLink from "../shared/WowLink";

/** One dungeon quest: title, "Level 24 · Alliance · Mage", who gives it, and "Seen" when the game has been seen showing it. A tap opens the quest's own page, which says the rest. */
export default function DungeonQuestRow({ quest, faction }: { quest: DungeonQuest; faction: PlayerFaction }) {
  const { colors, spacing, fontSize } = useTheme();
  const classes = questClassesText(quest);
  const who = [quest.side === FACTION.neutral ? QUEST_PAGE_COPY.bothFactions : FACTION_NAME[quest.side], classes].filter(Boolean).join(" · ");
  const meta = `${questLevelText(quest)} · ${who}`;
  const giver = npcFor(quest.givers, faction);
  const from = giver ? BEFORE_YOU_GO_MESSAGES.from(giver.name, giver.place?.zoneName ?? null).trim() : "";
  const isSeen = quest.seenOn !== null;
  return (
    <WowLink href={questPageHref(quest.id)}>
      {(open) => (
        <View testID={DUNGEON_TEST_IDS.quest}>
          <LinkRow isRuled label={QUESTS_MESSAGES.rowLabel(quest.title, meta, [from, ...(isSeen ? [QUESTS_MESSAGES.seenInGame] : [])])} onPress={open}>
            <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{quest.title}</Text>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{meta}</Text>
            {from ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{from}</Text> : null}
            {isSeen ? (
              <View style={{ flexDirection: "row", paddingTop: spacing.xs }}>
                <Chip label={QUESTS_MESSAGES.seen} />
              </View>
            ) : null}
          </LinkRow>
        </View>
      )}
    </WowLink>
  );
}
