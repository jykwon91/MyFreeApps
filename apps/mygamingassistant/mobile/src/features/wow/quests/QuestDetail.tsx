import { CLASSIC_QUEST_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { dungeonPageHref } from "@mygamingassistant/api-client/wow/lib/dungeons/dungeonHref";
import { objectiveText, questSharingText, questStepText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { questProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/questProvenance";
import { QUEST_TARGET_KIND } from "@mygamingassistant/api-client/wow/types/dungeons/questTargetKind";
import type { QuestPageResult } from "@mygamingassistant/api-client/wow/types/quests/questPageResult";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { QUEST_REWARD_ICON_SIZE, QUEST_TEST_IDS, QUESTS_MESSAGES } from "../../../constants/wowQuests";
import GameIcon from "../shared/GameIcon";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import InsideDungeonChip from "./InsideDungeonChip";
import QuestChainList from "./QuestChainList";
import QuestFact from "./QuestFact";
import QuestGiverLine from "./QuestGiverLine";
import QuestHeader from "./QuestHeader";
import QuestRewards from "./QuestRewards";

interface QuestDetailProps {
  quest: QuestPageResult;
  /** The page of the dungeon its givers stand in; a link only once the app has the Dungeons pages. */
  dungeonSlug: string | null;
}

/** The website's quest page: who gives it, whether it can be shared, its line, objectives, rewards and who takes it back. Its givers link to the World Map; directions are still on the website. */
export default function QuestDetail({ quest, dungeonSlug }: QuestDetailProps) {
  const { colors, spacing, fontSize } = useTheme();
  const iconFile = useWowIconFile();
  const icons = iconFile.status === "ready" ? iconFile.data : null;
  const seenTag = questProvenance(quest.seenOn);
  return (
    <View style={{ gap: spacing.lg }}>
      <QuestHeader quest={quest} />
      <QuestFact label={QUESTS_MESSAGES.given} tag={CLASSIC_QUEST_TAG}>
        {quest.givers.length > 0 ? (
          <View style={{ gap: spacing.md }}>
            {quest.givers.map((giver) => (
              <QuestGiverLine giver={giver} icons={icons} key={`${giver.kind}-${giver.id}-${giver.name}`} />
            ))}
          </View>
        ) : (
          <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{QUESTS_MESSAGES.noGiver}</Text>
        )}
      </QuestFact>
      {quest.shareable === null ? null : (
        <QuestFact label={QUESTS_MESSAGES.sharing} tag={quest.shareableSeen ? seenTag : CLASSIC_QUEST_TAG}>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{questSharingText(quest).detail}</Text>
        </QuestFact>
      )}
      {questStepText(quest) ? (
        <QuestFact label={QUESTS_MESSAGES.chain} tag={CLASSIC_QUEST_TAG}>
          <QuestChainList after={quest.after} before={quest.chain} title={quest.title} />
        </QuestFact>
      ) : null}
      {quest.objectives.length > 0 ? (
        <QuestFact label={QUESTS_MESSAGES.objectives} tag={seenTag}>
          <View style={{ gap: spacing.sm }}>
            {quest.objectives.map((objective) => (
              <View key={`${objective.kind}-${objective.id}`} style={{ gap: spacing.xs }} testID={QUEST_TEST_IDS.objective}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  {objective.kind === QUEST_TARGET_KIND.item ? <GameIcon icon={icons ? itemIcon(objective.id, icons) : null} kind="item" size={QUEST_REWARD_ICON_SIZE} /> : null}
                  <Text style={{ flexShrink: 1, fontSize: fontSize.md, color: colors.foreground }}>{objectiveText(objective)}</Text>
                </View>
                {objective.insideDungeon ? <InsideDungeonChip /> : null}
              </View>
            ))}
          </View>
        </QuestFact>
      ) : null}
      {quest.rewards.length > 0 || quest.choices.length > 0 ? (
        <QuestFact label={QUESTS_MESSAGES.rewards} tag={seenTag}>
          <QuestRewards choices={quest.choices} icons={icons} rewards={quest.rewards} />
        </QuestFact>
      ) : null}
      {quest.enders.length > 0 ? (
        <QuestFact label={QUESTS_MESSAGES.handIn} tag={CLASSIC_QUEST_TAG}>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{quest.enders.map((e) => e.name).join(", ")}</Text>
        </QuestFact>
      ) : null}
      {dungeonSlug === null ? null : (
        <WowLink href={dungeonPageHref(dungeonSlug)}>{(open) => <TextLink label={QUESTS_MESSAGES.viewDungeon} onPress={open} />}</WowLink>
      )}
    </View>
  );
}
