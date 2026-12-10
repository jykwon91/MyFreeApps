import { DUNGEON_LOOT_EMPTY, DUNGEON_SECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonPageConfig";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { bossCountText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeDungeon";
import { bossesInRunOrder } from "@mygamingassistant/api-client/wow/lib/dungeons/dungeonSections";
import type { Dungeon } from "@mygamingassistant/api-client/wow/types/dungeons/dungeon";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Fragment } from "react";
import { Text, View } from "react-native";
import { DUNGEON_TEST_IDS, DUNGEONS_MESSAGES } from "../../../constants/wowDungeons";
import BossSection from "./BossSection";
import ForeverBosses from "./ForeverBosses";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import SectionCard from "../shared/SectionCard";

/**
 * The bosses: a Classic dungeon's one by one, each shut with its loot inside (a dungeon run in parts, such as
 * Lower / Upper Blackrock Spire, under each part's name); a Forever dungeon's as a plain list; or the line that says there is no list.
 */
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
  const bosses = bossesInRunOrder(dungeon);
  const isSplit = bosses.some(({ section }) => section !== null);
  return (
    <View style={{ gap: spacing.sm }} testID={DUNGEON_TEST_IDS.bosses}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {bossCountText(dungeon.bosses.length)}
      </Text>
      {isSplit ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm, rowGap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{DUNGEON_SECTIONS_COPY.note}</Text>
          <ProvenanceBadge provenance={PROVENANCE.classic} />
        </View>
      ) : null}
      {bosses.map(({ boss, section }, index) => (
        <Fragment key={boss.slug}>
          {section !== null && section !== bosses[index - 1]?.section ? (
            <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }} testID={DUNGEON_TEST_IDS.bossPart}>
              {section}
            </Text>
          ) : null}
          <BossSection boss={boss} icons={icons} order={index + 1} />
        </Fragment>
      ))}
    </View>
  );
}
