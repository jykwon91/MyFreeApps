import { DUNGEON_FOOTNOTE } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonFootnoteCopy";
import type { Dungeon } from "@mygamingassistant/api-client/wow/types/dungeons/dungeon";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DUNGEON_TEST_IDS, DUNGEONS_MESSAGES } from "../../../constants/wowDungeons";
import { useBattleNetTicks } from "../../../hooks/useBattleNetTicks";
import { useDungeonFaction } from "../../../hooks/useDungeonFaction";
import AboutPageRow from "../shared/AboutPageRow";
import BeforeYouGo from "./BeforeYouGo";
import DungeonBosses from "./DungeonBosses";
import DungeonFacts from "./DungeonFacts";
import DungeonQuestList from "./DungeonQuestList";
import DungeonWhere from "./DungeonWhere";
import ForeverQuestList from "./ForeverQuestList";
import QuestFactionSwitch from "./QuestFactionSwitch";

interface DungeonPageProps {
  dungeon: Dungeon;
  clientBuild: string;
}

/** One dungeon: when you can go, where it is, the faction switch, what to pick up before you go, its quests, its bosses and loot, and where it comes from. */
export default function DungeonPage({ dungeon, clientBuild }: DungeonPageProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [faction, setFaction] = useDungeonFaction();
  const ticks = useBattleNetTicks();
  const hasQuests = dungeon.newInForever ? dungeon.foreverQuests.length > 0 : dungeon.quests.length > 0;
  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.xs }} testID={DUNGEON_TEST_IDS.header}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "600", color: colors.foreground }}>
          {dungeon.name}
        </Text>
        {dungeon.aliases.length > 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{DUNGEONS_MESSAGES.alsoCalled(dungeon.aliases)}</Text> : null}
      </View>
      <DungeonFacts dungeon={dungeon} />
      <DungeonWhere dungeon={dungeon} />
      {hasQuests ? <QuestFactionSwitch faction={faction} onChange={setFaction} /> : null}
      {dungeon.newInForever ? null : <BeforeYouGo dungeon={dungeon} faction={faction} ticks={ticks} />}
      {dungeon.newInForever ? <ForeverQuestList dungeon={dungeon} faction={faction} /> : <DungeonQuestList dungeon={dungeon} faction={faction} />}
      <DungeonBosses dungeon={dungeon} />
      <AboutPageRow paragraphs={DUNGEON_FOOTNOTE.paragraphs(clientBuild).map((paragraph) => [paragraph])} title={DUNGEON_FOOTNOTE.summary} />
    </View>
  );
}
