import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import ProvenanceBadge from "../shared/ProvenanceBadge";

/** One kind of equipment, what the class can use of it, and the source tag. */
export default function ProficiencyRow({ label, value }: { label: string; value: string }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{label}</Text>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{value}</Text>
      <ProvenanceBadge provenance={PROVENANCE.classic} />
    </View>
  );
}
