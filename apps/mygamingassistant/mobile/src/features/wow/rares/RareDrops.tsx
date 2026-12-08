import { RARES_EMPTY } from "@mygamingassistant/api-client/wow/data/rares/raresConfig";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { Rare } from "@mygamingassistant/api-client/wow/types/rares/rare";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { RARE_DROPS_SHOWN, RARES_MESSAGES, RARES_TEST_IDS } from "../../../constants/wowRares";
import CappedList from "../shared/CappedList";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import RareDropRow from "./RareDropRow";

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
        <CappedList
          isButtonNamed
          items={rare.drops}
          keyOf={(item) => item.id}
          noun={RARES_MESSAGES.dropsNoun}
          preview={RARE_DROPS_SHOWN}
          renderItem={(item) => <RareDropRow icons={icons} item={item} />}
        />
      ) : (
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{RARES_EMPTY.noDrops}</Text>
      )}
    </View>
  );
}
