import { FOREVER_DUNGEON_COPY } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonPageConfig";
import { bossCountText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeDungeon";
import type { DungeonBoss } from "@mygamingassistant/api-client/wow/types/dungeons/dungeonBoss";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DUNGEON_TEST_IDS, DUNGEONS_MESSAGES } from "../../../constants/wowDungeons";
import SectionCard from "../shared/SectionCard";

/** A new Forever dungeon's bosses, as the game lists them. Not numbered: the client's list order isn't a promise of the route. No loot is known, said once. */
export default function ForeverBosses({ bosses }: { bosses: readonly DungeonBoss[] }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View testID={DUNGEON_TEST_IDS.bosses}>
      <SectionCard tag={{ provenance: PROVENANCE.client }} title={DUNGEONS_MESSAGES.foreverBossesHeading(bossCountText(bosses.length))}>
        <View style={{ gap: spacing.xs }}>
          {bosses.map((boss) => (
            <Text key={boss.slug} style={{ fontSize: fontSize.md, color: colors.foreground }} testID={DUNGEON_TEST_IDS.boss}>
              {boss.name}
            </Text>
          ))}
        </View>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{FOREVER_DUNGEON_COPY.loot}</Text>
      </SectionCard>
    </View>
  );
}
