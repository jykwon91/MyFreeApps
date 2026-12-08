import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import type { QuestChainStep } from "@mygamingassistant/api-client/wow/types/dungeons/questChainStep";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { QUEST_CHAIN_NUMBER_WIDTH, QUEST_TEST_IDS, QUESTS_MESSAGES } from "../../../constants/wowQuests";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

interface QuestChainListProps {
  title: string;
  before: readonly QuestChainStep[];
  after: readonly QuestChainStep[];
}

/** The quest's line in order: the quests before it, this one in bold, then the quests after it. Each other quest opens its own page. */
export default function QuestChainList({ title, before, after }: QuestChainListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const number = { width: QUEST_CHAIN_NUMBER_WIDTH, fontSize: fontSize.md, color: colors.mutedForeground } as const;
  const of = before.length + after.length + 1;
  function step(each: QuestChainStep, at: number) {
    return (
      <View key={each.id} style={{ flexDirection: "row", alignItems: "flex-start" }}>
        <Text accessibilityElementsHidden importantForAccessibility="no" style={[number, { paddingTop: spacing.md }]}>{`${at}.`}</Text>
        <View style={{ flex: 1 }}>
          <WowLink href={questPageHref(each.id)}>
            {(open) => <TextLink accessibilityLabel={QUESTS_MESSAGES.chainStepLabel(each.title, at, of, QUESTS_MESSAGES.chainMeta(each.level, each.giver))} label={each.title} onPress={open} />}
          </WowLink>
          {/* Read with the link's label, not again on its own. */}
          <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
            {QUESTS_MESSAGES.chainMeta(each.level, each.giver)}
          </Text>
        </View>
      </View>
    );
  }
  return (
    <View testID={QUEST_TEST_IDS.chain}>
      {before.map((each, at) => step(each, at + 1))}
      <View accessible accessibilityLabel={QUESTS_MESSAGES.thisQuestLabel(title, before.length + 1, of)} style={{ flexDirection: "row", alignItems: "flex-start", paddingVertical: spacing.sm }}>
        <Text style={number}>{`${before.length + 1}.`}</Text>
        <Text style={{ flex: 1, fontSize: fontSize.md, fontWeight: "700", color: colors.foreground }}>
          {title}
          <Text style={{ fontWeight: "400", color: colors.mutedForeground }}>{` · ${QUESTS_MESSAGES.thisQuest}`}</Text>
        </Text>
      </View>
      {after.map((each, at) => step(each, before.length + 2 + at))}
    </View>
  );
}
