import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import { questRowMeta } from "@mygamingassistant/api-client/wow/lib/quests/questRowMeta";
import type { QuestIndexEntry } from "@mygamingassistant/api-client/wow/types/quests/questIndexEntry";
import { Chip, useTheme } from "@platform/mobile";
import { memo } from "react";
import { Text, View } from "react-native";
import { QUEST_ROW_TITLE_LINES, QUESTS_MESSAGES, QUESTS_TEST_IDS } from "../../../constants/wowQuests";
import LinkRow from "../shared/LinkRow";
import WowLink from "../shared/WowLink";

interface QuestRowProps {
  quest: QuestIndexEntry;
  zoneName: string | null;
  isSeen: boolean;
}

/** One quest in the list: its name, then "Level 12 · Alliance · Elwynn Forest", with Seen and New in words. A tap opens its page. */
function QuestRow({ quest, zoneName, isSeen }: QuestRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const title = quest.name ?? QUESTS_MESSAGES.unnamedTitle(quest.id);
  const meta = questRowMeta(quest, zoneName);
  const marks = [...(isSeen ? [QUESTS_MESSAGES.seenInGame] : []), ...(quest.isNew ? [QUESTS_MESSAGES.newInForever] : [])];
  return (
    <WowLink href={questPageHref(quest.id)}>
      {(open) => (
        <View testID={QUESTS_TEST_IDS.row}>
          <LinkRow isRuled label={QUESTS_MESSAGES.rowLabel(title, meta, marks)} onPress={open}>
            <Text numberOfLines={QUEST_ROW_TITLE_LINES} style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
              {title}
            </Text>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{meta}</Text>
            {isSeen || quest.isNew ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, paddingTop: spacing.xs }}>
                {isSeen ? <Chip label={QUESTS_MESSAGES.seen} /> : null}
                {quest.isNew ? <Chip label={QUESTS_MESSAGES.newMark} /> : null}
              </View>
            ) : null}
          </LinkRow>
        </View>
      )}
    </WowLink>
  );
}

export default memo(QuestRow);
