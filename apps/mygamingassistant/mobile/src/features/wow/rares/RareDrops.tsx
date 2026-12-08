import { RARES_EMPTY } from "@mygamingassistant/api-client/wow/data/rares/raresConfig";
import { chanceText, lootKindText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeDungeon";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { Rare } from "@mygamingassistant/api-client/wow/types/rares/rare";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RARE_DROP_ICON_SIZE, RARES_MESSAGES, RARES_TEST_IDS } from "../../../constants/wowRares";
import ItemNameLink from "../items/ItemNameLink";
import GameIcon from "../shared/GameIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";

interface RareDropsProps {
  rare: Rare;
  icons: WowIconFile | null;
}

/** The rare's own drops (icon, name that opens the item, what it is, chance per kill), tagged Classic data. */
export default function RareDrops({ rare, icons }: RareDropsProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (!rare.classic) return null;
  return (
    <View style={{ gap: spacing.xs }} testID={RARES_TEST_IDS.drops}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {RARES_MESSAGES.drops}
        </Text>
        <ProvenanceBadge provenance={PROVENANCE.classic} />
      </View>
      {rare.drops.length > 0 ? (
        rare.drops.map((item) => {
          const kind = lootKindText(item);
          const chance = chanceText(item.chance);
          return (
            <View key={item.id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <GameIcon icon={icons ? itemIcon(item.id, icons) : null} size={RARE_DROP_ICON_SIZE} />
              <View style={{ flex: 1 }}>
                <ItemNameLink itemId={item.id} name={item.name} />
                {kind ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{kind}</Text> : null}
              </View>
              <Text accessibilityLabel={RARES_MESSAGES.dropChance(chance)} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
                {chance}
              </Text>
            </View>
          );
        })
      ) : (
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{RARES_EMPTY.noDrops}</Text>
      )}
    </View>
  );
}
