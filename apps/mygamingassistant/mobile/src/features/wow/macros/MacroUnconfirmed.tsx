import { SYNTAX_NOTES } from "@mygamingassistant/api-client/wow/data/macros/macroSyntaxNotes";
import type { MacroSyntax } from "@mygamingassistant/api-client/wow/types/macros/macroSyntax";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import ProvenanceBadge from "../shared/ProvenanceBadge";

/** The parts of a macro Forever may not support, each in words. */
export default function MacroUnconfirmed({ syntax }: { syntax: readonly MacroSyntax[] }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <ProvenanceBadge provenance={PROVENANCE.unconfirmed} />
      {syntax.map((each) => (
        <Text key={each} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
          {SYNTAX_NOTES[each]}
        </Text>
      ))}
    </View>
  );
}
