import { SOURCE_CHIP, type SourceChipKind } from "@mygamingassistant/api-client/wow/gear/gearSourceText";
import { gearSourceProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/gearSourceProvenance";
import { Chip, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { BUILDS_TEST_IDS } from "../../../constants/wowBuilds";
import ProvenanceBadge from "../shared/ProvenanceBadge";

/** How an item is got (crafted, quest, boss drop, or nothing known) and, for a known source, where that comes from. */
export default function GearSourceChip({ kind }: { kind: SourceChipKind }) {
  const { spacing } = useTheme();
  const tag = gearSourceProvenance(kind);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }} testID={BUILDS_TEST_IDS.sourceChip}>
      <Chip label={SOURCE_CHIP[kind]} />
      {tag ? <ProvenanceBadge {...tag} /> : null}
    </View>
  );
}
