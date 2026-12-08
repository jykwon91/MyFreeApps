import { DUNGEON_LOOT_EMPTY } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonPageConfig";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { bossCountText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeDungeon";
import type { Dungeon } from "@mygamingassistant/api-client/wow/types/dungeons/dungeon";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DUNGEON_TEST_IDS, DUNGEONS_MESSAGES } from "../../../constants/wowDungeons";
import BossSection from "./BossSection";
import ForeverBosses from "./ForeverBosses";
import SectionCard from "../shared/SectionCard";

/** The bosses: a Classic dungeon's one by one, each shut with its loot inside; a Forever dungeon's as a plain list; or the line that says there is no list. */
export default function DungeonBosses({ dungeon }: { dungeon: Dungeon }) {
  const { colors, spacing, fontSize } = useTheme();
  const iconFile = useWowIconFile();
  const icons = iconFile.status === "ready" ? iconFile.data : null;
  if (dungeon.bosses.length === 0) {
    return (
      <SectionCard title={DUNGEONS_MESSAGES.bosses}>
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{DUNGEON_LOOT_EMPTY.noBosses}</Text>
      </SectionCard>
    );
  }
  if (dungeon.newInForever) return <ForeverBosses bosses={dungeon.bosses} />;
  return (
    <View style={{ gap: spacing.sm }} testID={DUNGEON_TEST_IDS.bosses}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {bossCountText(dungeon.bosses.length)}
      </Text>
      {dungeon.bosses.map((boss, index) => (
        <BossSection boss={boss} icons={icons} key={boss.slug} order={index + 1} />
      ))}
    </View>
  );
}
