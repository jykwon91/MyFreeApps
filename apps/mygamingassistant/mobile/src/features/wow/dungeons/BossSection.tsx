import { DUNGEON_LOOT_EMPTY } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonPageConfig";
import type { DungeonBoss } from "@mygamingassistant/api-client/wow/types/dungeons/dungeonBoss";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { NO_SOURCE_LOOT_TAG } from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DUNGEON_TEST_IDS, DUNGEONS_MESSAGES } from "../../../constants/wowDungeons";
import FoldingSection from "../shared/FoldingSection";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import BossLootRow from "./BossLootRow";

interface BossSectionProps {
  boss: DungeonBoss;
  /** Its place in the dungeon's order (1 = first). */
  order: number;
  icons: WowIconFile | null;
}

/** What the shut boss says: how many drops, or why there are none to list. */
function summaryOf(boss: DungeonBoss): string {
  if (boss.loot === null) return DUNGEON_LOOT_EMPTY.noList;
  if (boss.loot.length === 0) return DUNGEON_LOOT_EMPTY.notInForever;
  return DUNGEONS_MESSAGES.bossDrops(boss.loot.length);
}

/** One boss, in the order the dungeon lists them, shut under "4 drops"; open, what it drops with each chance. */
export default function BossSection({ boss, order, icons }: BossSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  const summary = summaryOf(boss);
  return (
    <FoldingSection actionLabel={`${DUNGEONS_MESSAGES.bossTitle(order, boss.name)}, ${summary}`} summary={summary} testID={DUNGEON_TEST_IDS.boss} title={DUNGEONS_MESSAGES.bossTitle(order, boss.name)}>
      <View style={{ flexDirection: "row", alignItems: "center", columnGap: spacing.sm }}>
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{DUNGEONS_MESSAGES.drops}</Text>
        <ProvenanceBadge {...NO_SOURCE_LOOT_TAG} />
      </View>
      {boss.loot === null || boss.loot.length === 0 ? <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{summary}</Text> : null}
      {boss.loot?.map((item) => <BossLootRow icons={icons} item={item} key={item.id} />)}
    </FoldingSection>
  );
}
