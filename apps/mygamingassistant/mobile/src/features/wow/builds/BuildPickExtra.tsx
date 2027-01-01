import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import { buildPickGivesLine } from "@mygamingassistant/api-client/wow/lib/builds/buildPickGives";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { BUILDS_MESSAGES, BUILDS_TEST_IDS } from "../../../constants/wowBuilds";
import TextLink from "../shared/TextLink";
import BuildWhereToGet from "./BuildWhereToGet";

interface BuildPickExtraProps {
  item: ClientItem;
  faction: PlayerFaction;
  level: number | null;
}

/** Under a ranked item: what it gives you, and a "Where to get it" that opens in place. */
export default function BuildPickExtra({ item, faction, level }: BuildPickExtraProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const gives = buildPickGivesLine(item);
  const action = isOpen ? BUILDS_COPY.hideWhereToGet : BUILDS_COPY.whereToGet;
  return (
    <View style={{ gap: spacing.xs }}>
      {gives ? (
        <Text style={{ fontSize: fontSize.sm, color: colors.foreground }} testID={BUILDS_TEST_IDS.gives}>
          {gives}
        </Text>
      ) : null}
      <TextLink
        accessibilityLabel={BUILDS_MESSAGES.whereToGetFor(action, item.name)}
        isExpanded={isOpen}
        label={action}
        onPress={() => setIsOpen(!isOpen)}
      />
      {isOpen ? (
        <View testID={BUILDS_TEST_IDS.whereToGet}>
          <BuildWhereToGet faction={faction} itemId={item.id} level={level} />
        </View>
      ) : null}
    </View>
  );
}
