import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { ITEM_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

/** "Alliance vendors and quests first." and the way to change it, which is the faction card on the character page. */
export default function FactionLine({ faction }: { faction: PlayerFaction }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.md }}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ITEM_PAGE_COPY.factionLine(FACTION_NAME[faction])}</Text>
      <WowLink href={CHARACTER_PAGE_PATH}>{(open) => <TextLink accessibilityLabel={ITEM_PAGE_COPY.changeFactionLabel} isSmall label={ITEM_PAGE_COPY.changeFaction} onPress={open} />}</WowLink>
    </View>
  );
}
