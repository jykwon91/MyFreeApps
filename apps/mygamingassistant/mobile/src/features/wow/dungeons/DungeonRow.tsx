import { bossCountText, entranceZonesText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeDungeon";
import { dungeonPageHref } from "@mygamingassistant/api-client/wow/lib/dungeons/dungeonHref";
import type { Dungeon } from "@mygamingassistant/api-client/wow/types/dungeons/dungeon";
import { instanceLevelText } from "@mygamingassistant/api-client/wow/worldMap/levels";
import { Chip, useTheme } from "@platform/mobile";
import { memo } from "react";
import { Text, View } from "react-native";
import { DUNGEON_ROW_TITLE_LINES, DUNGEON_TEST_IDS, DUNGEONS_MESSAGES } from "../../../constants/wowDungeons";
import LinkRow from "../shared/LinkRow";
import WowLink from "../shared/WowLink";

/** One dungeon in the list: its name (and what players call it), a "New in Forever" tag, then "Level 17–26 · Westfall · 6 bosses". A tap opens its page. */
function DungeonRow({ dungeon }: { dungeon: Dungeon }) {
  const { colors, fontSize } = useTheme();
  const facts = [instanceLevelText(dungeon), entranceZonesText(dungeon.entrances), dungeon.bosses.length > 0 ? bossCountText(dungeon.bosses.length) : ""].filter(Boolean).join(" · ");
  return (
    <WowLink href={dungeonPageHref(dungeon.slug)}>
      {(open) => (
        <View testID={DUNGEON_TEST_IDS.row}>
          <LinkRow isRuled label={DUNGEONS_MESSAGES.rowLabel(dungeon.name, dungeon.aliases, facts, dungeon.newInForever)} onPress={open}>
            <Text numberOfLines={DUNGEON_ROW_TITLE_LINES} style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
              {dungeon.name}
              {dungeon.aliases.length > 0 ? <Text style={{ fontWeight: "400", color: colors.mutedForeground }}>{` (${dungeon.aliases.join(", ")})`}</Text> : null}
            </Text>
            {dungeon.newInForever ? (
              <View style={{ flexDirection: "row" }} testID={DUNGEON_TEST_IDS.newTag}>
                <Chip label={DUNGEONS_MESSAGES.newInForever} />
              </View>
            ) : null}
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{facts}</Text>
          </LinkRow>
        </View>
      )}
    </WowLink>
  );
}

export default memo(DungeonRow);
