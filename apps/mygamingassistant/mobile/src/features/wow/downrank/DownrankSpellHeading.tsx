import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";
import { DOWNRANK_TARGET_NOTE } from "@mygamingassistant/api-client/wow/data/downrank/downrankLabels";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { changesHref } from "@mygamingassistant/api-client/wow/lib/spellbook/spellbookLinks";
import type { DownrankFamily } from "@mygamingassistant/api-client/wow/types/downrank/downrankFamily";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DOWNRANK_FAMILY_ICON_SIZE, DOWNRANK_TEST_IDS } from "../../../constants/wowDownrank";
import GameIcon from "../shared/GameIcon";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

/** The spell's icon and name over its ranks, who it lands on, and, once the app has that page, what Forever changed in it. */
export default function DownrankSpellHeading({ family }: { family: DownrankFamily }) {
  const { colors, spacing, fontSize } = useTheme();
  const note = DOWNRANK_TARGET_NOTE[family.targets];
  return (
    <View style={{ gap: spacing.xs }} testID={DOWNRANK_TEST_IDS.heading}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <GameIcon icon={fileIcon(family.icon)} size={DOWNRANK_FAMILY_ICON_SIZE} />
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          {DOWNRANK_COPY.ranksHeading(family.name)}
        </Text>
      </View>
      {note ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{note}</Text> : null}
      {family.changedInForever ? (
        <WowLink href={changesHref(family.classId, family.name)}>{(open) => <TextLink label={DOWNRANK_COPY.changesLink(family.name)} onPress={open} />}</WowLink>
      ) : null}
    </View>
  );
}
